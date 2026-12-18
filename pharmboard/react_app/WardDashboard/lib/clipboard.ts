import type { ComponentProps } from "react";
import { latestStatus, type Patient } from "../parse";

export type CellCopy = (text: string) => ComponentProps<"td">;

export const EXPORT: [string, (p: Patient) => string][] = [
    ["ward", (p) => p.ward],
    ["bed", (p) => p.bed],
    ["surname", (p) => p.surname],
    ["forename", (p) => p.forename],
    ["x_number", (p) => p.mrn],
    ["dob", (p) => p.dob],
    ["age", (p) => p.age],
    ["sex", (p) => p.sex],
    ["consultant", (p) => p.consultant],
    ["admit_datetime", (p) => p.admitDateTime],
    ["notes", (p) => p.notes.join(" | ")],
    ["status_code", (p) => latestStatus(p).code],
    ["status_datetime", (p) => latestStatus(p).dt],
    ["status_comment", (p) => latestStatus(p).comment],
];

export const copyText = async (text: string) => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;left:-9999px;top:0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
    }
};
