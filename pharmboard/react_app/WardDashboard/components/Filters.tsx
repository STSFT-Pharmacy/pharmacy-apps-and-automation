import { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { directorateOf, type Patient } from "../parse";
import { chartWard } from "../lib/patients";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Checkbox } from "./ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { FilterField } from "./FilterField";
import { EMPTY_TIME, TimeFilter } from "./TimeFilter";

export const ALL = "all";

export const EMPTY_FILTERS = {
    directorate: ALL,
    status: ALL,
    wards: [] as string[],
    boarders: ALL,
    admit: EMPTY_TIME,
    statusTime: EMPTY_TIME,
};

export function Filters({ patients, statuses, filters, onChange }: { patients: Patient[]; statuses: string[]; filters: typeof EMPTY_FILTERS; onChange: (f: typeof EMPTY_FILTERS) => void }) {
    const set = (patch: Partial<typeof EMPTY_FILTERS>) => onChange({ ...filters, ...patch });
    const directorates = useMemo(() => [...new Set(patients.map((p) => directorateOf(p.ward)))].sort(), [patients]);
    const wardOptions = useMemo(
        () => [...new Set(patients.filter((p) => filters.directorate === ALL || directorateOf(p.ward) === filters.directorate).map((p) => chartWard(p.ward)))].sort(),
        [patients, filters.directorate],
    );

    return (
        <Card>
            <CardContent className="flex flex-col gap-2 p-3">
                <div className="flex flex-wrap items-end gap-2">
                    <FilterField label="Directorate">
                        <Select
                            value={filters.directorate}
                            onValueChange={(directorate) => set({ directorate, wards: [] })}
                        >
                            <SelectTrigger aria-label="Directorate" className="h-8">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>All directorates</SelectItem>
                                {directorates.map((d) => (
                                    <SelectItem key={d} value={d}>
                                        {d}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </FilterField>
                    <FilterField label="Wards">
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button variant="outline" size="sm" className="h-8 w-44 justify-between font-normal" aria-label="Wards">
                                    {filters.wards.length === 0 ? "All wards" : filters.wards.length === 1 ? filters.wards[0] : `${filters.wards.length} wards`}
                                    <ChevronDown className="h-4 w-4 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="flex max-h-80 w-56 flex-col gap-1 overflow-auto p-2">
                                <Button variant="ghost" size="sm" className="justify-start" onClick={() => set({ wards: [] })}>
                                    Clear selection
                                </Button>
                                {wardOptions.map((w) => (
                                    <label key={w} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1 text-sm hover:bg-slate-100">
                                        <Checkbox
                                            checked={filters.wards.includes(w)}
                                            onCheckedChange={(on) => set({ wards: on ? [...filters.wards, w] : filters.wards.filter((x) => x !== w) })}
                                        />
                                        {w}
                                    </label>
                                ))}
                            </PopoverContent>
                        </Popover>
                    </FilterField>
                    <FilterField label="Status">
                        <Select value={filters.status} onValueChange={(status) => set({ status })}>
                            <SelectTrigger aria-label="Status" className="h-8">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>All statuses</SelectItem>
                                {statuses.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {s}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </FilterField>
                    <FilterField label="Medical boarders">
                        <Select value={filters.boarders} onValueChange={(boarders) => set({ boarders })}>
                            <SelectTrigger aria-label="Medical boarders" className="h-8 w-56">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>All patients</SelectItem>
                                <SelectItem value="boarders">Medical boarders only</SelectItem>
                            </SelectContent>
                        </Select>
                    </FilterField>
                    <Button variant="ghost" size="sm" className="ml-auto" onClick={() => onChange(EMPTY_FILTERS)}>
                        Reset filters
                    </Button>
                </div>
                <TimeFilter title="Admit date/time" value={filters.admit} onChange={(admit) => set({ admit })} />
                <TimeFilter title="Status date/time" hint="Patients with no status (No PCP) only match the quick select options" value={filters.statusTime} onChange={(statusTime) => set({ statusTime })} />
            </CardContent>
        </Card>
    );
}
