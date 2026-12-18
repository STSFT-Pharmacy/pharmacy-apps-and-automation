import { SURGICAL_MNEMONICS } from "./clinicians";

export interface Status {
    code: string;
    dt: string;
    comment: string;
}

export interface Patient {
    ward: string;
    bed: string;
    surname: string;
    forename: string;
    mrn: string;
    dob: string;
    age: string;
    sex: string;
    consultant: string;
    admitDateTime: string;
    notes: string[];
    statuses: Status[];
}

export interface ParseResult {
    patients: Patient[];
    warnings: string[];
}

const pad = (n: string | number) => String(n).padStart(2, "0");

const isoDate = (d: string, t?: string) => {
    if (!d) return "";
    const [dd, mm, yy] = d.split("/");
    const y = yy.length === 2 ? "20" + yy : yy;
    return `${y}-${mm}-${dd}` + (t ? ` ${pad(t.split(":")[0])}:${t.split(":")[1]}` : "");
};

const DATE = String.raw`\d{2}\/\d{2}\/(?:\d{4}|\d{2})`;
const MRN = /^[A-Za-z]{0,3}\d{5,10}[A-Za-z]?$/;
const AGE = String.raw`\d+y(?:\s\d+m)?|\d+m(?:\s\d+d)?|\d+d|\d+`;
const RE_REST = new RegExp(String.raw`^\s*(?:(${DATE})\s+)?(${AGE})\s*([A-Z])\s+(?:(.*?)\s+)?(${DATE})\s*$`, "d");
const RE_STATUS = new RegExp(String.raw`^\s{0,4}([A-Z]{1,5})\s+(${DATE})\s+(\d{1,2}:\d{2})(.*)$`);
const RE_TOTAL = /Total Patients on Ward:\s*(\d+)/i;
const RE_SKIP = /Pharmacy - Ward List|NHS Foundation Trust|User:|Status Key:|^\s*UQ\s+-\s+Urgent Queries/;
const RE_TIME = /^\d{1,2}:\d{2}$/;
const RE_DATE = new RegExp(`^${DATE}$`);
const RE_WARD = /^[A-Z0-9][A-Z0-9:/.-]{1,11}$/;

const segments = (line: string) => [...line.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ x: m.index ?? 0, s: m[0] }));

export const isWardList = (text: string) => /Pharmacy - Ward List|Total Patients on Ward/i.test(text);

export const latestStatus = (p: Patient): Status =>
    p.statuses.reduce<Status | null>((a, s) => (!a || s.dt > a.dt ? s : a), null) ?? { code: "", dt: "", comment: "" };

