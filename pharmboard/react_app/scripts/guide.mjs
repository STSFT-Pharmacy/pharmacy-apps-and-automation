import { existsSync, readFileSync, writeFileSync } from "node:fs";

const pdf = existsSync("data/guide.pdf") ? readFileSync("data/guide.pdf").toString("base64") : "";

writeFileSync("WardDashboard/guide.ts", `export const GUIDE_PDF = "${pdf}";\n`);
