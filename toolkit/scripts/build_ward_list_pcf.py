#!/usr/bin/env python3
"""Builds power_app/WardListConverterPcf_solution.zip: a one-control canvas app whose code
component (a hand-written PCF-style control embedded in the .msapp) shows dist/index.html.

Usage: build_ward_list_pcf.py --html page.html [--app --solution --title --desc --out]
Template = the unpacked Workload Figures msapp (already carries a working embedded code component).
Needs `pac` on PATH (export PATH="$PATH:$HOME/.dotnet/tools")."""
import json, os, re, shutil, subprocess, sys, tempfile, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXPORT = os.path.join(ROOT, "templates", "workload_export")
TEMPLATE_MSAPP = os.path.join(EXPORT, "CanvasApps", "cr5d5_workloadfigures_5d310_DocumentUri.msapp")
# Per-project settings, overridable on the command line (see main block). Defaults = the ward list converter.
CONVERTER_HTML = None                              # required: --html path/to/page.html
OUT_ZIP = os.path.join(ROOT, "out", "WardListConverterPcf_solution.zip")
APP = "cr5d5_wardlistconverterpcf_9e4a1"          # new name, so it never overwrites an existing app
SOLUTION = "WardListConverterPcfSolution"
APP_TITLE = "Ward List Converter"                 # name shown in Power Apps
APP_DESC = "Convert Ward List PDF reports"
# Studio refuses controls that are not registered in Dataverse, so reuse the name already registered in the
# user's environment (stdh_WorkloadTools.WorkloadPlanner) and swap only the embedded bundle.
NS, CTOR, PREFIX = "WorkloadTools", "WorkloadPlanner", "stdh_"
DISPLAY = "Workload Planner"
CTRL_ID = f"{PREFIX}{NS}.{CTOR}"                  # what Studio calls the control

# ---- the code component: an iframe that shows the converter page --------------------------
BUNDLE = """/* Hand-written code component: hosts the Ward List Converter page in an iframe. */
(function () {
  var HTML = %s;
  function C() {}
  C.prototype.init = function (context, notify, state, container) {
    this.f = document.createElement("iframe");
    this.f.style.cssText = "border:0;width:100%%;height:100%%;display:block";
    // same-origin so the page's PDF worker (blob URL) and downloads work; the page is our own code
    this.f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-downloads allow-modals allow-forms allow-popups");
    this.f.srcdoc = HTML;
    container.style.width = "100%%"; container.style.height = "100%%";
    container.appendChild(this.f);
  };
  C.prototype.updateView = function () {};
  C.prototype.getOutputs = function () { return {}; };
  C.prototype.destroy = function () { if (this.f && this.f.parentNode) this.f.parentNode.removeChild(this.f); };
  if (window.ComponentFramework && window.ComponentFramework.registerControl) {
    ComponentFramework.registerControl('%s.%s', C);
  } else {
    window.%s = window.%s || {};
    window.%s.%s = C;
  }
})();
"""
CSS = "/* no styles: the converter page carries its own */\n"


def rename(text):
    text = text.replace("Pharmacy Workload Planner: builds the daily directorate workload table from Ward List and Review List reports", "Ward List Converter")
    for a, b in (("stdh_WorkloadTools.WorkloadPlanner", CTRL_ID),
                 ("WorkloadTools.WorkloadPlanner", f"{NS}.{CTOR}"),
                 ("WorkloadPlanner", CTOR), ("WorkloadTools", NS), ("Workload Planner", DISPLAY)):
        text = text.replace(a, b)
    return text


def trim_definition(d):
    """Drop the Workload app's custom properties from a control definition dict (in place).
    Fields are JSON strings in the DynamicControlDefinitionJson form and plain lists in pkgs/ templates."""
    gone = {"reportsData", "configData", "userName", "saveStatus", "saveRequest"}
    for key, fn in (("Properties", lambda v: [p for p in v if p["Name"] not in gone]),
                    ("AuthConfigProperties", lambda v: [{k: x for k, x in a.items() if k not in gone} for a in v]),
                    ("Resources", trim_resources)):
        v = d[key]
        d[key] = fn(v) if isinstance(v, list) else json.dumps(fn(json.loads(v)), separators=(",", ":"))
    return d


