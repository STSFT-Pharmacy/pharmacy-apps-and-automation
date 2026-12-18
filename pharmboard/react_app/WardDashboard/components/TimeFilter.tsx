import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { DateRangePicker } from "./DateRangePicker";

export interface TimeValue {
    olderHours: string;
    from: string;
    to: string;
}

export const EMPTY_TIME: TimeValue = { olderHours: "", from: "", to: "" };

const QUICK = [
    ["24 hrs", "24"],
    ["48 hrs", "48"],
    ["7 days", "168"],
    ["14 days", "336"],
    ["30 days", "720"],
    ["90 days", "2160"],
];

export const timeOk = (value: string, f: TimeValue, now: number) => {
    if (!f.olderHours && !f.from && !f.to) return true;
    const v = value ? new Date(value.replace(" ", "T")).getTime() : NaN;
    if (isNaN(v)) return !!f.olderHours && !f.from && !f.to;
    if (f.olderHours && v >= now - Number(f.olderHours) * 36e5) return false;
    if (f.from && v < new Date(f.from).getTime()) return false;
    if (f.to && v > new Date(f.to).getTime() + 59999) return false;
    return true;
};

export function TimeFilter({ title, hint, value, onChange }: { title: string; hint?: string; value: TimeValue; onChange: (v: TimeValue) => void }) {
    const set = (patch: Partial<TimeValue>) => onChange({ ...value, ...patch });
    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="w-32 text-sm font-medium" title={hint}>
                {title}
            </span>
            <Select value={value.olderHours} onValueChange={(olderHours) => set({ olderHours })}>
                <SelectTrigger aria-label={`${title} quick select`} className="h-8 w-48">
                    <SelectValue placeholder="Quick select" />
                </SelectTrigger>
                <SelectContent>
                    {QUICK.map(([label, hours]) => (
                        <SelectItem key={hours} value={hours}>
                            {label} ago
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <DateRangePicker from={value.from} to={value.to} onChange={(from, to) => set({ from, to })} />
            <Button variant="ghost" size="sm" onClick={() => onChange(EMPTY_TIME)}>
                Clear
            </Button>
        </div>
    );
}
