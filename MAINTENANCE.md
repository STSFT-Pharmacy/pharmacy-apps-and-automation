# STSFT Pharmacy Apps and Automation: Maintenance Guide

## 1. Overview

| System | What it does | Part |
|---|---|---|
| Workload Tracker | Ward workload and staffing | 2 |
| PharmBoard | Reads ward lists for the tracker | 3 |
| Alerts | Over capacity warnings in Teams | 4 |
| Live data | Workload history and dashboard | 5 |
| Power Automate flows | Each flow, step by step | 6 |
| Shift Swap App | Shift swap requests and approvals | 7 |
| Phone Book, CIV Supply Manager | Department apps | 8 |
| New starters and leavers | Giving and removing access | 9 |
| Databases and lists | What each list is for | 10 |
| Backups | Backup and restore | 11 |
| Known limits | What is not covered | 12 |

### What is maintained

| Item | Amount |
|---|---|
| Canvas apps | 3 apps, 19 screens |
| Code component | PharmBoard, about 1,400 lines of code |
| Power Automate flows | 5 flows, 91 steps, plus the backup job |
| SharePoint lists | 11 |
| Excel tracker | 6 directorate sheets and supporting hidden sheets |
| Office Scripts | 3 scripts, about 700 lines |
| Dashboard | Live data history |