def trim_resources(res):
    gone = {"reportsData", "configData", "userName", "saveStatus", "saveRequest"}
    for r in res:
        if r["Type"] != 3:
            continue
        j = json.loads(r["Path"])
        data = j["Data"]
        if j["Id"] == "ManifestTemplate":
            data["Properties"]["Properties"] = {k: v for k, v in data["Properties"]["Properties"].items() if k not in gone}
        elif j["Id"] == "ManifestPropertyTypes":
            data["Properties"] = [p for p in data["Properties"] if p["Name"] not in gone]
        r["Path"] = json.dumps(j, separators=(",", ":"))
    return res


def build_msapp(work):
    src = os.path.join(work, "src"); os.makedirs(src)
    run = lambda *a: subprocess.run(a, check=True, capture_output=True, text=True)
    run("pac", "canvas", "unpack", "--msapp", TEMPLATE_MSAPP, "--sources", src)

    # 1. strip the SharePoint tables, flow, connections and old screen
    for p in ("DataSources", "pkgs/TableDefinitions", "pkgs/Wadl", "Entropy", "Src/EditorState/Screen1.editorstate.json",
              "Other/Src/Screen1.pa.yaml", "Connections/default.cds.json"):
        full = os.path.join(src, p)
        shutil.rmtree(full) if os.path.isdir(full) else os.remove(full)
    os.makedirs(os.path.join(src, "DataSources"))
    open(os.path.join(src, "Connections", "Connections.json"), "w").write("{}")

    # 2. rename the control everywhere and trim its definition
    res_dir = os.path.join(src, "Other", "Resources", "Controls")
    os.remove(os.path.join(res_dir, "WorkloadTools.WorkloadPlanner.bundle.js"))
    os.remove(os.path.join(res_dir, "css", "WorkloadTools.WorkloadPlanner.WorkloadPlanner.css"))
    html = open(CONVERTER_HTML, encoding="utf-8").read()
    bundle = BUNDLE % (json.dumps(html).replace("</", "<\\/"), NS, CTOR, NS, NS, NS, CTOR)
    open(os.path.join(res_dir, f"{NS}.{CTOR}.bundle.js"), "w", encoding="utf-8").write(bundle)
    open(os.path.join(res_dir, "css", f"{NS}.{CTOR}.{CTOR}.css"), "w").write(CSS)

    tdir = os.path.join(src, "pkgs", "PcfControlTemplates")
    (old,) = os.listdir(tdir)
    t = json.loads(rename(open(os.path.join(tdir, old), encoding="utf-8").read()))
    trim_definition(t)
    os.remove(os.path.join(tdir, old))
    json.dump(t, open(os.path.join(tdir, f"{DISPLAY}_{t['Version']}.json"), "w", encoding="utf-8"), indent=2)

    for f in ("ControlTemplates.json", "CanvasManifest.json"):
        p = os.path.join(src, f)
        s = rename(open(p, encoding="utf-8").read())
        s = s.replace("Create workload tables from reports available in Meditech", APP_DESC)
        s = s.replace('"Workload Figures"', json.dumps(APP_TITLE))
        open(p, "w", encoding="utf-8").write(s)

    # 3. a screen with just the control
    open(os.path.join(src, "Src", "Screen1.fx.yaml"), "w", encoding="utf-8").write(
        f"""Screen1 As screen:
    LoadingSpinnerColor: =RGBA(98, 100, 167, 1)

    "wpPlanner As '{DISPLAY}'":
        DisplayMode: =DisplayMode.Edit
        Height: =Parent.Height
        PCFTeamsTheme: ="default"
        Width: =Parent.Width
        X: =0
        Y: =0
        ZIndex: =1
""")
    msapp = os.path.join(work, "app.msapp")
    r = subprocess.run(["pac", "canvas", "pack", "--sources", src, "--msapp", msapp, "--overwrite"], capture_output=True, text=True)
    print(r.stdout[-800:], r.stderr[-800:])
    r.check_returncode()
    return msapp


