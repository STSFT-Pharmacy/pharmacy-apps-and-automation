import { readFileSync, writeFileSync } from "node:fs";

const mnemonics = [
    ...new Set(
        readFileSync("data/surgery_clinicians.csv", "utf8")
            .replace(/^﻿/, "")
            .split(/\r?\n/)
            .slice(1)
            .filter(Boolean)
            .map((line) => line.split(",").pop().replace(/\*/g, "").trim().toUpperCase())
            .filter(Boolean),
    ),
];

writeFileSync("WardDashboard/clinicians.ts", `export const SURGICAL_MNEMONICS = ${JSON.stringify(mnemonics)};\n`);
