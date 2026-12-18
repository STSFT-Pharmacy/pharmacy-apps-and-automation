import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { directorateOf, type Patient } from "../parse";
import { chartWard, colorOf, statusOf } from "../lib/patients";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { ChartContainer, ChartLegendContent, ChartTooltipContent, chartColor } from "./ui/chart";

const count = (values: string[]) => {
    const m = new Map<string, number>();
    values.forEach((v) => m.set(v, (m.get(v) ?? 0) + 1));
    return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name));
};

export function Charts({ rows, statuses }: { rows: Patient[]; statuses: string[] }) {
    const statusConfig = useMemo(() => Object.fromEntries(statuses.map((st) => [st, { label: st, color: colorOf(st) }])), [statuses]);

    const perWard = useMemo(() => count(rows.map((p) => chartWard(p.ward))), [rows]);
    const perStatus = useMemo(() => count(rows.map(statusOf)), [rows]);
    const perDirectorate = useMemo(
        () =>
            [...new Set(rows.map((p) => directorateOf(p.ward)))].sort().map((name) => {
                const inDir = rows.filter((p) => directorateOf(p.ward) === name);
                return Object.fromEntries([["name", name], ...statuses.map((s) => [s, inDir.filter((p) => statusOf(p) === s).length])]);
            }),
        [rows, statuses],
    );

    return (
        <div className="grid gap-4 md:grid-cols-2">
            <Card className="md:col-span-2">
                <CardHeader>
                    <CardTitle>Patients per ward</CardTitle>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={{ value: { label: "Patients", color: "#2563eb" } }}>
                        <BarChart data={perWard}>
                            <CartesianGrid vertical={false} />
                            <XAxis dataKey="name" interval={0} angle={-45} textAnchor="end" height={60} tickLine={false} />
                            <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                            <Tooltip content={<ChartTooltipContent />} cursor={{ fill: "rgba(100,116,139,0.1)" }} />
                            <Bar dataKey="value" fill={chartColor("value")} radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Status split</CardTitle>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={statusConfig}>
                        <PieChart>
                            <Pie data={perStatus} dataKey="value" nameKey="name" outerRadius={90} label>
                                {perStatus.map((d) => (
                                    <Cell key={d.name} fill={chartColor(d.name)} />
                                ))}
                            </Pie>
                            <Tooltip content={<ChartTooltipContent />} />
                            <Legend content={<ChartLegendContent />} />
                        </PieChart>
                    </ChartContainer>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Patients per directorate by status</CardTitle>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={statusConfig}>
                        <BarChart data={perDirectorate}>
                            <CartesianGrid vertical={false} />
                            <XAxis dataKey="name" interval={0} tickLine={false} />
                            <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                            <Tooltip content={<ChartTooltipContent />} cursor={{ fill: "rgba(100,116,139,0.1)" }} />
                            <Legend content={<ChartLegendContent />} />
                            {statuses.map((st) => (
                                <Bar key={st} dataKey={st} stackId="a" fill={chartColor(st)} />
                            ))}
                        </BarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
        </div>
    );
}
