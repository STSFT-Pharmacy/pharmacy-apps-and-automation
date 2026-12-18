import type { ReactNode } from "react";

export const FilterField = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex flex-col gap-0.5">
        <span className="text-[10px] leading-none text-slate-500">{label}</span>
        {children}
    </div>
);
