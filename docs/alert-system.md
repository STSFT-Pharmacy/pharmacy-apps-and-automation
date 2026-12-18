# Alert system and Snapshot list

Surgery only. Flow: **Workload Tracker - Alert System - Surgery**.

## What it does

Every 10 minutes (acting between 09:00 and 17:00 **UTC**, so 10:00 to 18:00 in British Summer Time) it reads `surg_workload`, works out each pharmacist's load and sends messages. It also runs at weekends.

| Term | Meaning |
|---|---|
| Ward load % | Ward TTOs divided by that ward's TTO limit |
| Load | Sum of ward load % across the wards a pharmacist covers |
| Capacity | 100 minus 20 for each extra ward, never below 50 |
| Over | Load is above capacity (equal is fine) |

Example: C30 at 50% plus C31 at 33% is a load of 83. Two wards give a capacity of 80, so the pharmacist is over.

The `Pharmacist AM` column is used before 12:00 UK time and `Pharmacist PM` after.

## Messages

| Message | When | To |
|---|---|---|
| Over capacity | Over, and load, capacity or ward group changed | Coordinator channel |
| Nudge | Over, unchanged for 60 min, no nudge in the last 60 | Pharmacist (Teams and email) |
| Escalate | Over, unchanged, 60 min since the last coordinator alert | Coordinator channel |
| Resolved | Was over, now is not | Coordinator channel |
| Handed over | Over, and a new pharmacist has the same wards | New pharmacist |
| Regrouped | A flagged ward group no longer exists | Coordinator channel |

## The Snapshot list

It is the flow's memory, so it does not repeat alerts. One row per **ward group**, for example `C30,C31`. The flow creates rows itself. **Do not edit it in normal use.**

| Column | Type | Holds |
|---|---|---|
| Title | Single line of text | Ward group |
| CurrentUser | Single line of text | Who covered it at the last run |
| CompareKey | Single line of text | Load, capacity and wards in one string |
| Status | **Single line of text** (not Choice) | `OK` or `Over` |
| Load | Number | Last load |
| Capacity | Number | Last capacity |
| LastChangedAt, FlaggedSince, LastAlertedAt, LastNudgedAt, LastCheckedAt | Date and time | Timers |

**Workload Tracker - Daily Snapshot Clear** deletes every row early each day (hour 4), so the day starts fresh.

**If the list is lost:** create a blank list with the columns above, leave it empty, then re-select it in every SharePoint step of both flows. No backup is needed.

## Changing the settings

Edit the flow and change these variables:

| Variable | Now |
|---|---|
| `varPenalty` | 20 |
| `varMinCapacity` | 50 |
| `varNudgeMins` | 60 |
| `varEscalateMins` | 60 |
| `varShiftCol` | switch at 1200 |

The operating hours are in the first `Condition` step. TTO limits are on the tracker's `Settings` sheet. Do not rename actions, because later steps refer to them by name.

## Troubleshooting

| Problem | Check |
|---|---|
| No alerts at all | Flow is on. Run history. Connections signed in. Time is inside the window |
| Alerts repeat every run | `Update_snapshot` is failing |
| Wrong person or ward limit | SURG and Settings rows are no longer in the same order (see the tracker guide) |
| No nudge for one person | Their `UserEmailText` in `pharmacistDB` is blank |
| Ward never flagged | No pharmacist is assigned to it |

To test safely, point the Teams and email steps at yourself first, raise a TTO count, and run the flow manually.

## Not covered

Other directorates, alerts when a flow fails, wards with no pharmacist, bank holidays.

The original design notes are in `archive/alert-system-design-2026-10-20.md`. Their settings and build status are out of date.