def build_solution(msapp):
    os.makedirs(os.path.dirname(OUT_ZIP), exist_ok=True)
    xml_dir = EXPORT
    app_path = f"CanvasApps/{APP}_DocumentUri.msapp"
    bg_path = f"CanvasApps/{APP}_BackgroundImageUri"

    sol = open(os.path.join(xml_dir, "solution.xml"), encoding="utf-8").read()
    sol = re.sub(r"<UniqueName>ExportComponents\w+</UniqueName>", f"<UniqueName>{SOLUTION}</UniqueName>", sol)
    sol = sol.replace('description="ExportComponentsee3da2e3e6f346ac9c3a0959c093ffef"', f'description="{SOLUTION}"')
    sol = re.sub(r'\s*<RootComponent type="29"[^>]*/>', "", sol)
    sol = sol.replace("cr5d5_workloadfigures_5d310", APP)

    cust = open(os.path.join(xml_dir, "customizations.xml"), encoding="utf-8").read()
    cust = re.sub(r"<Workflows>.*?</Workflows>", "<Workflows></Workflows>", cust, flags=re.S)
    cust = re.sub(r"<connectionreferences>.*?</connectionreferences>", "", cust, flags=re.S)
    cust = cust.replace("cr5d5_workloadfigures_5d310", APP)
    cust = re.sub(r"<AdditionalUris>.*?</AdditionalUris>", "<AdditionalUris />", cust, flags=re.S)
    cust = re.sub(r"<ConnectionReferences>.*?</ConnectionReferences>", "<ConnectionReferences>{}</ConnectionReferences>", cust, flags=re.S)
    cust = re.sub(r'\{"dependencyid":"ce4a7fcf[^}]*\},', "", cust)  # keep only the control dependency, not the flow
    cust = cust.replace("<DisplayName>Workload Figures</DisplayName>", f"<DisplayName>{APP_TITLE}</DisplayName>")
    cust = cust.replace("Create workload tables from reports available in Meditech", APP_DESC)

    ctypes = open(os.path.join(xml_dir, "[Content_Types].xml"), encoding="utf-8-sig").read().replace("cr5d5_workloadfigures_5d310", APP)

    for name, text in (("solution.xml", sol), ("customizations.xml", cust), ("[Content_Types].xml", ctypes)):
        assert "workloadfigures" not in text.lower() and "WPDelete" not in text and "sharepoint" not in text.lower(), name
    bg = open(os.path.join(xml_dir, "CanvasApps", "cr5d5_workloadfigures_5d310_BackgroundImageUri"), "rb").read()
    with zipfile.ZipFile(OUT_ZIP, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", "﻿" + ctypes)
        z.writestr("solution.xml", sol)
        z.writestr("customizations.xml", cust)
        z.write(msapp, app_path)
        z.writestr(bg_path, bg)
    print("wrote", OUT_ZIP, os.path.getsize(OUT_ZIP), "bytes")


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(description="Build a canvas-app solution zip that embeds one HTML page as a code component")
    ap.add_argument("--html", required=True); ap.add_argument("--app", help="new app schema name, e.g. cr5d5_myproject_1a2b3")
    ap.add_argument("--solution"); ap.add_argument("--title"); ap.add_argument("--desc"); ap.add_argument("--out")
    a = ap.parse_args()
    CONVERTER_HTML = a.html; APP = a.app or APP; SOLUTION = a.solution or SOLUTION
    APP_TITLE = a.title or APP_TITLE; APP_DESC = a.desc or APP_DESC; OUT_ZIP = a.out or OUT_ZIP
    with tempfile.TemporaryDirectory() as work:
        build_solution(build_msapp(work))
