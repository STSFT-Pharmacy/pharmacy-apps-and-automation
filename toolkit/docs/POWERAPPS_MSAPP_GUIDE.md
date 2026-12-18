# Guide: building .msapp files and solution .zips from source (for future Claudes)

Written from the `testing1` experiments (Oct 2026). Linux, `pac` 2.14.1, no access to the user's tenant.
Items are marked **VERIFIED** (seen working), **UNVERIFIED** (built, never confirmed by the user) or **UNKNOWN**.

## Ground rules
- Never hand-write a `.msapp`. Only `pac canvas pack` produces one. You cannot author one from nothing, so start from an unpacked `.msapp`.
- You cannot test imports in the user's tenant. Say so and ask the user to report the exact error text.
- Dummy data only. The user's real app (`CIV_SupplyManager`) has patient tables. Do not open or reproduce real content, and keep test apps free of it.
- Show real command output. Do not claim success you have not seen.
- The user only has Power Apps inside Microsoft Teams. Check what their UI offers before giving import steps.

## Environment
```bash
export PATH="$PATH:$HOME/.dotnet/tools"    # persisted in ~/.bashrc
pac                                         # banner shows version; `pac --version` is rejected
pac canvas                                  # download list pack unpack create
```
Ignore the shell's "command not found, can be installed with" hint. `pac canvas pack/unpack` are marked Preview and use the "Experimental" layout, which prints a deprecation notice. `--layout SourceCode` is suggested by the tool but UNVERIFIED here; use the same layout for unpack and pack.

## Workflow 1: edit an existing app (VERIFIED to pack and unpack; Studio open of the edited app was UNVERIFIED)
```bash
pac canvas unpack --msapp App.msapp --sources App_src
# edit App_src/Src/Screen_X.fx.yaml
pac canvas pack --sources App_src --msapp App_v2.msapp --overwrite
pac canvas unpack --msapp App_v2.msapp --sources <scratch dir>   # round-trip check
```
- Formulas live in `Src/*.fx.yaml`. `Other/Src/*.pa.yaml` is a second copy for review. Edit the `Src/` ones.
- Adding a screen: create `Src/Screen_Name.fx.yaml`, add the name to `ScreenOrder` in `CanvasManifest.json` and to `ScreensOrder` in `Other/Src/_EditorState.pa.yaml`. The `Src/EditorState/*.editorstate.json` file is optional.
- `PA2001 Checksum mismatch` after hand edits is expected and harmless.
- `PA3003 Property value must start with an '='`: every property, including each multi-line `|-` block, must start with `=` on its first line. Bug we hit in a generator.

### fx.yaml syntax that packed successfully
```yaml
Screen_X As screen:
    LoadingSpinnerColor: =RGBA(98, 100, 167, 1)
    OnVisible: |-
        =Set(a, 1);
        Set(b, 2)

    lblThing As Label:
        Text: ="hello"
        X: =40
        Y: =20
        Width: =300
        Height: =32
        ZIndex: =1

    btnThing As Button:
        OnSelect: =Set(a, a + 1)
        Text: ="Go"

    txtThing As 'Text box':     # text is in .Value, hint in .Placeholder
        Value: =
    dpThing As 'Date picker':   # value is in .Value
        Value: =Today()
```
- Copy property lists from an existing control in the same app. The templates available are whatever is in `pkgs/PcfControlTemplates` (Label, Button, Text box, Date picker here). A control type with no template in the source will not work.
- Label alignment property is `Alignment`, not `Align`.
- Control names must be unique across the app. Give every control a `ZIndex`.
- Avoid galleries when generating from scratch: they need exact variant names and templates. A Python generator emitting buttons and labels in a grid was more reliable.

## Workflow 2: a brand-new app from scratch (VERIFIED: `Calendar.msapp` packed, and the user reported it opened in Studio)
1. Copy an already-unpacked source tree (it supplies manifest, themes, control templates).
2. Strip the old app: delete `Src/Screen_*.fx.yaml`, `Src/EditorState/Screen_*`, `Other/Src/Screen_*`, empty `DataSources/` and `pkgs/TableDefinitions/`, set `Connections/Connections.json` to `{}`, delete `Entropy/AppCheckerResult.sarif`.
3. Set `ScreenOrder` in `CanvasManifest.json`, `PublishInfo.AppName`, and `ScreensOrder` in `_EditorState.pa.yaml`.
4. Add your new `Src/Screen_X.fx.yaml`, then `pac canvas pack`.
5. Round-trip unpack to confirm the screen and control count.

Leftover old-app names remain in `CanvasManifest.json` and `Entropy/*` (not harmful as far as seen). The packed app keeps the old app's creation source and logo.

A generator for the calendar existed at the session scratchpad (`build_cal.py`). It is not saved here. Regenerate if needed: it wrote labels and buttons with Python f-strings and used `DateAdd(varMonth, i - (Weekday(varMonth, StartOfWeek.Sunday) - 1), TimeUnit.Days)` for the 42 day cells.

## Workflow 3: solution zip for import (UNVERIFIED: the user has not confirmed an import)
A canvas-app solution zip needs exactly this, with the three XML files at the zip root:
```
[Content_Types].xml
solution.xml
customizations.xml
CanvasApps/<appname>_DocumentUri.msapp
CanvasApps/<appname>_BackgroundImageUri          (PNG, optional-looking but kept)
CanvasApps/<appname>_AdditionalUris0_identity.json   (in the original export)
```
- **Error "must contain solution.xml, customizations.xml and [Content_Types].xml at its root"** means the files are inside a subfolder in the zip. Zip the contents, not the folder. Check with `unzip -l`.
- Build with Python `zipfile` using explicit arcnames. Keep the XML as UTF-8 (the original `[Content_Types].xml` has a BOM).
- `solution.xml`: `RootComponent type="300" schemaName="<appname>"`, plus `UniqueName` for the solution.
- `customizations.xml` `<CanvasApp>`: `<Name>`, `<DisplayName>`, `<DocumentUri>`, `<BackgroundImageUri>`, `<AdditionalUris>`, `<ConnectionReferences>`, `<Tags>` (form factor etc.).
- To avoid **overwriting the user's existing app**, give the new app a new `<Name>` (for example `cr5d5_calendar_7c2e1`) and a new solution `UniqueName`. Reusing the original names replaces the original on import. Always leave the user's original export zip untouched.
- For a fresh app we removed the SharePoint `ConnectionReferences` (`{}`) and the `_identity.json` (it lists the old app's controls). Whether the importer accepts that is UNKNOWN.
- Validate that the XML parses before zipping. Check there are no leftover old names.

## Importing (UNKNOWN for the Teams embedded app)
- Standard route: make.powerapps.com > Solutions > Import solution > Browse > select the Teams environment in the environment picker.
- Teams route: Power Apps app > Build > team > Installed apps > Import. Wording and availability unconfirmed.
- Opening a loose `.msapp`: File > Open > Browse in Studio. The user's Teams UI may not offer "This computer".

## Dead ends and cautions
- The paste-YAML-into-Studio route (a `.pa.yaml` with `- name: Control: Label`) was written but never confirmed to paste cleanly; the `Gallery` `Variant: Blank` part was the doubtful bit.
- `pac canvas download/list` need `pac auth create`; not tried.
- Do not treat a successful `pac pack` as proof the app opens or imports. It only proves the sources parse.
