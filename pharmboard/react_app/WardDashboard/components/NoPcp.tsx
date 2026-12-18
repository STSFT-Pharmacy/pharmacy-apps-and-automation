import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from "recharts";
import type { Patient } from "../parse";
import { chartWard } from "../lib/patients";
import type { CellCopy } from "../lib/clipboard";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { ChartContainer, ChartTooltipContent } from "./ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

const BAND_COLORS: Record<string, string> = { Breached: "#dc2626", "Due soon": "#f59e0b", "On track": "#16a34a" };
const bandOf = (hrs: number) => (hrs >= 24 ? "Breached" : hrs >= 18 ? "Due soon" : "On track");
const AGEING: [string, number, number][] = [
    ["0 to 6 hrs", 0, 6],
    ["6 to 12 hrs", 6, 12],
    ["12 to 18 hrs", 12, 18],
    ["18 to 24 hrs", 18, 24],
    ["24+ hrs", 24, Infinity],
];
const duration = (hrs: number) => {
    const m = Math.round(hrs * 60);
    return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

export function NoPcp({ rows, waiting, cellCopy }: { rows: Patient[]; waiting: { p: Patient; hrs: number }[]; cellCopy: CellCopy }) {
    const ageing = useMemo(() => AGEING.map(([name, lo, hi]) => ({ name, value: waiting.filter((w) => w.hrs >= lo && w.hrs < hi).length, color: lo >= 24 ? BAND_COLORS.Breached : lo >= 18 ? BAND_COLORS["Due soon"] : BAND_COLORS["On track"] })), [waiting]);
    const wardSummary = useMemo(
        () =>
            [...new Set(rows.map((p) => chartWard(p.ward)))]
                .map((ward) => {
                    const total = rows.filter((p) => chartWard(p.ward) === ward).length;
                    const inWard = waiting.filter((w) => chartWard(w.p.ward) === ward);
                    return {
                        ward,
                        total,
                        noPcp: inWard.length,
                        breached: inWard.filter((w) => bandOf(w.hrs) === "Breached").length,
                        dueSoon: inWard.filter((w) => bandOf(w.hrs) === "Due soon").length,
                        seen: Math.round(((total - inWard.length) / total) * 100),
                        oldest: inWard.length ? inWard[0].hrs : null,
                    };
                })
                .sort((a, b) => b.breached - a.breached || b.dueSoon - a.dueSoon || b.noPcp - a.noPcp),
        [rows, waiting],
    );

    return (
        <>
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>No PCP waiting time</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ChartContainer config={{ value: { label: "Patients", color: "#16a34a" } }}>
                            <BarChart data={ageing}>
                                <CartesianGrid vertical={false} />
                                <XAxis dataKey="name" interval={0} tickLine={false} />
                                <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                                <Tooltip content={<ChartTooltipContent />} cursor={{ fill: "rgba(100,116,139,0.1)" }} />
                                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                                    {ageing.map((d) => (
                                        <Cell key={d.name} fill={d.color} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ChartContainer>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Ward summary</CardTitle>
                    </CardHeader>
                    <CardContent className="max-h-80 overflow-auto p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    {["Ward", "Patients", "No PCP", "Breached", "Due soon", "% seen", "Oldest wait"].map((h) => (
                                        <TableHead key={h}>{h}</TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {wardSummary.map((w) => (
                                    <TableRow key={w.ward}>
                                        <TableCell {...cellCopy(w.ward)}>{w.ward}</TableCell>
                                        <TableCell {...cellCopy(String(w.total))}>{w.total}</TableCell>
                                        <TableCell {...cellCopy(String(w.noPcp))}>{w.noPcp}</TableCell>
                                        <TableCell {...cellCopy(String(w.breached))} style={w.breached ? { color: BAND_COLORS.Breached, fontWeight: 600 } : undefined}>
                                            {w.breached}
                                        </TableCell>
                                        <TableCell {...cellCopy(String(w.dueSoon))} style={w.dueSoon ? { color: BAND_COLORS["Due soon"], fontWeight: 600 } : undefined}>
                                            {w.dueSoon}
                                        </TableCell>
                                        <TableCell {...cellCopy(`${w.seen}%`)}>{w.seen}%</TableCell>
                                        <TableCell {...cellCopy(w.oldest === null ? "" : duration(w.oldest))}>{w.oldest === null ? "" : duration(w.oldest)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>No PCP priority list ({waiting.length})</CardTitle>
                </CardHeader>
                <CardContent className="max-h-96 overflow-auto p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                {["Ward", "Bed", "Surname", "Forename", "Admitted", "Waiting", "Time left", "Band"].map((h) => (
                                    <TableHead key={h}>{h}</TableHead>
                                ))}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {waiting.map(({ p, hrs }, i) => (
                                <TableRow key={`${p.ward}-${p.bed}-${p.mrn}-${i}`}>
                                    <TableCell {...cellCopy(p.ward)}>{p.ward}</TableCell>
                                    <TableCell {...cellCopy(p.bed)}>{p.bed}</TableCell>
                                    <TableCell {...cellCopy(p.surname)}>{p.surname}</TableCell>
                                    <TableCell {...cellCopy(p.forename)}>{p.forename}</TableCell>
                                    <TableCell {...cellCopy(p.admitDateTime)}>{p.admitDateTime}</TableCell>
                                    <TableCell {...cellCopy(duration(hrs))}>{duration(hrs)}</TableCell>
                                    <TableCell {...cellCopy(hrs >= 24 ? `Overdue ${duration(hrs - 24)}` : duration(24 - hrs))}>
                                        {hrs >= 24 ? `Overdue ${duration(hrs - 24)}` : duration(24 - hrs)}
                                    </TableCell>
                                    <TableCell {...cellCopy(bandOf(hrs))} style={{ color: BAND_COLORS[bandOf(hrs)], fontWeight: 600 }}>{bandOf(hrs)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </>
    );
}
