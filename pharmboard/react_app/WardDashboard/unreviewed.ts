export const ORDER_TYPES = ["SCH", "PRN", "NR", "STA", "ONE"];

export interface UnreviewedItem {
    mrn: string;
    type: string;
}

const RE_ITEM = /^\s*([A-Za-z]{0,3}(?: ?\d){5,10}(?: ?[A-Za-z])?)\s.*\d ?\/ ?\d ?\d ?\/ ?\d ?\d(?: ?\d ?\d)? ?-(?: ?\d){4}\s+([A-Z]{2,4})\b/;
const RE_TOTAL = /Grand Total\s*=\s*([\d,]+)/i;

export const isUnreviewedReport = (text: string) => /Unit Number\s+Patient Name\s+Patients Location/i.test(text);

export function parseUnreviewed(text: string) {
    const items: UnreviewedItem[] = [];
    const warnings: string[] = [];
    let total = NaN;
    for (const line of text.split(/\r?\n|\f/)) {
        const m = line.match(RE_ITEM);
        if (m) items.push({ mrn: m[1].replace(/ /g, "").toUpperCase(), type: m[2] });
        const t = line.match(RE_TOTAL);
        if (t) total = Number(t[1].replace(/,/g, ""));
    }
    if (Number.isNaN(total)) warnings.push("No grand total found, so the item count could not be checked.");
    else if (total !== items.length) warnings.push(`Read ${items.length} items but the report total is ${total}.`);
    const odd = [...new Set(items.map((i) => i.type).filter((t) => !ORDER_TYPES.includes(t)))];
    if (odd.length) warnings.push(`unrecognised order type(s) ${odd.join(", ")}.`);
    return { items, warnings };
}
