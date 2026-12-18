import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { App } from "./App";

export class WardDashboard implements ComponentFramework.StandardControl<IInputs, IOutputs> {
    private root: Root;
    private notifyOutputChanged: () => void;
    private patientCount = 0;

    public init(context: ComponentFramework.Context<IInputs>, notifyOutputChanged: () => void, state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
        this.notifyOutputChanged = notifyOutputChanged;
        container.className = "pharm-board h-full w-full overflow-auto";
        this.root = createRoot(container);
        this.root.render(
            createElement(App, {
                onCount: (n: number) => {
                    this.patientCount = n;
                    this.notifyOutputChanged();
                },
            }),
        );
    }

    public updateView(): void {
        return;
    }

    public getOutputs(): IOutputs {
        return { patientCount: this.patientCount };
    }

    public destroy(): void {
        this.root.unmount();
    }
}
