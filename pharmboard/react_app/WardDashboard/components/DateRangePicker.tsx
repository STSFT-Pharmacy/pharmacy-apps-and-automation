import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Calendar } from "./ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, h) => `${pad(h)}:00`);
const show = (v: string) => `${format(new Date(v), "LLL dd, y")} ${v.slice(11, 16)}`;

export function DateRangePicker({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
    const fromTime = from.slice(11, 16) || "00:00";
    const toTime = to.slice(11, 16) || "23:59";
    const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="justify-start px-2.5 font-normal" aria-label="Date range">
                    <CalendarIcon className="h-4 w-4" />
                    {from ? (to ? `${show(from)} - ${show(to)}` : show(from)) : <span>Pick a date</span>}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
                <Calendar
                    mode="range"
                    numberOfMonths={2}
                    selected={from ? { from: new Date(from.slice(0, 10) + "T00:00"), to: to ? new Date(to.slice(0, 10) + "T00:00") : undefined } : undefined}
                    defaultMonth={from ? new Date(from.slice(0, 10) + "T00:00") : undefined}
                    onSelect={(r) => onChange(r?.from ? `${day(r.from)}T${fromTime}` : "", r?.to ? `${day(r.to)}T${toTime}` : "")}
                />
                <div className="flex items-center gap-2 border-t border-slate-200 p-3 text-sm">
                    From
                    <Select value={fromTime} disabled={!from} onValueChange={(t) => onChange(`${from.slice(0, 10)}T${t}`, to)}>
                        <SelectTrigger aria-label="From hour" className="h-8 w-24">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {HOURS.map((h) => (
                                <SelectItem key={h} value={h}>
                                    {h}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    To
                    <Select value={toTime} disabled={!to} onValueChange={(t) => onChange(from, `${to.slice(0, 10)}T${t}`)}>
                        <SelectTrigger aria-label="To hour" className="h-8 w-24">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {[...HOURS, "23:59"].map((h) => (
                                <SelectItem key={h} value={h}>
                                    {h}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </PopoverContent>
        </Popover>
    );
}
