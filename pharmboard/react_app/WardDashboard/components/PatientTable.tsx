import { ArrowDown, ArrowUp } from "lucide-react";
import type { Patient } from "../parse";
import { COLUMNS, colorOf, statusOf } from "../lib/patients";
import type { CellCopy } from "../lib/clipboard";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

export function PatientTable({ rows, sort, onSort, cellCopy }: { rows: Patient[]; sort: { key: string; dir: number }; onSort: (key: string) => void; cellCopy: CellCopy }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Patients ({rows.length})</CardTitle>
            </CardHeader>
            <CardContent className="max-h-[32rem] overflow-auto p-0">
                <Table>
                    <TableHeader>
                        <TableRow>
                            {COLUMNS.map((c) => (
                                <TableHead key={c.key}>
                                    <button className="inline-flex items-center gap-1" onClick={() => onSort(c.key)}>
                                        {c.label}
                                        {sort.key === c.key && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                                    </button>
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((p, i) => (
                            <TableRow key={`${p.ward}-${p.bed}-${p.mrn}-${i}`}>
                                {COLUMNS.map((c) => (
                                    <TableCell key={c.key} {...cellCopy(c.get(p))} style={c.key === "status" ? { color: colorOf(statusOf(p)), fontWeight: 600 } : undefined}>
                                        {c.get(p)}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}