| Item | Location |
|---|---|
| SharePoint / Teams site | `https://nhs.sharepoint.com/sites/msteams_6fb023` |
| Environment | STSFT Pharmacy (Dataverse for Teams) |
| Code | [github.com/STSFT-Pharmacy/pharmacy-apps-and-automation](https://github.com/STSFT-Pharmacy/pharmacy-apps-and-automation) |
| Solutions | `PharmacyAutomation` 1.2.0.4 (apps and flows), `WardListDashboard` (PharmBoard) |

| Area | Looked after by |
|---|---|
| Flows | Lindes (primary owner), Michael H, Michael S, Nick |
| SS_Requests backup job | Lindes, Michael H, Michael S, Nick |
| Shared mailbox `stsft.pharmacyautomations@nhs.net` | Lindes, Michael H, Michael S |

**Flow connections:** each owner must sign in to the flow connections (SharePoint, Excel, Teams, Outlook) with their own account. Co-ownership alone does not do this.

### Where the apps and flows live

Everything should be kept inside the solution **Pharmacy Apps & Automation**, in the STSFT Pharmacy environment in Microsoft Teams. Create any new app or flow **inside that solution**, not on its own.

| Exception today | Note |
|---|---|
| PharmBoard | In its own solution, `WardListDashboard` |
| SS_Requests backup job | Not in the solution export. Add it to the solution |

SharePoint lists and Excel files are not inside the solution. They are on the Teams site.

### Open it in Microsoft Teams

1. In Teams, open the **Power Apps** app (find it under **...** or **Apps**).
2. Choose the **Build** tab, then the **STSFT Pharmacy** team.
3. Choose **See all**, then open **Solutions** > **Pharmacy Apps & Automation**.
4. Click an app or flow to edit it.

### Open it on the web

| To edit | Go to |
|---|---|
| Apps and the solution | [make.powerapps.com](https://make.powerapps.com) |
| Flows and run history | [make.powerautomate.com](https://make.powerautomate.com) |
| Lists and files | [The SharePoint site](https://nhs.sharepoint.com/sites/msteams_6fb023) |

1. Sign in with your NHS account.
2. **Check the environment** (top right) says **STSFT Pharmacy**. In the wrong one, nothing will appear.
3. Choose **Solutions** > **Pharmacy Apps & Automation**.

Some options are only offered inside Teams. If something is missing on the web, use Teams. You need a Power Apps licence (part 9) and access to the team.

After editing an app, **save and publish**, or users will not see the change.

## 2. Workload Tracker

### How it is built

| Part | Role |
|---|---|
| Excel tracker (`Workload Tracker v2.0.xlsx`) | One sheet per directorate |
| PharmBoard | Reads ward lists and copies patient numbers |
| Office Script `auto_populate` | Puts those numbers into the tracker |
| Office Scripts `ExtractRota`, `ImportRota` | Copy the rota into the tracker (not in use yet) |
| Flows | Alerts, history, rota import |

Hidden sheets: `Settings` (limits per ward), `LocationMap` (rota codes), `surgery_clinicians`, `pharmacistDB`, `technicianDB`.

### Daily use

1. Enter the day's cover.
2. In PharmBoard, load the ward list and press **Copy patients**.
3. In the tracker, paste into cell A1 of `Import` and press the red button.
4. During the day, enter TTO bed numbers, separated by commas.

On SURG, fill `PCP High Risk` and `PCP Med Risk` by hand.

### Rules

- Do not rename tables or column headers.
- Keep SURG rows and `Settings` rows in the same order. Ward limits are matched by row position.
- If you change the sheet password, change it in the scripts too (below).

### Protect the sheets (recommended)

Protect every workload sheet so that only the cells people type into can be changed. This stops formulas and headings being overwritten.

1. Select the cells people fill in (for example cover, TTO bed numbers, comments).
2. **Format Cells** > **Protection** > untick **Locked**.
3. **Review** > **Protect Sheet**, and set a password. Use the same one on every sheet.
4. Leave calculated columns, such as `TTO` and `TTO Load %`, locked.

The scripts unlock a sheet, write, then lock it again, so they need the password:

| Script | Line to update |
|---|---|
| `auto_populate` | `const SHEET_PASSWORD`, near the top |
| `ImportRota` | `const PASSWORD`, inside `function run` |

Update both in Excel (**Automate** > the script > **Edit**) and save. Anyone who can open a script can read the password, so it guards against mistakes, not against people.

### Refresh the staff lists

The `pharmacistDB` and `technicianDB` sheets are linked copies of the SharePoint lists. **They do not update as soon as a list changes.**

After any change to either list:

1. Open the workbook in **desktop Excel**.
2. **Data** > **Refresh All** (or right click the table > **Refresh**).
3. Wait for it to finish, then save.
4. Do the same in **every workbook** that holds a linked copy of these lists.

Until then, new people will not appear in dropdowns, and the rota import and alerts may not find them.

### If a script does not run

Excel usually shows an error message when a script fails. To see the detail:

1. **Automate** tab > **All Scripts**, then open the script and choose **Edit**.
2. Press **Run** in the script panel.
3. Read the **Output** or **Problems** area at the bottom. It gives the message and often the line number.

For scripts run by a flow (the rota scripts), open the flow's **run history** and click the red step.

| Message | What to do |
|---|---|
| There is no table called ... / has no ... column | A table or column was renamed. Put the name back |
| The sheet holding ... could not be unprotected | Make the password in the script match the sheet |
| There is no sheet called "Import" | Restore or rename the sheet |
| The "Import" sheet is empty | Paste the patients, then run again |
| The rota data has nothing for today | Check the rota file and its dates |
| No rota entries found | Sheet names must start `Week ` |

If the message is unclear, check what changed recently, then compare the script with the copy in `workload-tracker/scripts/`.

### Older tracker (version 1.5)

Version 1.5 is the earlier, **Surgery only** tracker. Version 2.0 is the one described in this guide.

| | Version 1.5 | Version 2.0 |
|---|---|---|
| Ward sheets | SURG | COTE, EMRG, MEDS, SURG, PAED, ST |
| Patient script | `auto_populate_v1.ts` | `auto_populate.ts` |
| Rota scripts | Not used | `ExtractRota`, `ImportRota` |

Both patient scripts have the same code. They fill any table whose name ends `_workload`, so each works with its own tracker.

To use it on version 1.5: add `workload-tracker/v1.5/auto_populate_v1.ts` as below, then paste into `Import` and run it. It does not fill the `SURG_PCP_PRIORITY` table.

The version 1.5 workbook is kept outside GitHub because it holds staff details.

### Add or update a script

1. Open the workbook in Excel for the web.
2. **Automate** > **New Script**, paste the code from `workload-tracker/scripts/`, save.
3. Store the script on the SharePoint site, not in a personal OneDrive.
4. For `auto_populate`, choose **...** > **Add in workbook** to create the button.

### Rota flow (not in use yet)

`ExtractRota` reads the `Week ...` sheets of a rota block file. `ImportRota` then fills today's cover in the tracker, replacing what is there.

**Set up (Rota Admins)**

1. Add `ExtractRota` to the template rota file and each rota block file.
2. Add `ImportRota` to the tracker.
3. Edit the flow **Workload Tracker - Rota Extract & Import**:
   - `Export_Rota`: the rota block file, script `ExtractRota`
   - `Import_Rota`: the live tracker, script `ImportRota`, `rows` = result of `Export_Rota`
4. Run it and check the warnings (Main K2, other sheets V2).

**Each new rota block:** change the file in `Export_Rota`.

**Rota layout needed:** dates in row 2, staff from row 6, name A, team C, bleep D, skills M, duties N to AA.

Suggestion: keep one master copy of `ExtractRota` and add that same script to each file.

## 3. PharmBoard

### How it is built

A code component (React) placed inside a Power Apps canvas app. It reads reports **in your browser**. Nothing is uploaded or saved, so closing it clears the data.

### What it needs

| Need | Detail |
|---|---|
| Ward List report | Required. The **Pharmacy - Ward List** report, PDF or text. You can choose several at once |
| Unreviewed items report | Optional. Adds unreviewed counts for each patient |
| Access | A Power Apps licence and access to the app |

Load both reports for the same wards. A patient with nothing in the unreviewed report shows 0, even if their ward was not in it.

### How to use it

1. Press **Choose reports** and pick the files.
2. Read any red **Check:** warnings before using the numbers.
3. **Clear any filters**, then press **Copy patients**.
4. Paste into the tracker's `Import` sheet (part 2).

**Copy patients only copies the patients currently shown.** If a filter is on, the tracker gets low numbers for some wards.

### What it shows

| Area | Shows |
|---|---|
| Filters | Narrow by ward, status, admit date and time, and more |
| No PCP list | Patients with no status, and how long they have waited |
| Charts | Patients per ward, status split, patients per directorate |
| Patient table | Every patient, sortable. Click a value to copy it |
| Guide | Built in user guide |

| Button | Copies |
|---|---|
| Copy patients | Patient rows for the tracker (name, X number, date of birth and more, no NHS number) |
| Copy all ward codes | Ward codes, to paste into Excel |
| Copy order types | SCH, PRN, NR, STA, ONE |

Copied data is patient data. Only paste it into the tracker.

### Copy patients output (schema)

Tab separated text. The first row holds the column names, then one row per patient shown.

| # | Column | Format | Used by tracker |
|---|---|---|---|
| 1 | `ward` | Text, for example `DGC30` | Yes |
| 2 | `bed` | Text | Yes |
| 3 | `surname` | Text | |
| 4 | `forename` | Text | |
| 5 | `x_number` | Text, hospital number | |
| 6 | `dob` | `yyyy-mm-dd` | |
| 7 | `age` | Text, as on the report | |
| 8 | `sex` | One letter | |
| 9 | `consultant` | Consultant code | Yes |
| 10 | `admit_datetime` | `yyyy-mm-dd hh:mm` | Yes |
| 11 | `notes` | Text, several notes split by `\|` | |
| 12 | `status_code` | Latest status, for example `UQ`, `TMR` | Yes |
| 13 | `status_datetime` | `yyyy-mm-dd hh:mm` | Yes |
| 14 | `status_comment` | Text | |
| 15 | `unreviewed_total` | Number | Yes |
| 16 | `unreviewed_sch` | Number | |
| 17 | `unreviewed_prn` | Number | |
| 18 | `unreviewed_nr` | Number | |
| 19 | `unreviewed_sta` | Number | |
| 20 | `unreviewed_one` | Number | |

- Blank means the report had no value. Columns 15 to 20 are blank if no unreviewed report was loaded.
- Status columns are blank for patients with no status (No PCP).
- The tracker finds columns **by name**, so do not rename them. If you change them in `pharmboard/react_app/WardDashboard/lib/clipboard.ts` or `App.tsx`, update `auto_populate` to match.

### If something is wrong

| Problem | Check |
|---|---|
| "is not a Ward List or unreviewed items report" | Wrong report, or a scanned picture instead of a text PDF |
| Unrecognised status code | A new code is in use. It needs adding to the code |
| Item count does not match the total | Part of the unreviewed report was not read. Check by hand |
| Items for patients not on the ward list | The two reports cover different wards or times |
| Wrong medical boarder count | A surgical consultant is missing from the clinician list |

If the report layout changes, the reading rules in `parse.ts` or `unreviewed.ts` must change too.

### Changing PharmBoard

Edit `pharmboard/react_app`, raise the version (see `pharmboard/CLAUDE.md`), build with `dotnet build -c Release` in `react_app/solution`, then import the zip. The surgical clinician list is in both PharmBoard and the tracker, so update both.

## 4. Alerts (Surgery)

### How it is built

The flow **Alert System - Surgery** runs every 10 minutes and acts from 09:00 to 17:00 UTC (10:00 to 18:00 in summer).

- **Load:** each ward's TTOs as a % of its limit, added up per pharmacist.
- **Capacity:** 100, minus 20 for each extra ward, minimum 50.
- **Alert:** when load is above capacity.

| Message | When | To |
|---|---|---|
| Over capacity | Over and something changed | Coordinator |
| Nudge | Unchanged for 60 min | Pharmacist |
| Escalate | 60 min since the last alert | Coordinator |
| Resolved | Back within capacity | Coordinator |
| Handed over | New pharmacist, still over | Pharmacist |
| Regrouped | A flagged ward group no longer exists | Coordinator |

### Teams channel needed

Alerts are posted to a Teams channel by the Flow bot. **The channel must be the Threads type** (chosen as the channel layout), or the flow cannot post into it.

To move the alerts to another channel:

1. In the STSFT Pharmacy team, add a channel and choose the **Threads** layout. Use a standard channel, not a private one.
2. Edit the alert flow and open each channel post step: inside `If_SendAlert`, `If_Escalate`, `If_SendResolved`, and `Message_the_coordinator` inside `Each_orphaned`.
3. Pick the **Team** and the new **Channel** in all four, then save and test.

Nudge and handover messages go to the person's own Flow bot chat, so they need no channel.

The **Snapshot** list is the flow's memory, one row per ward group. **Daily Snapshot Clear** empties it each morning. Do not edit it.

### How to manage

| To change | Edit |
|---|---|
| Penalty, minimum, timings | `var...` steps in the flow |
| AM/PM switch time (12:00) | `varShiftCol` |
| Operating hours | First `Condition` step |
| Ward TTO limits | `Settings` sheet |

| Problem | Check |
|---|---|
| No alerts | Flow is on, run history, connections |
| Alerts repeat | `Update_snapshot` step |
| Wrong limit | Row order on SURG and `Settings` |
| No nudge for one person | Their email in `pharmacistDB` |

**Snapshot list lost:** make a new list with these columns and re-select it in both flows: Title, CurrentUser, CompareKey, Status (all text, not Choice), Load, Capacity (numbers), LastChangedAt, FlaggedSince, LastAlertedAt, LastNudgedAt, LastCheckedAt (date and time).

## 5. Live data (Surgery)

### How it is built

The flow **Live Data Tracker** saves each SURG ward to the live data list every 10 minutes: time, ward, staff, patients, PCPs, TTO, UQ, MB.

### How to manage

- **Dashboard:** export the list to CSV, then open `workload-tracker/dashboard/index.html` and choose the file.
- **Add a column:** add it to the list, then fill it in the flow step `Create_item_1`.
- **List size:** about 500 rows a day. Index the `Time` column and archive old rows every few months.

## 6. Power Automate flows

A flow is a list of steps that runs by itself on a timer, or when someone presses **Run**. Open them at make.powerautomate.com, in the STSFT Pharmacy environment.

### Editing a flow safely

1. Open the flow and check **run history** to see that it works now.
2. Use **Save as** to keep a copy. Leave the copy turned off.
3. **Edit**, then click a step to see its settings. Values starting `@` are formulas: change them in the **fx** box.
4. Do not rename steps. Later steps find them by name.
5. **Save**, then **Test** > **Manually**. This sends real messages, so point Teams and email steps at yourself first.
6. Open the run. Green is good. Click a red step to read the error.

If a step shows a connection error, open **Connections** and sign in again.

### Alert System - Surgery (every 10 minutes, 60 steps)

| Order | Step | What it does | Change it to |
|---|---|---|---|
| 1 | `Condition` | Stops outside 09:00 to 17:00 UTC | Change the hours |
| 2 | `var...` | Penalty, minimum, nudge and escalate times, AM or PM column | Change the rules |
| 3 | `Get_settings`, `Get_wards`, `Get_pharmacists` | Read the tracker | Point at a new tracker file |
| 4 | `Select_users`, `Filter_users`, `Users` | List who is covering now | |
| 5 | `Each_pharmacist` | Repeats steps 6 to 9 for each person | |
| 6 | `Filter_user_wards` to `WardGroup` | Work out load, capacity and ward group | Change the calculation |
| 7 | `Get_snapshot`, `Create_snapshot` | Read or create the memory row | Point at a new Snapshot list |
| 8 | `Chunk_B`, then `Conditions` | Decide which messages are due and send them | Change wording or who receives |
| 9 | `Update_snapshot` | Save the result for next time | Must stay last |
| 10 | `Get_flagged`, `Orphaned`, `Each_orphaned` | Clear ward groups that no longer exist | |

**To change a message:** open its `If_...` step inside `Conditions`, edit the text in the Teams or email action, and keep the coloured value boxes.

### Live Data Tracker (every 10 minutes)

| Step | What it does |
|---|---|
| `Condition` | Stops outside 07:50 to 17:10 UTC |
| `Initialize_variable` | Records the run time |
| `Surg_Table` | Reads `surg_workload` |
| `Apply_to_each_1` > `Create_item_1` | Adds one row per ward to the live data list |

**To add a directorate:** copy the `SURG` block, point the read step at that table, and set `Directorate` to its name.

### Daily Snapshot Clear (daily, 04:00 UTC)

`Get_items` reads the Snapshot list, then `Apply_to_each` > `Delete_item` removes every row. Change the time on the first (Recurrence) step.

### Daily Worker 1.0 (weekdays 08:30)

`Weekend_Skip` stops it at weekends. Three blocks then run.

| Block | Steps | What it does |
|---|---|---|
| `Daily_Reports_Generator` | Six `Get_With...` steps, then `Send_Email` | Lists requests waiting for Admin or Rota Admin: within 7 days, 8 to 21 days, later |
| `UserEmailToTextColumn` | `Get_items`, `Update_item` | Copies each pharmacist's email into `UserEmailText` |
| `Expired_Requests` | `Get_WithRecipient`, `Filter_array`, `Update_item_1` | Expires unanswered requests whose date has passed |

**To change who gets the email:** open `Send_Email` and edit **To**. Separate addresses with `;`.

### Rota Extract & Import (manual, not in use yet)

Two steps, `Export_Rota` and `Import_Rota`. Setup is in part 2.

### Backup job

Saves `SS_Requests` every 12 hours (part 11). It is not in the exported solution, so its steps are not listed here.

## 7. Shift Swap App

### How it is built

A canvas app (screens and formulas built in Power Apps). Data is in SharePoint. The `Daily Worker 1.0` flow does the background jobs.

| List | Holds |
|---|---|
| `SS_Requests` | One row per request |
| `SS_RBAC` | Each person's role |
| `pharmacistDB` | Who can use the app, and who can be picked to swap with |
| `SS_Feedback` | Feedback from users |

| Screen | Use |
|---|---|
| Home | Menu. Blocks anyone whose email is not in `pharmacistDB` |
| New Request | Create a request |
| My Inbox | Requests waiting for your reply |
| My Requests | Requests you sent or received |
| Request Details | Accept, decline or cancel |
| Admin Dashboard | Search and filter all requests |
| Admin Request View | Approve or reject |
| Guide, Feedback | Help and feedback |

### How a request works

1. The requester picks a type (Swap, Give Away, Take Away), a shift type (Late, Weekend, Bank Holiday), a colleague and the dates.
2. The request gets an ID starting `SW` and status `With_Recipient`.
3. The colleague accepts or declines.
4. If accepted **after the deadline**, it goes to the Rota Admin first, otherwise straight to the GROUP 3 Admin.
5. The GROUP 3 Admin approves or rejects.

| Status | Meaning | Next |
|---|---|---|
| `With_Recipient` | Waiting for the colleague | `With_RotaAdmin`, `With_Admin`, `Declined_by_Recipient` or `Expired` |
| `With_RotaAdmin` | Waiting for Rota Admin | `With_Admin` or `Rejected_by_RotaAdmin` |
| `With_Admin` | Waiting for GROUP 3 Admin | `Approved` or `Rejected_by_Admin` |

The requester can cancel at any of these three stages (`Cancelled_by_User`).

**Deadline:** 6 weeks before the start of the 4 week rota block that holds the shift date. Blocks are counted from the Monday of the 4th week of each year. The formula is on the **Submit** button of New Request.

### Roles

| Role in `SS_RBAC` | Can do |
|---|---|
| Member | Use the app and view the Admin Dashboard |
| RotaAdmin | Approve or reject at `With_RotaAdmin` |
| Admin (GROUP 3) | Approve or reject at `With_Admin` |
| SuperUser | Approve or reject at both stages |

### Daily Worker 1.0 (weekdays 08:30)

- Emails a summary of requests waiting for approval.
- Sets unanswered requests to `Expired` once the earliest shift date has passed.
- Copies user emails into `pharmacistDB`.

### How to manage

| Task | Where |
|---|---|
| Add a user | Add them to `pharmacistDB` with their email |
| Change a role | `SS_RBAC` |
| Change who gets the summary | Daily Worker email step |
| Change screens or rules | Power Apps > edit the app, save and publish |
| Change a column | `SS_Requests`, refresh it in the app, then take a new schema backup |

The app sends no message to the colleague or approver when a request reaches them. They check the app, or see the daily summary.

## 8. Other apps

| App | Lists | Notes |
|---|---|---|
| Phone Book | `pharmacistDB`, `technicianDB`, `phonebookDB` | Staff and phone numbers |
| CIV Supply Manager | `CIV_Patients`, `CIV_MedCourses`, `CIV_SupplyLog` | **Holds patient data** |

## 9. New starters and leavers

### New starter

1. **Email Trust IT** to enable a Power Apps licence on their account.
2. Add them to the STSFT Pharmacy team in Teams, so they can reach the apps and lists.
3. Add them to `pharmacistDB` (pharmacists) or `technicianDB` (technicians), including their email and bleep.
4. For Shift Swap, set their role in `SS_RBAC`.
5. Refresh the staff lists in the Excel workbooks (part 2, Refresh the staff lists).
6. Ask them to open the app and check it works.

**Email to IT**

> **Subject:** Power Apps licence for new pharmacy staff member
>
> Hello,
>
> Please enable a Power Apps licence for our new team member, so they can use the pharmacy department apps in Microsoft Teams.
>
> Name:\
> NHS email:\
> Job title:\
> Start date:
>
> Thank you

Shift Swap only checks `pharmacistDB`. Someone listed only in `technicianDB` cannot use it.

### Leaver

Update `pharmacistDB` or `technicianDB`, remove them from `SS_RBAC` and the summary email list, and remove them from the team. If they owned a flow, move ownership and connections first. Then refresh the staff lists in Excel.

## 10. Databases and lists

All lists are SharePoint lists on the Teams site. There is no separate database server.

### Staff

| List | Use | Main columns | Used by |
|---|---|---|---|
| `pharmacistDB` | Master list of pharmacists. **Essential** | Name, user, band, team, status, bleep, speciality, work pattern, line manager, `UserEmailText`, `Name + Bleep` | Shift Swap (access, choosing a colleague), Phone Book, tracker (cover names, rota matching by bleep), alerts (nudge email) |
| `technicianDB` | Master list of technicians | Same kind of details | Phone Book, tracker |
| `phonebookDB` | Department phone numbers | Title, number, site, department, description | Phone Book |

The tracker holds **copies** of `pharmacistDB` and `technicianDB` on hidden sheets. After changing a list, refresh them (part 2, Refresh the staff lists).

### Shift Swap

| List | Use | Main columns | Used by |
|---|---|---|---|
| `SS_Requests` | Every swap request and its history | RequestID, people, dates, types, Status, notes | App, Daily Worker |
| `SS_RBAC` | Role based access control | User, Role | App |
| `SS_Feedback` | User feedback | Category, rating, notes, person | Feedback screen |

### Workload Tracker

| List | Use | Main columns | Used by |
|---|---|---|---|
| Snapshot | Alert memory, so alerts are not repeated | Ward group, current user, status, load, capacity, timers | Alert and Snapshot Clear flows |
| Live data | Workload history | Time, ward, staff, patients, PCPs, TTO, UQ, MB | Live Data Tracker flow, dashboard |

### CIV Supply Manager (patient data)

| List | Use | Main columns |
|---|---|---|
| `CIV_Patients` | Registered patients | Patient name, X number, phone, status, community provider |
| `CIV_MedCourses` | Antibiotic courses per patient | Patient, medicine, indication, consultant, ward, start, planned stop, supply dates, status |
| `CIV_SupplyLog` | Each supply made | Course, date, supplied by, notes |

## 11. Backups

`SS_Requests` is backed up every 12 hours to **Documents > Admin > Backups**.

| Folder | Holds |
|---|---|
| `SS_Requests_Backups` | The data |
| `SS_Requests_Backups_with_schema` | The column setup |

**After changing columns:** export the list as **CSV with schema** and save it in the second folder.

**Not backed up:** `pharmacistDB`, `technicianDB`, `SS_RBAC`.

### Restore SS_Requests

Try the SharePoint recycle bin or version history first. These steps are untested.

1. Turn off Daily Worker and stop use of the app.
2. Create a list named `SS_Requests` from the latest schema file.
3. Check column types:
   - Person: Requester, Recipient, RotaAdmin, Admin
   - Choice: Group, RequestType, ShiftType, Status, RecipientResponse, RotaAdminRequired
   - Date: EarliestShiftDate
4. Paste the latest data in grid view. Use the `...Email` columns to fill the person columns. If `Group` is missing, enter `Pharmacist`.
5. Re-add the list in the app and publish. Re-select it in Daily Worker.
6. Turn the flow on and test one request.

## 12. Known limits

- Alerts and history cover Surgery only.
- No warning if a flow fails.
- Declined requests do not show in the finished list on My Requests.
- Wards with no pharmacist are not checked.
- Other directorates have no TTO limits of their own.
