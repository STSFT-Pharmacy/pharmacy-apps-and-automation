function main(workbook: ExcelScript.Workbook, rows: string[][]) {
  run(workbook, rows);
}

interface MapEntry { code: string; loc: string; sheet: string; type: string; }
interface CodeGroup { code: string; rx: RegExp; lunch: boolean; entries: MapEntry[]; }

// Upper-case, no hyphens or line breaks, "Ward 2" -> "WARD2", single spaces
function norm(s: string): string {
  return String(s).toUpperCase()
    .replace(/[\r\n ]+/g, " ")
    .replace(/[-–]/g, " ")
    .replace(/\b(WARD|EAU)\s+(\d)/g, "$1$2")
    .replace(/\s+/g, " ").trim();
}

function rxFor(code: string): RegExp {
  const e = norm(code).replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
  return new RegExp("(^|[^A-Z0-9])" + e + "(?=$|[^A-Z0-9])", "g");
}

function pushUnique(list: string[], v: string) {
  if (list.indexOf(v) === -1) list.push(v);
}

function withUnprotected(ws: ExcelScript.Worksheet, password: string, fn: () => void) {
  const p = ws.getProtection();
  const was = p.getProtected();
  const opts = was ? p.getOptions() : undefined;
  if (was) p.unprotect(password);
  try { fn(); } finally { if (was && opts) p.protect(opts, password); }
}

function writeWarnings(ws: ExcelScript.Worksheet, cell: string, lines: string[], stamp: string) {
  const box = ws.getRange(cell);
  box.getResizedRange(39, 0).clear(ExcelScript.ClearApplyTo.contents);
  const all = ["Rota warnings (updated " + stamp + ")"].concat(lines.length ? lines : ["None"]).slice(0, 40);
  box.getResizedRange(all.length - 1, 0).setValues(all.map(l => [l]));
  box.getFormat().getFont().setBold(true);
}

// Starting LocationMap. Edit the sheet afterwards, not this list.
function seedMap(): string[][] {
  const out: string[][] = [["Code", "Location", "Sheet", "Type"]];
  const ward = (sheet: string, locs: string[]) => locs.forEach(l => out.push([l, l, sheet, "WARD"]));
  ward("COTE", ["B21", "D46", "E51", "E52", "E53", "E56", "E58", "F61", "F62"]);
  ward("EMRG", ["B20", "EAU1", "EAU2", "EAU3", "EAU4"]);
  ["CARDIO", "B22", "CCU", "CPAU"].forEach(c => ["B22", "CCU", "CPAU"].forEach(l => out.push([c, l, "EMRG", "WARD"])));
  ward("MEDS", ["B26", "B28", "C32", "D40", "E50", "E54", "E55"]);
  ward("SURG", ["C30", "C31", "C33", "C36", "D41", "D42", "D47", "D48"]);
  ward("PAED", ["F63", "F64", "F65", "NICU"]);
  ward("ST", ["WARD1", "WARD2", "WARD3", "WARD5", "WARD6", "WARD7", "WARD8", "WARD10", "SCIP", "STEAU1", "STEAU2"]);
  // STH-EAU fills STEAU1 first, then STEAU2 when there is more than one person
  ["STEAU", "STH EAU", "ST EAU"].forEach(c => ["STEAU1", "STEAU2"].forEach(l => out.push([c, l, "ST", "SPREAD"])));

  // Dispensaries on Main (the second column must match the Location column of disp_and_cover)
  const disp: string[][] = [
    ["SRH-INP", "SRH-INP"], ["SRH INPATIENT", "SRH-INP"],
    ["PHOENIX", "Phoenix"], ["PHOENIX OPD", "Phoenix"],
    ["SSEH", "SSEH"],
    ["ST-INP", "ST-INP"], ["STH INPATIENT", "ST-INP"], ["STH INPATIENTS", "ST-INP"], ["ST INPATIENT", "ST-INP"],
    ["ST-OPD", "ST-OPD"], ["STH OPD", "ST-OPD"], ["ST OPD", "ST-OPD"]];
  disp.forEach(d => out.push([d[0], d[1], "MAIN", "DISP"]));
  const lunch: string[][] = [
    ["SRH-INP LUNCH", "SRH-INP"], ["SRH INPATIENT LUNCH", "SRH-INP"], ["INPT LUNCH", "SRH-INP"], ["INP LUNCH", "SRH-INP"],
    ["PHOENIX LUNCH", "Phoenix"], ["SSEH LUNCH", "SSEH"],
    ["ST-INP LUNCH", "ST-INP"], ["ST-OPD LUNCH", "ST-OPD"], ["STH OPD LUNCH", "ST-OPD"], ["OPD LUNCH", "ST-OPD"]];
  lunch.forEach(d => out.push([d[0], d[1], "MAIN", "LUNCH"]));

  out.push(["LATE", "LATE", "MAIN", "LATE"], ["LONG", "LATE", "MAIN", "LATE"]);
  out.push(["COORD", "COORD", "ALL", "COORD"]);
  out.push(["M/REC", "MEDREC", "ALL", "MEDREC"], ["MEDREC", "MEDREC", "ALL", "MEDREC"], ["MED REC", "MEDREC", "ALL", "MEDREC"]);
  // Directorate words, used only to place COORD and MEDREC when there is no ward
  [["SURG", "SURG"], ["COTE", "COTE"], ["EMERG", "EMRG"], ["MED", "MEDS"], ["PAEDS", "PAED"]]
    .forEach(d => out.push([d[0], d[0], d[1], "SHEET"]));
  return out;
}

