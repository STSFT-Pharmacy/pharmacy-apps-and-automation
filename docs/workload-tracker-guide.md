# Workload Tracker v2 guide

The system is one Excel tracker, PharmBoard, three Office Scripts and four flows.

## 1. Daily use

1. **Fill the rota cover** by hand. Once the rota flow is set up (section 4), running it fills today's pharmacists, trainees, coordinator, MedRec, dispensaries, lunch cover and late team.
2. After running the rota flow, **check the warnings box** on Main (cell K2) and on each directorate sheet (cell V2). Fix anything listed by hand or in the rota.
3. **Load patient numbers.** Open PharmBoard, load the ward list (and the unreviewed items report if needed), press **Copy patients**.
4. In the tracker go to the `Import` sheet, paste into the red cell (A1) and press the red button. The sheet clears itself when done.
5. **During the day** enter TTO bed numbers in `TTO - Bed Numbers`, separated by commas. The `TTO` count is worked out for you. An entry containing `?` is not counted.

Notes:
- PCPs approaching 24h is not filled on SURG, because SURG has `PCP High Risk` and `PCP Med Risk` columns instead. Fill those by hand.
- A ward missing from the pasted report keeps its old numbers.

## 2. Sheets

| Sheet | Holds |
|---|---|
| Main | Dispensaries, lunch cover, late team |
| COTE, EMRG, MEDS, SURG, PAED, ST | Ward workload and day team |
| Import | Paste area for PharmBoard |
| pharmacistDB, technicianDB (hidden) | Copies of the SharePoint lists |
| surgery_clinicians (hidden) | Clinician mnemonics, used to count medical boarders |
| Settings (hidden) | Beds, TTO limit and PCP limit per ward |
| LocationMap (hidden) | Which rota code means which ward or location |

### How ward limits are worked out (current design)

- `TTO Load %` = ward `TTO` divided by a `TTOlimit` on the `Settings` sheet.
- The limit is picked **by row position**, not ward name: the first SURG row uses the first Settings row, and so on. The two sheets currently list the surgical wards in the same order (C30 to D48). Sorting or adding rows on one sheet only would give wards the wrong limit.
- The other directorate sheets point at the same Settings rows. Only SURG has limits of its own, and only SURG is used for alerts.
- The `WORK LOAD` column is hidden and not used. Its `#REF!` value can be ignored.

### Keep as they are

- Table names (`surg_workload` and so on) and column headers. Scripts and flows look them up by name.
- Workload sheets are protected. The password is near the top of `ImportRota.ts` and `auto_populate.ts`.

## 3. Adding or updating the scripts

The scripts are in `workload-tracker/scripts/`.

| Script | Add it to |
|---|---|
| `ExtractRota.ts` | Rota workbook |
| `ImportRota.ts` | Tracker |
| `auto_populate.ts` | Tracker, with a button |

1. Open the workbook in Excel for the web.
2. **Automate** tab > **New Script**.
3. Delete the sample code and paste in the whole file.
4. Rename the script to match the file name, then **Save script**.
5. Save it somewhere the team can reach. A script in one person's OneDrive stops working when that account is removed. Use the script's **...** menu to move or share it to the SharePoint site.
6. For `auto_populate` only: **...** > **Add in workbook**. This creates the button on the `Import` sheet.

To change a script later, edit it in Excel, then copy the new code back into this repo.

## 4. Rota flow (not in use yet)

**Workload Tracker - Rota Extract & Import** is built but not live. Until Rota Admins set it up, fill the cover in the tracker by hand.

### How it works

It runs when someone presses **Run**. There are two steps.

| Step | Runs on | What happens |
|---|---|---|
| `Export_Rota` | A rota block file | `ExtractRota` reads every `Week ...` sheet, writes a `Rota Data` sheet and passes the rows to the next step |
| `Import_Rota` | The tracker | `ImportRota` takes **today's** rows and fills the tracker |

`Import_Rota` overwrites the cover cells, so a second run replaces any hand edits. It stops without changing anything if the rota has no entries for today.

### What the rota file must look like

| Item | Where |
|---|---|
| Sheet names | Start with `Week ` |
| Dates | Row 2, above the first (AM) column of each day |
| Staff rows | From row 6 |
| Name, Team, Bleep, Skills | Columns A, C, D, M |
| Duties | Columns N to AA, an AM and PM pair for each of 7 days |
| Section headings | In column A, for example `SURGERY DIRECTORATE` |

If the rota layout changes, `ExtractRota.ts` must change with it.

### Setup (Rota Admins)

1. Add `ExtractRota` to the **template rota file** and to **each existing rota block file** (section 3: paste, save, then **...** > **Add in workbook**).
2. Keep the rota files on the SharePoint site, not in a personal OneDrive. The flow must be able to open them.
3. Add `ImportRota` to the live tracker.
4. Run `ExtractRota` by hand on one block file and check the `Rota Data` sheet against the rota.

Suggestion (optional): Office Scripts are saved separately from the workbook. Keeping one master copy of `ExtractRota` on the SharePoint site, and adding that same script to each file, stops copies drifting apart.

### Editing the flow

1. Power Automate > **Workload Tracker - Rota Extract & Import** > **Edit**.
2. `Export_Rota`: set **Location**, **Document Library** and **File** to the current rota block file, and **Script** to `ExtractRota`.
3. `Import_Rota`: set **File** to the live tracker and **Script** to `ImportRota`. The `rows` box must hold the **result** of `Export_Rota`.
4. **Save**, then **Test** > **Manually**.
5. Check the warnings boxes (Main K2, directorate sheets V2) and a few names against the rota.

If the script list does not show your script, use the action **Run script from SharePoint library** and pick the script file from the site. The exported flow still points at test or personal OneDrive locations, so every file and script must be picked again.

### Each new rota block

Change **File** in `Export_Rota` to the new block file, save and run. The flow does **not** pick up new files by itself.

## 5. If the tracker file is replaced

Re-select the file and table in every Excel step:

| Flow | Steps |
|---|---|
| Alert System | `Get_settings` (settings), `Get_wards` (surg_workload), `Get_pharmacists` (pharmacistDB) |
| Live Data Tracker | `Surg_Table` (surg_workload) |
| Rota Extract & Import | `Import_Rota` |

## 6. Rota codes and new wards

`ImportRota` builds `LocationMap` from the list in `seedMap()`. Small changes can be made on the `LocationMap` sheet. **Put permanent changes in the script too**: when `MAP_VERSION` changes, the sheet is rebuilt and manual edits are lost.

People are matched by **bleep number** in `pharmacistDB`. If someone is missing from the tracker, check their bleep there and refresh the Excel copy of the list (Data > Refresh All, in desktop Excel).
