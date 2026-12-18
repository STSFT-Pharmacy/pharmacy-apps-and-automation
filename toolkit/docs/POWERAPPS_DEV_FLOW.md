# Local development flow: build Power Apps and code components locally, push with `pac`

Written Nov 2026 from working sessions in this repo. Environment: **STSFT Pharmacy** (Dataverse for Teams),
`https://orgc47ff6fd.crm11.dynamics.com/`, publisher prefix `cr5d5`. Linux, `pac` 2.14.1, node 22 (mise), .NET 10.

Status tags: **VERIFIED** = seen working. **NOT VERIFIED** = built or run, but nobody confirmed the result.
The GUI route (Studio import, Add component) is blocked in Teams, so everything below goes through the CLI.

## 0. Setup (once)
```bash
export PATH="$PATH:$HOME/.dotnet/tools"        # put in ~/.bashrc
pac auth create --environment https://orgc47ff6fd.crm11.dynamics.com/   # opens browser sign-in; run it yourself
pac auth list                                   # * marks the ACTIVE profile; imports go there
pac org who                                     # confirm the environment before every push
```
There is a second profile, "DO NOT BUILD - NHSmail Default". Check `pac auth list` before importing. `pac auth select --index N` switches.

## 1. Which route do I need?
| I want to... | Route | Section |
| --- | --- | --- |
| A canvas app made of normal controls (labels, buttons, text boxes) | Generate sources, `pac canvas pack`, solution zip, `pac solution import` | 2 |
| Custom code (HTML/JS/TS) running inside an app | Real code component with `pac pcf push` (preferred) | 3 |
| Same, quick and dirty, without registering anything | Embed a bundle under the already-registered control name | 4 |

## 2. Canvas app from source -> solution -> environment (VERIFIED for pack and import; app behaviour NOT opened in Studio)
Example: `scripts/build_calendar_todo.py` (Calendar and To-do, two screens, navigation buttons).
1. **Start from an unpacked app that already packs**: `templates/guide_app_src` (has Label, Button, Text box templates).
   Never hand-write an `.msapp`. Only `pac canvas pack` makes one. See `POWERAPPS_MSAPP_GUIDE.md` for syntax rules.
2. **Generate** `Src/<Screen>.fx.yaml` files (the script writes them with Python f-strings). Update `ScreenOrder` in
   `CanvasManifest.json` and `ScreensOrder` in `Other/Src/_EditorState.pa.yaml`.
3. **Pack**: `pac canvas pack --sources <dir> --msapp app.msapp --overwrite`. `PA2001 Checksum mismatch` is expected after edits.
   Pack only proves the YAML parses. Formula errors only show in Studio.
4. **Wrap in a solution zip**: three XML files at the zip root plus `CanvasApps/<app>_DocumentUri.msapp` and
   `<app>_BackgroundImageUri`. The scripts copy the XML from `templates/guide_solution.zip` and swap names.
   Use a **new** app `Name` (e.g. `cr5d5_calendartodo_6b3d1`) and solution `UniqueName`, otherwise the import **overwrites** the old app.
5. **Check** before pushing: XML parses, `unzip -l` shows the XML at the root (not in a folder), and
   `pac canvas unpack` of the packed msapp shows your screens.
6. **Import** (VERIFIED, ~40 s):
   ```bash
   pac org who
   pac solution import --path out/CalendarTodo_solution.zip --publish-changes --async --max-async-wait-time 8
   pac solution list                       # confirm the solution is there
   ```
7. Open the app in Studio (Apps > edit) and look for red formula errors. Collections reset when the app closes.
   Keep the zip as the backup. Rebuild with the script, re-import with the same app name to update.

## 3. Publishing a real code component (PCF) with `pac pcf push` (VERIFIED: push worked)
```bash
mkdir -p pcf/MyControl && cd pcf/MyControl     # MUST be a new empty folder
pac pcf init --namespace MyNs --name MyControl --template field --run-npm-install
```
- **Run init in an empty folder.** In the repo root it crashes with `IOException: .gitignore already exists` after
  writing `eslint.config.mjs`, `pcfconfig.json`, `tsconfig.json`. Delete those if it happens.
