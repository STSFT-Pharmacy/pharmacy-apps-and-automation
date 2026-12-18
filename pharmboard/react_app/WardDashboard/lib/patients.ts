import { directorateOf, latestStatus, type Patient } from "../parse";

export const NO_PCP = "No PCP";
const STATUS_COLORS: Record<string, string> = {
    PRC: "#16a34a",
    PRI: "#2563eb",
    TMR: "#7c3aed",
    Q: "#f59e0b",
    [NO_PCP]: "#dc2626",
    UQ: "#fb7185",
};
export const colorOf = (status: string) => STATUS_COLORS[status] ?? "#64748b";

export const chartWard = (ward: string) => (/^EAU[-:]/.test(ward) ? "EAU" : ward);
export const statusOf = (p: Patient) => latestStatus(p).code || NO_PCP;

export const COLUMNS: { key: string; label: string; get: (p: Patient) => string }[] = [
    { key: "directorate", label: "Directorate", get: (p) => directorateOf(p.ward) },
    { key: "ward", label: "Ward", get: (p) => p.ward },
    { key: "bed", label: "Bed", get: (p) => p.bed },
    { key: "surname", label: "Surname", get: (p) => p.surname },
    { key: "forename", label: "Forename", get: (p) => p.forename },
    { key: "mrn", label: "X number", get: (p) => p.mrn },
    { key: "age", label: "Age", get: (p) => p.age },
    { key: "sex", label: "Sex", get: (p) => p.sex },
    { key: "consultant", label: "Consultant", get: (p) => p.consultant },
    { key: "admit", label: "Admitted", get: (p) => p.admitDateTime },
    { key: "status", label: "Status", get: statusOf },
    { key: "statusAt", label: "Status set", get: (p) => latestStatus(p).dt },
];
