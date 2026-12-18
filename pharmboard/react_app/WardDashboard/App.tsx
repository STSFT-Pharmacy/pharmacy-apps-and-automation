import { useEffect, useMemo, useState } from "react";
import { Check, BookOpen, Copy, Loader2, Upload, X } from "lucide-react";
import { version } from "../package.json";
import { ALL_WARDS, directorateOf, isMedicalBoarder, isWardList, latestStatus, parseWardList, type Patient } from "./parse";
import { pdfToText } from "./pdf";
import { ORDER_TYPES, isUnreviewedReport, parseUnreviewed, type UnreviewedItem } from "./unreviewed";
import { COLUMNS, NO_PCP, chartWard, statusOf } from "./lib/patients";
import { EXPORT, copyText } from "./lib/clipboard";
import { Button } from "./components/ui/button";
import { Charts } from "./components/Charts";
import { ALL, EMPTY_FILTERS, Filters } from "./components/Filters";
import { Guide } from "./components/Guide";
import { NoPcp } from "./components/NoPcp";
import { PatientTable } from "./components/PatientTable";
import { timeOk } from "./components/TimeFilter";

const KNOWN_STATUS = ["PRC", "PRI", "TMR", "Q", "UQ"];

export function App({ onCount }: { onCount: (n: number) => void }) {
    const [patients, setPatients] = useState<Patient[]>([]);
    const [files, setFiles] = useState<string[]>([]);
    const [unreviewed, setUnreviewed] = useState<{ items: UnreviewedItem[]; files: string[] } | null>(null);
    const [typesCopied, setTypesCopied] = useState("");
    const [warnings, setWarnings] = useState<string[]>([]);
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [loading, setLoading] = useState("");
    const [copied, setCopied] = useState("");
    const [wardsCopied, setWardsCopied] = useState("");
    const [cellCopied, setCellCopied] = useState("");
    const [guide, setGuide] = useState(false);
    const [sort, setSort] = useState({ key: "ward", dir: 1 });

    useEffect(() => onCount(patients.length), [patients.length]);

    const load = async (list: File[]) => {
        const nextPatients: Patient[] = [];
        const nextFiles: string[] = [];
        const nextWarnings: string[] = [];
        const nextItems: UnreviewedItem[] = [];
        const itemFiles: string[] = [];
        for (const f of list) {
            setLoading(f.name);
            await new Promise((resolve) => setTimeout(resolve, 0));
            let text: string;
            if (/\.pdf$/i.test(f.name)) {
                try {
                    text = await pdfToText(new Uint8Array(await f.arrayBuffer()));
                } catch (err) {
                    nextWarnings.push(`Could not read "${f.name}" as a PDF (${(err as Error).message}).`);
                    continue;
                }
            } else text = await f.text();
            if (isUnreviewedReport(text)) {
                const u = parseUnreviewed(text);
                nextItems.push(...u.items);
                itemFiles.push(`${f.name}: ${u.items.length} unreviewed items`);
                u.warnings.forEach((w) => nextWarnings.push(`${f.name}: ${w}`));
                continue;
            }
            if (!isWardList(text)) {
                nextWarnings.push(`"${f.name}" is not a Ward List or unreviewed items report.`);
                continue;
            }
            const r = parseWardList(text, f.name);
            nextPatients.push(...r.patients);
            nextFiles.push(`${f.name}: ${r.patients.length} patients`);
            const odd = [...new Set(r.patients.flatMap((p) => p.statuses.map((s) => s.code)).filter((c) => !KNOWN_STATUS.includes(c)))];
            if (odd.length) nextWarnings.push(`${f.name}: unrecognised status code(s) ${odd.join(", ")}.`);
            r.warnings.forEach((w) => nextWarnings.push(`${f.name}: ${w}`));
        }
        const next = itemFiles.length ? { items: nextItems, files: itemFiles } : null;
        if (next && !nextFiles.length) setUnreviewed(next);
        else {
            setPatients(nextPatients);
            setFiles(nextFiles);
            setUnreviewed((previous) => next ?? (patients.length ? null : previous));
            setFilters(EMPTY_FILTERS);
        }
        setWarnings(nextWarnings);
        setLoading("");
    };

    const copyRows = async () => {
        const clean = (v: string) => v.replace(/[\t\r\n]+/g, " ");
        const counts = new Map<string, string[]>();
        unreviewed?.items.forEach((i) => counts.set(i.mrn, [...(counts.get(i.mrn) ?? []), i.type]));
        const countColumns = (p: Patient) => {
            const types = counts.get(p.mrn) ?? [];
            return [types.length, ...ORDER_TYPES.map((t) => types.filter((x) => x === t).length)].map((n) => (unreviewed ? String(n) : ""));
        };
        const header = [...EXPORT.map(([h]) => h), "unreviewed_total", ...ORDER_TYPES.map((t) => `unreviewed_${t.toLowerCase()}`)];
        const text = [header, ...rows.map((p) => [...EXPORT.map(([, get]) => get(p)), ...countColumns(p)])].map((r) => r.map(clean).join("\t")).join("\n");
        setCopied((await copyText(text)) ? `Copied ${rows.length} patients` : "Copy failed");
        setTimeout(() => setCopied(""), 3000);
    };

    const copyWards = async () => {
        setWardsCopied((await copyText(ALL_WARDS.join("\n"))) ? `Copied ${ALL_WARDS.length} ward codes` : "Copy failed");
        setTimeout(() => setWardsCopied(""), 3000);
    };

    const copyTypes = async () => {
        setTypesCopied((await copyText(ORDER_TYPES.join("\n"))) ? `Copied ${ORDER_TYPES.length} order types` : "Copy failed");
        setTimeout(() => setTypesCopied(""), 3000);
    };

    const unmatched = useMemo(() => {
        if (!unreviewed || !patients.length) return 0;
        const known = new Set(patients.map((p) => p.mrn));
        return unreviewed.items.filter((i) => !known.has(i.mrn)).length;
    }, [patients, unreviewed]);

    const cellCopy = (text: string) => ({
        title: "Click to copy",
        className: "cursor-pointer hover:bg-slate-100",
        onClick: async () => {
            setCellCopied((await copyText(text)) ? `Copied ${text}` : "Copy failed");
            setTimeout(() => setCellCopied(""), 2000);
        },
    });

    const statuses = useMemo(() => [...new Set(patients.map(statusOf))].sort(), [patients]);

    const rows = useMemo(() => {
        const col = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[0];
        const now = Date.now();
        return patients
            .filter(
                (p) =>
                    (filters.directorate === ALL || directorateOf(p.ward) === filters.directorate) &&
                    (filters.wards.length === 0 || filters.wards.includes(chartWard(p.ward))) &&
                    (filters.status === ALL || statusOf(p) === filters.status) &&
                    (filters.boarders === ALL || isMedicalBoarder(p)) &&
                    timeOk(p.admitDateTime, filters.admit, now) &&
                    timeOk(latestStatus(p).dt, filters.statusTime, now),
            )
            .sort((a, b) => col.get(a).localeCompare(col.get(b), undefined, { numeric: true }) * sort.dir);
    }, [patients, filters, sort]);

    const waiting = useMemo(() => {
        const now = Date.now();
        return rows
            .filter((p) => statusOf(p) === NO_PCP)
            .map((p) => ({ p, hrs: Math.max(0, (now - new Date(p.admitDateTime.replace(" ", "T")).getTime()) / 36e5) }))
            .sort((a, b) => b.hrs - a.hrs);
    }, [rows]);

    const picker = (
        <Button asChild variant="outline">
            <label className="cursor-pointer">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {loading ? `Importing ${loading}` : "Choose reports"}
                <input
                    disabled={!!loading}
                    type="file"
                    multiple
                    accept=".pdf,.txt,text/plain,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                        load([...(e.target.files ?? [])]);
                        e.target.value = "";
                    }}
                />
            </label>
        </Button>
    );

    return (
        <div className="min-h-full p-4 text-slate-900">
            <div className="mx-auto flex max-w-7xl flex-col gap-4">
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-xl font-semibold">
                        PharmBoard <span className="text-sm font-normal text-slate-500">v{version}</span>
                    </h1>
                    {(patients.length > 0 || loading) && picker}
                    <Button variant="outline" title="Copy every ward code to paste into Excel" onClick={copyWards}>
                        {wardsCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {wardsCopied || "Copy all ward codes"}
                    </Button>
                    <Button variant="outline" title="Copy every order type to paste into Excel" onClick={copyTypes}>
                        {typesCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {typesCopied || "Copy order types"}
                    </Button>
                    {patients.length > 0 && (
                        <Button variant="destructive" title="Copy patients (no NHS number) to paste into Excel" onClick={copyRows}>
                            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                            {copied || "Copy patients"}
                        </Button>
                    )}
                    <span className="text-sm text-slate-500">{[...files, ...(unreviewed?.files ?? [])].join(", ")}</span>
                    {cellCopied && (
                        <span role="status" className="ml-auto text-sm text-slate-700">
                            {cellCopied}
                        </span>
                    )}
                    <Button variant="success" size="sm" className={cellCopied ? "" : "ml-auto"} onClick={() => setGuide((g) => !g)}>
                        {guide ? <X className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
                        {guide ? "Close guide" : "Guide"}
                    </Button>
                </div>

                <div className={guide ? "hidden" : "flex flex-col gap-4"}>
                {warnings.map((w) => (
                    <p key={w} className="text-sm text-red-600">
                        Check: {w}
                    </p>
                ))}

                {unmatched > 0 && <p className="text-sm text-red-600">Check: {unmatched} unreviewed items belong to patients who are not on the ward list.</p>}

                {patients.length === 0 && unreviewed && <p className="text-center text-sm text-slate-500">Now choose the ward list to match the unreviewed items.</p>}

                {patients.length === 0 ? (
                    !loading && <div className="flex justify-center py-24">{picker}</div>
                ) : (
                    <>
                        <Filters patients={patients} statuses={statuses} filters={filters} onChange={setFilters} />
                        <NoPcp rows={rows} waiting={waiting} cellCopy={cellCopy} />
                        <Charts rows={rows} statuses={statuses} />
                        <PatientTable rows={rows} sort={sort} onSort={(key) => setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }))} cellCopy={cellCopy} />
                    </>
                )}
                </div>

                <Guide open={guide} />
            </div>
        </div>
    );
}
