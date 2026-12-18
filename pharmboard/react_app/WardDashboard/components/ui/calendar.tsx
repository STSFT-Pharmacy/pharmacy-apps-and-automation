import { DayPicker, type DayPickerProps } from "react-day-picker";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const Calendar = (props: DayPickerProps) => (
    <DayPicker
        showOutsideDays
        components={{ Chevron: ({ orientation }) => (orientation === "left" ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) }}
        classNames={{
            root: "p-3 text-sm",
            months: "relative flex flex-col",
            month_caption: "flex h-8 items-center justify-center font-medium",
            nav: "absolute inset-x-0 top-0 flex h-8 items-center justify-between",
            button_previous: "flex h-8 w-8 items-center justify-center rounded-md hover:bg-slate-100",
            button_next: "flex h-8 w-8 items-center justify-center rounded-md hover:bg-slate-100",
            month_grid: "mt-2 border-collapse",
            weekday: "h-8 w-8 text-xs font-normal text-slate-500",
            day: "p-0 text-center",
            day_button: "h-8 w-8 rounded-md hover:bg-slate-100",
            range_start: "rounded-l-md bg-slate-100 [&>button]:bg-slate-900 [&>button]:text-white [&>button:hover]:bg-slate-900",
            range_end: "rounded-r-md bg-slate-100 [&>button]:bg-slate-900 [&>button]:text-white [&>button:hover]:bg-slate-900",
            range_middle: "bg-slate-100 [&>button]:rounded-none [&>button:hover]:bg-slate-200",
            today: "font-bold",
            outside: "text-slate-400",
        }}
        {...props}
    />
);