- Layout: the outer `MyControl/` is the **project root** (`MyControl.pcfproj`, `package.json`, `node_modules`).
  The inner `MyControl/MyControl/` holds `index.ts` and `ControlManifest.Input.xml`.
- `init` gives an **empty** component (stock template, renders nothing).

Develop: edit `MyControl/index.ts` (init, updateView, getOutputs, destroy) and the manifest (properties, version).
Then, **from the project root** (where the `.pcfproj` is):
```bash
npm run build                                   # compiles; output in out/controls/
pac org who                                     # confirm the target environment
pac pcf push --publisher-prefix cr5d5           # builds, imports as a temporary solution, publishes
```
- Running push from the inner folder fails with "project file with extension pcfproj was not found".
- The prefix must match an existing publisher in the environment (`cr5d5` here).
- The component is registered as `<prefix>_<Namespace>.<Constructor>`, e.g. `cr5d5_TestNameSpace.TestConverter`
  (name pattern NOT checked in Studio).
- Use it in Studio: Insert > Get more components > Code. Bump `version` in the manifest on every change you re-push.
- For a proper release, build a solution (`pac solution init` + `pac solution add-reference` + `msbuild`/`dotnet build`)
  and `pac solution import` it. Not done yet. `pcf push` is the dev loop.
- Example to follow for an HTML page inside a component: `scripts/build_ward_list_pcf.py` wraps a page in an iframe
  (`srcdoc`, sandbox `allow-scripts allow-same-origin allow-downloads ...`). NOT VERIFIED as a PCF project. Size limit
  for a 1.5 MB page in a Dataverse web resource is unknown.

## 4. Shortcut: embed a bundle in the app under an already-registered control name (VERIFIED)
`scripts/build_ward_list_pcf.py` (`--html` is required; also `--app --solution --title --desc --out`).
- Studio refuses an app whose code component is not registered in Dataverse: *"This app contains code components that do not
  exist in Microsoft Dataverse... Missing code components: <name>"*. A renamed control (`wlc_...`) hit this.
- The environment already has **`stdh_WorkloadTools.WorkloadPlanner`**. An app that uses that exact name passes the check,
  and Studio ran the bundle embedded in the `.msapp` (`Resources/Controls/WorkloadTools.WorkloadPlanner.bundle.js`).
  So the build keeps that name and swaps only the bundle (and CSS).
- Constraints: the control name cannot change; the zip keeps the control as a dependency; the template is the
  Workload Figures export, kept in `templates/workload_export/`. Two such apps can't share one screen. This relies on Studio not validating the bundle, so Microsoft may break it.
  Prefer section 3 for anything long-lived, since it registers a control with its own name.
- How the template app is wired (from the export): `Controls/*.json` holds the control template with the manifest in
  `DynamicControlDefinitionJson`; `Properties.json` lists it in `LocalDatabaseReferences`; the code lives under `Resources/Controls/`.
  Dropping `Connections/default.cds.json` is needed for `pac canvas pack` to succeed; restoring it crashed pack (`JsonException`).

## 5. Gotchas
- `pac` calls need the PATH export above. Ignore the "command not found, can be installed with" hint.
- Never run `pac solution import` without `pac org who` first.
- Same app `Name` = overwrite. New `Name` = new app.
- `.msapp` zips store paths with backslashes, so `unzip` warns; use Python `zipfile` to inspect.
- Real patient data must not go into apps, fixtures or commits (see `.gitignore`).
- Generated zips go to `out/` (git-ignored); rebuild them with the scripts. Keep the template inputs (`templates/guide_app_src`, `templates/guide_solution.zip`, `templates/workload_export`): the scripts read them.
- PCF projects (`pac pcf init`) live wherever you create them, e.g. `pcf/<Name>`. `node_modules` is regenerable.
- Unverified in this flow: the `pac solution` release route for PCF, any import into the other profile.
