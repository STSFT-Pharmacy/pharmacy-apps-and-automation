// Office Script: updates the workload tracker from the PharmBoard's "Copy patients" output
// pasted at A1 of the "Import" sheet.
//
// Updates
//   Every table named *_workload, per ward, whichever of these columns it has:
//   Pts, PCPs, UQ, TMR, UNRV, PCPs approaching 24h, MB, RV > 7d.
//   No other column is touched. A ward missing from the Import sheet keeps its values.
//   All EAU codes in the report (EAU:1-3, EAU:4-6, EAU-SR) are counted in EAU1.
//   STEAU is counted in STEAU1 and STSURGIP in SCIP.
//
// Definitions
//   Pts      patients on the ward
//   UQ       patients whose latest status_code is UQ
//   RV > 7d  patients whose latest status was set more than 7 days ago
//   PCPs     patients with no status
//   TMR      patients whose latest status_code is TMR
//   PCPs approaching 24h
//            bed numbers of patients with no status admitted 18 to 24 hours ago, by UK time
//   MB       medical boarders: patients whose consultant is not a surgical clinician. The consultant is the
//            report's consultant column matched to the Mnemonic column of the surgery_clinicians table. A consultant
//            written as several codes ("ABC/DEF" or "ABC DEF") counts as surgical if any one code is listed.
//            Patients with no consultant are not counted.
//   UNRV     sum of unreviewed_total over the ward's patients. Left unchanged when no unreviewed report was loaded.
//
// Required
//   Sheet "Import" and at least one *_workload table and the surgery_clinicians table (columns Name, Specialty, Mnemonic; the table sits on a sheet of the same name).
//   Import columns: ward, consultant, status_code, status_datetime, admit_datetime, bed, unreviewed_total. The other columns of the copied table are ignored.
//
// Afterwards the Import sheet is cleared and left at a red A1 with paste instructions in A4, ready for the next paste.

// ===== 1. Configuration ====================================================

const IMPORT_SHEET = "Import";
const TABLE_SUFFIX = "_workload";
const PASTE_INSTRUCTION = "Paste the copied patient contents into the red cell on top left and click the red button";
const CLINICIANS_TABLE = "surgery_clinicians";
// Password of the protected workload sheets ("" if it has none). Anyone who can edit this
// script can read it, so only put it here if that is acceptable.
const SHEET_PASSWORD = "pharmacy";

const RV_DAYS = 7; // "RV > 7d" threshold
const APPROACHING_HOURS = [18, 24];
const TIME_ZONE = "Europe/London";

const DAY_MS = 86400000;

// ===== 2. Types ============================================================

interface Patient {
    ward: string; // normalised key, e.g. "C30"
    consultant: string; // upper case
    statusCode: string; // upper case, "" when none
    statusMs: number | null; // wall-clock ms
    unreviewed: number | null;
    admitMs: number | null;
    bed: string;
}

interface WardCounts { pts: number; uq: number; tmr: number; rv: number; pcp: number; approaching: string[]; mb: number; unrv: number | null }

type Cell = string | number | boolean;

const FIELDS: [string, keyof WardCounts][] = [["Pts", "pts"], ["PCPs", "pcp"], ["UQ", "uq"], ["TMR", "tmr"], ["UNRV", "unrv"], ["PCPs approaching 24h", "approaching"], ["MB", "mb"], ["RV > 7d", "rv"]];

// ===== 3. Helpers ==========================================================

// "DGC30", "dgc30 " and "C30" all become "C30". "STWARD1" becomes "WARD1".
const wardKey = (v: Cell): string => String(v).trim().toUpperCase().replace(/^DG|^ST(?=WARD)/, "").replace(/^EAU[-:].*/, "EAU1").replace(/^STEAU$/, "STEAU1").replace(/^STSURGIP$/, "SCIP");

// "yyyy-mm-dd hh:mm" text, or the Excel serial number Excel makes of it on paste, to wall-clock ms.
// Wall-clock ms is UTC ms of the local time shown, so it compares with `nowMs` like for like.
function wallClockMs(v: Cell): number | null {
    if (typeof v === "number") return Math.round((v - 25569) * DAY_MS);
    const m = String(v).trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
}

// A date with no time cannot be aged in hours, so it gives null.
const admitMsOf = (v: Cell): number | null => ((typeof v === "number" ? v % 1 !== 0 : String(v).includes(":")) ? wallClockMs(v) : null);

function requireTable(workbook: ExcelScript.Workbook, name: string, hint = ""): ExcelScript.Table {
    const table = workbook.getTable(name);
    if (!table) throw new Error(`There is no table called "${name}". ${hint}`.trim());
    return table;
}

