import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "../../lib/utils";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export const PopoverContent = ({ className, ...props }: React.ComponentProps<typeof PopoverPrimitive.Content>) => (
    <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="start" sideOffset={4} className={cn("z-50 rounded-md border border-slate-200 bg-white p-3 shadow-md", className)} {...props} />
    </PopoverPrimitive.Portal>
);
