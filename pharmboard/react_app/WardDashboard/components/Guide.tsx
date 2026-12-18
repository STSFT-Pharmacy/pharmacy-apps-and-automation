import { useEffect, useRef, useState } from "react";
import { GUIDE_PDF } from "../guide";
import { openPdf } from "../pdf";

export function Guide({ open }: { open: boolean }) {
    const [status, setStatus] = useState("");
    const host = useRef<HTMLDivElement>(null);
    const drawn = useRef(false);

    useEffect(() => {
        if (!open || drawn.current || !GUIDE_PDF) return;
        drawn.current = true;
        setStatus("Loading guide");
        (async () => {
            try {
                const doc = await openPdf(Uint8Array.from(atob(GUIDE_PDF), (c) => c.charCodeAt(0)));
                for (let n = 1; n <= doc.numPages; n++) {
                    const page = await doc.getPage(n);
                    const viewport = page.getViewport({ scale: 1.5 });
                    const canvas = document.createElement("canvas");
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    canvas.className = "h-auto w-full rounded-md border border-slate-200 bg-white shadow-sm";
                    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
                    host.current?.appendChild(canvas);
                }
                setStatus("");
            } catch (err) {
                drawn.current = false;
                setStatus(`Could not open the guide (${(err as Error).message}).`);
            }
        })();
    }, [open]);

    return (
        <div className={open ? "mx-auto flex w-full max-w-4xl flex-col gap-4" : "hidden"}>
            {!GUIDE_PDF && <p className="py-16 text-center text-slate-500">The guide has not been added to this build yet.</p>}
            {status && <p className="text-sm text-slate-600">{status}</p>}
            <div ref={host} className="flex flex-col gap-4" />
        </div>
    );
}