function run(workbook: ExcelScript.Workbook, rows: string[][]) {
  const PASSWORD = "pharmacy";
  const SHEETS = ["COTE", "EMRG", "MEDS", "SURG", "PAED", "ST"];
  const WARN_CELL = "V2";        // warnings box on each directorate sheet
  const MAIN_WARN_CELL = "K2";   // warnings box on Main
  const SECTION_SHEET: { [section: string]: string } = {
    "COTE DIRECTORATE": "COTE", "EMERGENCY DIRECTORATE": "EMRG", "MEDICINE DIRECTORATE": "MEDS",
    "SURGERY DIRECTORATE": "SURG", "PAEDS DIRECTORATE": "PAED"
  };
  const MAP_HEADERS = "CODE|LOCATION|SHEET|TYPE";
  const MAP_VERSION = "version 4";   // cell F1 of LocationMap; changes when the standard list changes
  const warnMain: string[] = [];

  // ---- Location map (a sheet you can edit) ----
  let mapSheet = workbook.getWorksheet("LocationMap");
  if (mapSheet) {
    const head = mapSheet.getRange("A1:D1").getValues()[0].map(v => String(v).trim().toUpperCase());
    const ver = String(mapSheet.getRange("F1").getValue()).trim();
    if (head.join("|") !== MAP_HEADERS || ver !== MAP_VERSION) {
      mapSheet.delete();
      mapSheet = undefined;
      warnMain.push("LocationMap was out of date and was rebuilt with the standard list. Any edits you made to it were replaced.");
    }
  }
  if (!mapSheet) {
    mapSheet = workbook.addWorksheet("LocationMap");
    const seed = seedMap();
    mapSheet.getRangeByIndexes(0, 0, seed.length, 4).setValues(seed);
    mapSheet.addTable(mapSheet.getRangeByIndexes(0, 0, seed.length, 4), true).setName("tblLocationMap");
    mapSheet.getRange("F1").setValue(MAP_VERSION);
  }
  const entries: MapEntry[] = mapSheet.getUsedRange().getValues().slice(1)
    .filter(r => String(r[0]).trim() !== "")
    .map(r => ({ code: norm(String(r[0])), loc: String(r[1]).trim(), sheet: String(r[2]).trim().toUpperCase(), type: String(r[3]).trim().toUpperCase() }));

  const groups: CodeGroup[] = [];
  for (const e of entries) {
    if (e.type === "LATE") continue;
    let g = groups.filter(x => x.code === e.code)[0];
    if (!g) {
      g = { code: e.code, rx: rxFor(e.code), lunch: e.type === "LUNCH", entries: [] };
      groups.push(g);
    }
    g.entries.push(e);
  }
  groups.sort((a, b) => b.code.length - a.code.length);
  const lateCodes = entries.filter(e => e.type === "LATE").map(e => rxFor(e.code));

  // ---- Pharmacists by bleep ----
  const db = workbook.getTable("pharmacistDB").getRange().getValues();
  const bleepCol = db[0].indexOf("bleep");
  const keyCol = db[0].indexOf("Name + Bleep");
  const byBleep: { [bleep: string]: string } = {};
  db.slice(1).forEach(r => {
    const b = String(r[bleepCol]).trim();
    if (b !== "") byBleep[b] = String(r[keyCol]);
  });

  // ---- Today's date (UK) as an Excel date number ----
  const parts = new Date().toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "2-digit", year: "numeric" }).split("/");
  const today = Date.UTC(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0])) / 86400000 + 25569;
  const toSerial = (v: string): number => {
    const n = Number(v);
    if (String(v).trim() !== "" && !isNaN(n)) return n;
    const m = String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) / 86400000 + 25569 : NaN;
  };
  const todays = rows.filter(r => Math.floor(toSerial(r[1])) === today);
  if (todays.length === 0) throw new Error("The rota data has nothing for today (" + parts.join("/") + "). Nothing was changed.");

  // ---- Work out who goes where ----
  const wardSlots: { [k: string]: string[] } = {};     // sheet|ward|AM
  const traineeSlots: { [k: string]: string[] } = {};  // sheet|ward
  const dispSlots: { [k: string]: string[] } = {};     // location|AM
  const lunchSlots: { [k: string]: string[] } = {};    // location
  const lates: string[] = [];
  const spreadPeople: { [k: string]: string[] } = {};   // code|AM
  const spreadLocs: { [code: string]: { sheet: string; locs: string[] } } = {};
  const coordSlots: { [sheet: string]: { [person: string]: string[] } } = {};
  const medrecSlots: { [sheet: string]: { [person: string]: string[] } } = {};
  const sheetWarn: { [sheet: string]: string[] } = {};
  SHEETS.forEach(s => { sheetWarn[s] = []; coordSlots[s] = {}; medrecSlots[s] = {}; });

  const add = (store: { [k: string]: string[] }, key: string, person: string) => {
    if (!store[key]) store[key] = [];
    pushUnique(store[key], person);
  };
  const addRole = (store: { [sheet: string]: { [person: string]: string[] } }, sheet: string, person: string, session: string) => {
    if (!store[sheet]) return;
    if (!store[sheet][person]) store[sheet][person] = [];
    pushUnique(store[sheet][person], session);
  };

  for (const r of todays) {
    const session = String(r[3]).trim().toUpperCase() === "PM" ? "PM" : "AM";
    const section = norm(String(r[4]));
    const name = String(r[5]);
    const bleep = String(r[7]).trim();
    const trainee = norm(String(r[8])).indexOf("TRAINEE") > -1;
    const rawDuty = String(r[9]);
    if (bleep === "" || section === "ON CALL") continue;

    // Bracketed notes are ignored, except for late cover
    let text = norm(rawDuty.replace(/\([^)]*\)/g, " "));
    const hits: MapEntry[] = [];
    const fullText = norm(rawDuty.replace(/[()]/g, " "));
    let full = fullText;
    // Lunch cover is read from the whole cell, including brackets
    for (const g of groups) {
      if (g.lunch && full.search(g.rx) >= 0) {
        g.entries.forEach(e => hits.push(e));
        full = full.replace(g.rx, "$1 ");
        text = text.replace(g.rx, "$1 ");
      }
    }
    for (const g of groups) {
      if (!g.lunch && text.search(g.rx) >= 0) {
        g.entries.forEach(e => hits.push(e));
        text = text.replace(g.rx, "$1 ");
      }
    }
    const isLate = lateCodes.some(rx => fullText.search(rx) >= 0);
    if (hits.length === 0 && !isLate) continue;

    const person = byBleep[bleep];
    if (!person) {
      const note = name + " (" + bleep + ") is not in pharmacistDB: " + rawDuty.replace(/\s+/g, " ").trim();
      pushUnique(warnMain, note);
      continue;
    }
    if (full.indexOf("LUNCH") > -1) pushUnique(warnMain, "Unrecognised lunch cover for " + name + ": " + rawDuty.replace(/\s+/g, " ").trim());

    const wardHits = hits.filter(h => h.type === "WARD" || h.type === "SPREAD");
    const sheetWards: string[] = [];
    wardHits.forEach(h => pushUnique(sheetWards, h.sheet));
    const kwSheets: string[] = [];
    hits.filter(h => h.type === "SHEET").forEach(h => pushUnique(kwSheets, h.sheet));

    for (const h of hits) {
      if (h.type === "WARD") {
        if (trainee) add(traineeSlots, h.sheet + "|" + h.loc, person);
        else add(wardSlots, h.sheet + "|" + h.loc + "|" + session, person);
      } else if (h.type === "SPREAD") {
        if (!spreadLocs[h.code]) spreadLocs[h.code] = { sheet: h.sheet, locs: [] };
        pushUnique(spreadLocs[h.code].locs, h.loc);
        if (!trainee) add(spreadPeople, h.code + "|" + session, person);
        else if (spreadLocs[h.code].locs[0] === h.loc) add(traineeSlots, h.sheet + "|" + h.loc, person);
      } else if (h.type === "DISP") add(dispSlots, h.loc + "|" + session, person);
      else if (h.type === "LUNCH") add(lunchSlots, h.loc, person);
    }
    if (isLate) pushUnique(lates, person);

    const wantsCoord = hits.some(h => h.type === "COORD");
    const wantsMedrec = hits.some(h => h.type === "MEDREC");
    if (wantsCoord || wantsMedrec) {
      const targets = sheetWards.length ? sheetWards : kwSheets.length ? kwSheets : (SECTION_SHEET[section] ? [SECTION_SHEET[section]] : []);
      if (targets.length === 0) pushUnique(warnMain, "Cannot tell which team " + name + " coordinates or does MedRec for: " + rawDuty.replace(/\s+/g, " ").trim());
      targets.forEach(s => {
        if (wantsCoord) addRole(coordSlots, s, person, session);
        if (wantsMedrec) addRole(medrecSlots, s, person, session);
      });
    }
  }

  // People sharing one code (such as STH-EAU) take its rows in order and keep the same row all day
  for (const code of Object.keys(spreadLocs)) {
    const def = spreadLocs[code];
    const slotOf: { [person: string]: number } = {};
    for (const session of ["AM", "PM"]) {
      const people = spreadPeople[code + "|" + session] ?? [];
      const used: number[] = [];
      people.forEach(p => { if (slotOf[p] !== undefined) used.push(slotOf[p]); });
      people.forEach(p => {
        if (slotOf[p] === undefined) {
          let k = 0;
          while (used.indexOf(k) > -1) k++;
          slotOf[p] = k;
          used.push(k);
        }
      });
      people.forEach(p => {
        const loc = def.locs[slotOf[p]];
        if (loc) add(wardSlots, def.sheet + "|" + loc + "|" + session, p);
        else if (sheetWarn[def.sheet]) pushUnique(sheetWarn[def.sheet], code + " " + session + ": more people than rows, " + p + " left out");
      });
    }
  }

  const stamp = new Date().toLocaleString("en-GB", { timeZone: "Europe/London" });
  const duration = (sessions: string[]) => sessions.length > 1 ? "ALL DAY" : sessions[0];

  // ---- Directorate sheets ----
  for (const sheet of SHEETS) {
    const ws = workbook.getWorksheet(sheet);
    if (!ws) { warnMain.push("Sheet " + sheet + " not found."); continue; }
    const warn = sheetWarn[sheet];
    const locs: string[] = [];
    entries.filter(e => (e.type === "WARD" || e.type === "SPREAD") && e.sheet === sheet).forEach(e => pushUnique(locs, e.loc));
    const anyWard = locs.some(l => ["AM", "PM"].some(s => (wardSlots[sheet + "|" + l + "|" + s] ?? []).length > 0) || (traineeSlots[sheet + "|" + l] ?? []).length > 0);
    const hasCover = anyWard || Object.keys(coordSlots[sheet]).length > 0 || Object.keys(medrecSlots[sheet]).length > 0;

    withUnprotected(ws, PASSWORD, () => {
      if (!hasCover) {
        warn.push("No cover found in the rota for today. Cells left unchanged.");
      } else {
        const wt = workbook.getTable(sheet.toLowerCase() + "_workload");
        if (!wt) warn.push("Table " + sheet.toLowerCase() + "_workload not found.");
        else {
          const wards = wt.getColumnByName("Ward").getRangeBetweenHeaderAndTotal().getValues();
          const amR = wt.getColumnByName("Pharmacist AM").getRangeBetweenHeaderAndTotal();
          const pmR = wt.getColumnByName("Pharmacist PM").getRangeBetweenHeaderAndTotal();
          const trR = wt.getColumnByName("Trainee").getRangeBetweenHeaderAndTotal();
          const am = amR.getValues(), pm = pmR.getValues(), tr = trR.getValues();
          const rowOf: { [ward: string]: number } = {};
          wards.forEach((w, i) => { rowOf[norm(String(w[0]))] = i; });
          const noAM: string[] = [], noPM: string[] = [];
          const pick = (list: string[], label: string): string => {
            if (list.length > 1) warn.push(label + ": more than one - " + list.join(", ") + " (used the first)");
            return list[0] ?? "";
          };
          for (const loc of locs) {
            const a = wardSlots[sheet + "|" + loc + "|AM"] ?? [];
            const p = wardSlots[sheet + "|" + loc + "|PM"] ?? [];
            const t = traineeSlots[sheet + "|" + loc] ?? [];
            const i = rowOf[norm(loc)];
            if (i === undefined) {
              if (a.length + p.length + t.length > 0) warn.push(loc + " has cover but no row in " + sheet.toLowerCase() + "_workload.");
              continue;
            }
            am[i][0] = pick(a, loc + " AM");
            pm[i][0] = pick(p, loc + " PM");
            tr[i][0] = t.join(", ");
            if (a.length === 0) noAM.push(loc);
            if (p.length === 0) noPM.push(loc);
          }
          amR.setValues(am); pmR.setValues(pm); trR.setValues(tr);
          if (noAM.length) warn.push("No pharmacist AM: " + noAM.join(", "));
          if (noPM.length) warn.push("No pharmacist PM: " + noPM.join(", "));
        }

        const dt = workbook.getTable(sheet.toLowerCase() + "_dayteam");
        if (!dt) warn.push("Table " + sheet.toLowerCase() + "_dayteam not found.");
        else {
          const types = dt.getColumnByName("Type").getRangeBetweenHeaderAndTotal().getValues().map(r => norm(String(r[0])));
          const perR = dt.getColumnByName("Person").getRangeBetweenHeaderAndTotal();
          const durR = dt.getColumnByName("Duration").getRangeBetweenHeaderAndTotal();
          const per = perR.getValues(), dur = durR.getValues();
          const setRow = (type: string, person: string, sessions: string[]) => {
            const i = types.indexOf(norm(type));
            if (i === -1) { warn.push("Day team row '" + type + "' not found."); return; }
            per[i][0] = person;
            dur[i][0] = person === "" ? "" : duration(sessions);
          };
          const co = Object.keys(coordSlots[sheet]);
          if (co.length > 1) warn.push("Coordinator: more than one - " + co.join(", ") + " (used the first)");
          setRow("Coordinator", co[0] ?? "", co.length ? coordSlots[sheet][co[0]] : []);
          const mr = Object.keys(medrecSlots[sheet]);
          if (mr.length > 2) warn.push("MedRec: more than two - " + mr.join(", ") + " (used the first two)");
          setRow("Pharm-MEDREC1", mr[0] ?? "", mr.length > 0 ? medrecSlots[sheet][mr[0]] : []);
          setRow("Pharm-MEDREC2", mr[1] ?? "", mr.length > 1 ? medrecSlots[sheet][mr[1]] : []);
          perR.setValues(per); durR.setValues(dur);
        }
      }
      writeWarnings(ws, WARN_CELL, warn, stamp);
    });
  }

  // ---- Main: dispensaries, lunch cover and late team ----
  const main = workbook.getWorksheet("Main");
  if (!main) throw new Error("Sheet Main not found.");
  withUnprotected(main, PASSWORD, () => {
    const dt = workbook.getTable("disp_and_cover");
    if (!dt) warnMain.push("Table disp_and_cover not found.");
    else {
      const locCol = dt.getColumnByName("Location").getRangeBetweenHeaderAndTotal().getValues();
      const amR = dt.getColumnByName("AM").getRangeBetweenHeaderAndTotal();
      const pmR = dt.getColumnByName("PM").getRangeBetweenHeaderAndTotal();
      const luR = dt.getColumnByName("Lunch Cover").getRangeBetweenHeaderAndTotal();
      const am = amR.getValues(), pm = pmR.getValues(), lu = luR.getValues();
      const dispLocs: string[] = [];
      entries.filter(e => e.type === "DISP" || e.type === "LUNCH").forEach(e => pushUnique(dispLocs, e.loc));
      const rowOf: { [loc: string]: number } = {};
      locCol.forEach((r, i) => { rowOf[norm(String(r[0]))] = i; });
      const pick = (list: string[], label: string): string => {
        if (list.length > 1) warnMain.push(label + ": more than one - " + list.join(", ") + " (used the first)");
        return list[0] ?? "";
      };
      for (const loc of dispLocs) {
        const a = dispSlots[loc + "|AM"] ?? [], p = dispSlots[loc + "|PM"] ?? [], l = lunchSlots[loc] ?? [];
        const i = rowOf[norm(loc)];
        if (i === undefined) {
          if (a.length + p.length + l.length > 0) warnMain.push(loc + " has cover but no row in disp_and_cover.");
          continue;
        }
        am[i][0] = pick(a, loc + " AM");
        pm[i][0] = pick(p, loc + " PM");
        lu[i][0] = pick(l, loc + " lunch cover");
      }
      amR.setValues(am); pmR.setValues(pm); luR.setValues(lu);
    }

    const lt = workbook.getTable("late_team");
    if (!lt) warnMain.push("Table late_team not found.");
    else {
      const types = lt.getColumnByName("Type").getRangeBetweenHeaderAndTotal().getValues().map(r => norm(String(r[0])));
      const perR = lt.getColumnByName("Person").getRangeBetweenHeaderAndTotal();
      const per = perR.getValues();
      ["PHARMACIST1", "PHARMACIST2", "PHARMACIST3", "EXTRA 1", "EXTRA 2"].forEach((t, n) => {
        const i = types.indexOf(t);
        if (i > -1) per[i][0] = lates[n] ?? "";
        else if (lates[n]) warnMain.push("Late team row '" + t + "' not found for " + lates[n]);
      });
      if (lates.length > 5) warnMain.push("More late pharmacists than rows: " + lates.slice(5).join(", "));
      perR.setValues(per);
    }
    writeWarnings(main, MAIN_WARN_CELL, warnMain, stamp);
  });
}
