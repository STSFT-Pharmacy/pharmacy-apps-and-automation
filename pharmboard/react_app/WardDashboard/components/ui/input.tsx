import * as React from "react";
import { cn } from "../../lib/utils";

export const Input = ({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input className={cn("h-9 rounded-md border border-slate-200 bg-white px-3 text-sm", className)} {...props} />
);