// Index of a header in `headers`, or an error naming where it was expected.
function columnIndex(headers: string[], name: string, where: string): number {
    const i = headers.indexOf(name);
    if (i < 0) throw new Error(`${where} has no "${name}" column.`);
    return i;
}

// "ABC/DEF" and "abc def*" are surgical if any code in them is a listed mnemonic.
const isSurgical = (consultant: string, mnemonics: { [mnemonic: string]: boolean }): boolean =>
    consultant.split(/[\s/]+/).some((part) => mnemonics[part.replace(/\*/g, "")] === true);

const headerOf = (table: ExcelScript.Table): string[] => table.getHeaderRowRange().getValues()[0].map((h) => String(h).trim());

// ===== 4. Read =============================================================

// Import sheet -> patients. `sheetRows` includes the header row.
function readPatients(sheetRows: Cell[][]): Patient[] {
    const headers = sheetRows[0].map((h) => String(h).trim());
    const col = (name: string) => columnIndex(headers, name, `The "${IMPORT_SHEET}" sheet (paste the copied table with its header row at A1)`);
    const [ward, consultant, code, status] = ["ward", "consultant", "status_code", "status_datetime"].map((c) => col(c));
    const unreviewed = headers.indexOf("unreviewed_total");
    const admit = col("admit_datetime");
    const bed = col("bed");

    const patients: Patient[] = [];
    for (const row of sheetRows.slice(1)) {
        const key = wardKey(row[ward]);
        if (!key || key === wardKey(PASTE_INSTRUCTION)) continue;
        patients.push({
            ward: key,
            consultant: String(row[consultant]).trim().toUpperCase(),
            statusCode: String(row[code]).trim().toUpperCase(),
            statusMs: wallClockMs(row[status]),
            unreviewed: unreviewed < 0 || String(row[unreviewed]).trim() === "" ? null : Number(row[unreviewed]),
            admitMs: admitMsOf(row[admit]),
            bed: String(row[bed]).trim(),
        });
    }
    return patients;
}

// surgery_clinicians table -> upper-case mnemonics.
function readClinicians(table: ExcelScript.Table): { [mnemonic: string]: boolean } {
    const col = columnIndex(headerOf(table), "Mnemonic", `The "${CLINICIANS_TABLE}" table`);
    const mnemonics: { [mnemonic: string]: boolean } = {};
    for (const row of table.getRangeBetweenHeaderAndTotal().getValues()) {
        const m = String(row[col]).trim().toUpperCase().replace(/\*/g, "");
        if (m) mnemonics[m] = true;
    }
    return mnemonics;
}

// ===== 5. Compute ==========================================================

// Per-ward counts for the tracker columns. Only wards present in the import appear.
function countByWard(patients: Patient[], nowMs: number, mnemonics: { [mnemonic: string]: boolean }): { [ward: string]: WardCounts } {
    const counts: { [ward: string]: WardCounts } = {};
    for (const p of patients) {
        const c = (counts[p.ward] = counts[p.ward] || { pts: 0, uq: 0, tmr: 0, rv: 0, pcp: 0, approaching: [], mb: 0, unrv: null });
        if (p.unreviewed !== null) c.unrv = (c.unrv || 0) + p.unreviewed;
        c.pts++;
        if (p.statusCode === "") c.pcp++;
        if (p.statusCode === "UQ") c.uq++;
        if (p.statusCode === "TMR") c.tmr++;
        const hours = p.admitMs === null ? -1 : (nowMs - p.admitMs) / 3600000;
        if (p.statusCode === "" && hours >= APPROACHING_HOURS[0] && hours <= APPROACHING_HOURS[1]) c.approaching.push(p.bed);
        if (p.statusCode !== "" && p.statusMs !== null && p.statusMs < nowMs - RV_DAYS * DAY_MS) c.rv++;
        if (p.consultant !== "" && !isSurgical(p.consultant, mnemonics)) c.mb++;
    }
    return counts;
}

// ===== 6. Write ============================================================

