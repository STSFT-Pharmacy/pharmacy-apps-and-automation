import * as React from "react";
import { ResponsiveContainer } from "recharts";
import { cn } from "../../lib/utils";

export type ChartConfig = Record<string, { label: string; color: string }>;

export const chartKey = (k: string) => `--color-${k.replace(/\W/g, "_")}`;
export const chartColor = (k: string) => `var(${chartKey(k)})`;

interface TooltipItem {
    dataKey?: string | number;
    name?: string;
    value?: number;
    color?: string;
    payload?: { fill?: string };
}

const ChartContext = React.createContext<ChartConfig>({});

export const ChartContainer = ({ config, className, children }: { config: ChartConfig; className?: string; children: React.ReactElement }) => (
    <ChartContext.Provider value={config}>
        <div
            className={cn("h-64 w-full text-xs [&_.recharts-cartesian-axis-tick_text]:fill-slate-500 [&_.recharts-cartesian-grid_line]:stroke-slate-200", className)}
            style={Object.fromEntries(Object.entries(config).map(([k, v]) => [chartKey(k), v.color])) as React.CSSProperties}
        >
            <ResponsiveContainer>{children}</ResponsiveContainer>
        </div>
    </ChartContext.Provider>
);

export const ChartTooltipContent = ({ active, payload, label }: { active?: boolean; payload?: TooltipItem[]; label?: string | number }) => {
    const config = React.useContext(ChartContext);
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
            {label && <div className="mb-1 font-medium">{label}</div>}
            {payload.map((item) => {
                const key = String(item.dataKey === "value" && item.name ? item.name : (item.dataKey ?? item.name));
                return (
                    <div key={key} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: item.color ?? item.payload?.fill }} />
                        <span className="text-slate-600">{config[key]?.label ?? config[String(item.dataKey)]?.label ?? key}</span>
                        <span className="ml-auto font-medium">{item.value}</span>
                    </div>
                );
            })}
        </div>
    );
};

export const ChartLegendContent = ({ payload }: { payload?: { value?: string; color?: string }[] }) => {
    const config = React.useContext(ChartContext);
    return (
        <div className="flex flex-wrap justify-center gap-4 pt-2">
            {payload?.map((item) => (
                <div key={String(item.value)} className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: item.color }} />
                    {config[String(item.value)]?.label ?? item.value}
                </div>
            ))}
        </div>
    );
};