export function parseWardList(text: string, fileName: string): ParseResult {
    const out: ParseResult = { patients: [], warnings: [] };
    let ward = "";
    let expectWard = false;
    let patient: (Patient & { admitDate: string; admitTime: string }) | null = null;
    let cols: { mrnX: number; sexX: number } | null = null;
    const all: (Patient & { admitDate: string; admitTime: string })[] = [];
    const fromName = fileName.match(/^([A-Za-z0-9]+?)[ _-]*ward[ _-]*list/i)?.[1];

    for (const raw of text.replace(/\r/g, "").split(/\n|\f/)) {
        const line = raw.replace(/\s+$/, "");
        let m: RegExpMatchArray | null;
        if (/Page:\s*(\d+)/.test(line)) {
            patient = null;
            cols = null;
        }
        if (/Patient Name/.test(line) && /\bBed\b/.test(line)) {
            expectWard = true;
            continue;
        }
        if (/User:/.test(line)) {
            expectWard = true;
            patient = null;
            continue;
        }
        if (RE_SKIP.test(line)) continue;
        if (!line.trim()) continue;
        if (expectWard) {
            const code = line.replace(/Admit (Date|Time)|Initial EDD/g, "").trim();
            if (!code) continue;
            expectWard = false;
            if (RE_WARD.test(code) && /[A-Z]/.test(code)) {
                ward = code;
                patient = null;
                continue;
            }
        }
        if (RE_TOTAL.test(line)) {
            ward = "";
            patient = null;
            continue;
        }
        if (patient && (m = line.match(RE_STATUS))) {
            patient.statuses.push({ code: m[1], dt: isoDate(m[2], m[3]), comment: m[4].trim() });
            continue;
        }
        const tokens = [...line.matchAll(/\S+/g)];
        const mi = tokens.findIndex((t, i) => i >= 1 && MRN.test(t[0]));
        if (mi > 0 && (tokens[0].index ?? 0) < 5) {
            const afterMrn = (tokens[mi].index ?? 0) + tokens[mi][0].length;
            const rest = line.slice(afterMrn).match(RE_REST) as (RegExpMatchArray & { indices: [number, number][] }) | null;
            if (rest) {
                const mrnX = tokens[mi].index ?? 0;
                cols = { mrnX, sexX: afterMrn + rest.indices[3][0] };
                const name = line.slice((tokens[0].index ?? 0) + tokens[0][0].length, mrnX).trim();
                const [surname, ...fore] = name.split(",");
                patient = {
                    ward: ward || fromName || "",
                    bed: tokens[0][0],
                    surname: surname.trim(),
                    forename: fore.join(",").trim(),
                    mrn: tokens[mi][0].toUpperCase(),
                    dob: isoDate(rest[1]),
                    age: rest[2],
                    sex: rest[3],
                    consultant: rest[4] || "",
                    admitDate: isoDate(rest[5]),
                    admitTime: "",
                    admitDateTime: "",
                    notes: [],
                    statuses: [],
                };
                all.push(patient);
                continue;
            }
            out.warnings.push(`Could not read patient line: ${line.trim().slice(0, 90)}`);
            continue;
        }
        if (patient && cols) {
            for (const g of segments(line)) {
                if (RE_TIME.test(g.s)) patient.admitTime = g.s;
                else if (RE_DATE.test(g.s)) continue;
                else if (g.x < cols.mrnX - 2) patient.notes.push(g.s);
                else if (g.x < cols.sexX) continue;
                else patient.consultant = patient.consultant ? patient.consultant + " " + g.s : g.s;
            }
        }
    }
    for (const p of all) {
        p.admitDateTime = p.admitDate + (p.admitTime ? ` ${pad(p.admitTime.split(":")[0])}:${p.admitTime.split(":")[1]}` : "");
        const { admitDate, admitTime, ...patientOnly } = p;
        out.patients.push(patientOnly);
    }
    return out;
}

const DIRECTORATES: [string, string[]][] = [
    ["Surgery", ["C30", "C31", "C33", "C36", "D41", "D42", "D47", "D48"]],
    ["COTE", ["B21", "D46", "E51", "E52", "E53", "E56", "E58", "F61", "F62"]],
    ["Medicine", ["B26", "B28", "D40", "E50", "E54", "E55"]],
    ["Emergency", ["EAU", "B20", "B22", "CCU", "CPAU"]],
    ["Paediatrics", ["F63", "F64", "F65", "NICU"]],
];

export const ALL_WARDS = ["DGB20", "DGB21", "DGB22", "DGB26", "DGB28", "DGC30", "DGC31", "DGC32", "DGC33", "DGC36", "DGCCU", "DGCPAU", "DGD40", "DGD41", "DGD42", "DGD46", "DGD47", "DGD48", "DGE50", "DGE51", "DGE52", "DGE53", "DGE54", "DGE55", "DGE56", "DGE58", "DGF61", "DGF62", "DGF63", "DGF64", "DGF65", "DGNICU", "EAU-SR", "EAU:1-3", "EAU:4-6", "SDEC-INP", "STEAU", "STWARD1", "STWARD2", "STWARD3", "STWARD5", "STWARD6", "STWARD7", "STWARD8", "STSURGIP", "STWARD10", "STWARD12"];

export const directorateOf = (ward: string) => {
    const code = ward.toUpperCase();
    if (code.startsWith("ST")) return "South Tyneside";
    const c = code.replace(/^DG/, "");
    return DIRECTORATES.find(([, members]) => members.some((m) => c === m || (m === "EAU" && c.startsWith("EAU"))))?.[0] ?? "Other";
};

const SURGICAL = new Set(SURGICAL_MNEMONICS);

export const isSurgicalConsultant = (consultant: string) =>
    consultant
        .split(/[\s/]+/)
        .some((part) => SURGICAL.has(part.replace(/\*/g, "").trim().toUpperCase()));

export const isMedicalBoarder = (p: Patient) => directorateOf(p.ward) === "Surgery" && !!p.consultant && !isSurgicalConsultant(p.consultant);