// Sets every known column the table has. Wards with no count keep their existing value.
function writeTracker(table: ExcelScript.Table, counts: { [ward: string]: WardCounts }) {
    const headers = headerOf(table);
    const current = table.getRangeBetweenHeaderAndTotal().getValues();
    const wardColumn = columnIndex(headers, "Ward", `The "${table.getName()}" table`);
    const wards = current.map((r) => wardKey(r[wardColumn]));

    for (const [name, field] of FIELDS) {
        const col = headers.indexOf(name);
        if (col < 0) continue;
        if (field === "approaching") table.getColumnByName(name).getRangeBetweenHeaderAndTotal().getFormat().getFont().setColor("#000000");
        table.getColumnByName(name).getRangeBetweenHeaderAndTotal().setValues(
            wards.map((w, i) => {
                const count = counts[w] ? counts[w][field] : null;
                if (count === null) return [current[i][col]];
                return [typeof count === "number" ? count : count.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).join(", ")];
            })
        );
    }
}

// Clears the Import sheet and leaves it at a red A1, with the paste instructions in A4, for the next paste.
function resetImport(sheet: ExcelScript.Worksheet, used: ExcelScript.Range) {
    used.clear(ExcelScript.ClearApplyTo.all);
    const a1 = sheet.getRange("A1");
    a1.getFormat().getFill().setColor("#FF0000");
    const a4 = sheet.getRange("A4");
    a4.setValue(PASTE_INSTRUCTION);
    a4.getFormat().getFont().setBold(true);
    a4.getFormat().getFont().setSize(20);
    sheet.activate();
    a1.select();
}

// ===== 7. Entry point ======================================================

function main(workbook: ExcelScript.Workbook) {
    // Check everything exists before changing anything
    const sheet = workbook.getWorksheet(IMPORT_SHEET);
    if (!sheet) throw new Error(`There is no sheet called "${IMPORT_SHEET}". Paste the copied table into a sheet with that name.`);
    const tables = workbook.getTables().filter((t) => t.getName().toLowerCase().endsWith(TABLE_SUFFIX));
    if (!tables.length) throw new Error(`There is no table whose name ends in "${TABLE_SUFFIX}".`);
    const cliniciansTable = requireTable(workbook, CLINICIANS_TABLE, "Paste surgery_clinicians.csv into a sheet called surgery_clinicians and insert a table called surgery_clinicians with the columns Name, Specialty, Mnemonic.");
    const used = sheet.getUsedRange();
    if (!used) throw new Error(`The "${IMPORT_SHEET}" sheet is empty.`);

    // Read
    const patients = readPatients(used.getValues());
    const mnemonics = readClinicians(cliniciansTable);

    // Compute
    const nowMs = wallClockMs(new Date().toLocaleString("sv-SE", { timeZone: TIME_ZONE })) as number;
    const counts = countByWard(patients, nowMs, mnemonics);

    // Write. Lift every sheet's protection before writing anything, and restore it after.
    const lockedTables: ExcelScript.Table[] = [];
    const lockedOptions: ExcelScript.WorksheetProtectionOptions[] = [];
    try {
        for (const table of tables) {
            const protection = table.getWorksheet().getProtection();
            if (!protection.getProtected()) continue;
            const options = protection.getOptions();
            try {
                protection.unprotect(SHEET_PASSWORD || undefined);
            } catch (e) {
                throw new Error(`The sheet holding "${table.getName()}" could not be unprotected: SHEET_PASSWORD at the top of the script is missing or wrong.`);
            }
            lockedTables.push(table);
            lockedOptions.push(options);
        }
        for (const table of tables) writeTracker(table, counts);
    } finally {
        for (let i = 0; i < lockedTables.length; i++) {
            const protection = lockedTables[i].getWorksheet().getProtection();
            protection.protect(lockedOptions[i], SHEET_PASSWORD || undefined);
        }
    }
    resetImport(sheet, used);

    const trackerWards: string[] = [];
    for (const table of tables) {
        for (const r of table.getColumnByName("Ward").getRangeBetweenHeaderAndTotal().getValues()) trackerWards.push(wardKey(r[0]));
    }
    const missing = trackerWards.filter((w) => !counts[w]);
    const unplaced = Object.keys(counts).filter((w) => trackerWards.indexOf(w) < 0);
    console.log(`Read ${patients.length} patients and updated ${tables.map((t) => t.getName()).join(", ")}.`);
    if (patients.every((p) => p.unreviewed === null)) console.log(`No unreviewed numbers in the import, so UNRV was left unchanged.`);
    if (missing.length) console.log(`Not in the Import sheet, left unchanged: ${missing.join(", ")}`);
    if (unplaced.length) console.log(`No tracker row, NOT counted: ${unplaced.map((w) => `${w} (${counts[w].pts} patients, ${counts[w].unrv || 0} unreviewed)`).join(", ")}`);
    console.log(`The "${IMPORT_SHEET}" sheet has been cleared. Paste the next table into cell A1 of that sheet.`);
}
