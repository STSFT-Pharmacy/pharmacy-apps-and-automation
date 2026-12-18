# Pharmacy Automation and Apps: Handover

STSFT Pharmacy. Handed over by Ramyar Abdullah. December 2026.

## 1. What is covered

| Item | What it does | Detail |
|---|---|---|
| Workload Tracker v2 | Excel tracker, PharmBoard, Office Scripts, flows | [Guide](docs/workload-tracker-guide.md) |
| Alert system (Surgery) | Warns when a pharmacist is over capacity | [Alert system](docs/alert-system.md) |
| Live data (Surgery) | Workload history and dashboard | [Live data](docs/live-data.md) |
| Shift Swap App | Shift swap requests and approvals | Below |
| Phone Book | Staff and phone number directory | Below |
| CIV Supply Manager | Community IV antibiotic supply. **Holds patient data** | Below |
| SS_Requests backups | Twice daily backup of swap requests | [Backup and restore](docs/backup-restore.md) |

## 2. Who has access

| Area | People |
|---|---|
| All flows (co-owners) | Lindes (primary owner), Michael H, Michael S, Nick |
| Shared mailbox `stsft.pharmacyautomations@nhs.net` | Lindes, Michael H, Michael S |
| SharePoint site | Flow co-owners have the Owner role |

## 3. Where things live

- SharePoint / Teams site: `https://nhs.sharepoint.com/sites/msteams_6fb023`
- Backups: that site > Documents > Admin > Backups
- Environment: STSFT Pharmacy (Dataverse for Teams)
- Code and documents: **[new repository link]**
- Power Platform solutions: `PharmacyAutomation` (3 canvas apps, 5 flows, version 1.2.0.4) and `WardListDashboard` (PharmBoard)

| Repository folder | Contents |
|---|---|
| `docs/` | Guides |
| `workload-tracker/scripts/` | Office Scripts |
| `workload-tracker/dashboard/` | Live data dashboard |
| `pharmboard/` | PharmBoard code component ([readme](pharmboard/README.md)) |
| `solution/` | Exported apps and flows, for reference |
| `toolkit/` | Developer notes for building Power Apps locally |

## 4. SharePoint lists

| List | Purpose | Used by |
|---|---|---|
| `pharmacistDB` | Pharmacist details. **Essential** | Shift Swap, Phone Book, tracker, alerts |
| `technicianDB` | Technician details | Phone Book, tracker |
| `phonebookDB` | Phone numbers | Phone Book |
| `SS_RBAC` | Gives people their role in Shift Swap (Member, Admin, RotaAdmin, SuperUser) | Shift Swap |
| `SS_Requests` | All swap requests | Shift Swap, Daily Worker |
| `SS_Feedback` | App feedback | Shift Swap |
| `CIV_Patients`, `CIV_MedCourses`, `CIV_SupplyLog` | CIV patients, courses, supplies | CIV Supply Manager |
| Workload Tracker Snapshot | Alert memory | Alert and clear flows |
| Workload Tracker Live Data | History | Live data flow |

Keep `pharmacistDB` current: starters, leavers, emails and bleeps.

## 5. Flows

| Flow | When | What |
|---|---|---|
| Workload Tracker - Alert System - Surgery | Every 10 min | Over capacity alerts |
| Workload Tracker - Live Data Tracker | Every 10 min | Saves SURG history |
| Workload Tracker - Daily Snapshot Clear | Daily | Resets alert memory |
| Workload Tracker - Rota Extract & Import | Manual | Fills the tracker from the rota. **Not in use yet** ([how it works and setup](docs/workload-tracker-guide.md#4-rota-flow-not-in-use-yet)) |
| Daily Worker 1.0 | Daily 08:30, weekdays | Swap summary email, expires old requests, copies user emails into `pharmacistDB` |

## 6. Canvas apps

| App | Roles and notes |
|---|---|
| Shift Swap | Access needs the user's email in `pharmacistDB`. Roles come from `SS_RBAC` |
| Phone Book | Pharmacists, technicians and phone numbers |
| CIV Supply Manager | Register patient, add course, log supply, view history |

## 7. Regular jobs

| How often | Job |
|---|---|
| Daily | Fill rota cover, load patient numbers |
| Each new rota block | Once the rota flow is in use: add `ExtractRota` to the file and point the flow at it |
| Starter or leaver | Update `pharmacistDB` / `technicianDB`, `SS_RBAC`, the Daily Worker recipients |
| Column change on `SS_Requests` | New with schema backup |
| Every few months | Archive old live data rows |

## 8. Already done

- Flow co-owners added and primary ownership transferred to Lindes
- SharePoint Owner role and shared mailbox access in place
- Ramyar removed from the live Daily Worker email list, others added
- `SS_RBAC` updated
- `Group` column added to the backup flow

## 9. For the new owners to sort and manage

**Rota flow (Rota Admins):** add `ExtractRota` to the template rota file and each rota block file, then point the flow at the current block ([steps](docs/workload-tracker-guide.md#4-rota-flow-not-in-use-yet)).

**Flow connections:** adding co-owners does not move the connections. The new owners need to sign in to each flow's connections (SharePoint, Excel, Teams, Outlook) under their own accounts, then run each flow once to check. Otherwise the flows stop when the old account is removed.

## 10. Still to do

- [ ] Move the Office Scripts out of personal OneDrive to the SharePoint site
- [ ] Push the new repository and add its link above
- [ ] Confirm who owns the backup job
- [ ] Check the new owners can edit the canvas apps and PharmBoard, not only the flows
- [ ] Export solution version 1.2.0.4 and replace the copy in `solution/` (currently 1.2.0.3, a backup only)

## 11. Known gaps (for whoever takes it on)

- Alerts and history cover **Surgery only**.
- No alert if a flow fails.
- Wards with no pharmacist assigned are never flagged.
- Flow operating hours are in UTC, so they shift by an hour in summer.
- Other directorates have no TTO limits of their own. Ward limits are matched by row position ([how it works](docs/workload-tracker-guide.md#how-ward-limits-are-worked-out-current-design)).
