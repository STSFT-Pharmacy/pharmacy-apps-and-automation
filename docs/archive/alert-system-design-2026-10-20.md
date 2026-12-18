# Ward Workload Tracker: Master Context Document

**Version:** 20 Oct 2026
**Purpose of this file:** a single, self-contained briefing on the whole project, written so that another AI agent (or a new human) can pick it up cold. It covers the goal, the design and why it was chosen, every action and expression, the current build status, test cases, and what is still open.

---

## 0. Instructions for an AI agent reading this

**What this project is:** a Power Automate cloud flow that runs every 10 minutes on weekdays, works out each pharmacist's TTO workload across the wards they cover, alerts a coordinator via Microsoft Teams when a pharmacist is over capacity, and keeps state in a SharePoint list so alerts are not repeated.

**How the user likes to be helped (learned over a long working session):**
- Short, direct answers. Lead with the answer.
- Exact instructions: the action type, the exact name to give it, and what to paste in each field. Say which tab (fx / expression) to use.
- Build in small chunks with a test after each chunk. Don't hand over everything at once.
- Use the exact action names in section 5. Expressions refer to actions by name, so a rename breaks them.
- Give the user the numbered step, so they can say "step 7 again".
- They are not a developer. Avoid jargon without explaining it, and check how Excel or Power Automate actually returns a value before assuming.
- Teams alerts must go to a test channel or the user's own chat until they say go live.

**Do not change without asking:** the snapshot keying (by ward group), the TTO-only scope, the capacity formula, the action names, and the plain-text Status column.

---

## 1. Project at a glance

| Item | Value |
|---|---|
| Platform | Power Automate (cloud flow) |
| Schedule | Every 10 min, Mon–Fri, 08:30–17:00 UK time |
| Reset | Separate flow at 06:00, Mon–Fri |
| What is tracked | **TTOs only** per pharmacist, summed across the wards they cover |
| Who is alerted | Coordinator (Teams channel); pharmacists get nudge and handover messages (Teams chat) |
| State store | SharePoint list `Snapshot`, keyed by **ward group** (e.g. `Ward 3,Ward 7`) |
| Data source | Excel workbook (Wards table, Settings table, pharmacistDB table) |
| Live tracking | `History` SharePoint list (designed, **not built yet**) |

Setting: a hospital ward set, with a coordinator who needs to know when a pharmacist covering one or more wards is overloaded.

---

## 2. Core logic

| Term | Definition |
|---|---|
| Ward load % | TTOs ÷ that ward's own TTO limit (calculated in Excel, column `TTO Load %`) |
| Pharmacist load | Sum of ward load % across all wards they cover |
| Capacity | 100 − (penalty × (wards covered − 1)), never below the minimum capacity |
| Over | Load is **strictly greater than** capacity |

Current settings: penalty = 20, min capacity = 50.

| Wards covered | Capacity |
|---|---|
| 1 | 100 |
| 2 | 80 |
| 3 | 60 |
| 4 or more | 50 (floor) |

**Worked example:** a pharmacist covers Ward 3 (5 TTOs, limit 10, so 50%) and Ward 7 (2 TTOs, limit 6, so 33%). Load = 83. They cover 2 wards, so capacity = 80. 83 is above 80, so they are **over**, even though neither ward is over its own limit. This is the case the design exists to catch.

**Why percentages:** each ward has its own limit, so raw TTO counts cannot be added. A ward limit means "what one pharmacist can handle on that ward", so 100% is one pharmacist's full capacity, and the cross-cover penalty reduces it for each extra ward.

---

## 3. Environment and data sources

### 3.1 Excel workbook (Excel Online, saved where Power Automate can read it)

**Wards table** (main workload sheet). Columns as the user listed them:
`WORK LOAD`, `Ward ` (**check for a trailing space**), `Pts`, `Speciallity` (sic), `Pharmacist AM`, `Pharmacist PM`, `Tech AM`, `Tech PM`, `PRE-REG`, `UQ`, `TTO`, `TTO - Bed Numbers`, `PCPs`, `PCP High Risk [Bed Numbers]`, `PCP Low Risk [Bed Numbers]`, `Comment`.

Add one column named **exactly** `TTO Load %`:

```
=IFERROR([@TTO] / XLOOKUP(TRIM([@Ward]), Settings[Ward], Settings[TTO Limit]), 0)
```

Replace `Settings[Ward]` and `Settings[TTO Limit]` with the real header names in the Settings table. `IFERROR` returns 0 for a ward with no matching limit; an error value would break the flow.

**Settings table** (on the `Settings` sheet): **one row per ward**, mapping 1:1 to the Wards table, holding each ward's limits. The flow does **not** read this table; Excel uses it to calculate `TTO Load %`.

**pharmacistDB table** (on the `pharmacistDB` sheet). This is a SharePoint list pulled into Excel. Columns used:
- `Name + Bleep`: a validated dropdown value, e.g. `Ramyar Abdullah 52357`. It is what appears in the Pharmacist AM and PM columns of the Wards table, and it is the unique identity of a person (not email).
- `UserEmailText`: the person's email, used for Teams nudges.

### 3.2 SharePoint lists

**Snapshot** (one row per ward group). Create it as a blank list and add:

| Column | Type | Holds |
|---|---|---|
| Title (built in) | Single line of text | Ward group, e.g. `Ward 3,Ward 7` |
| CurrentUser | Single line of text | Name + Bleep of whoever was covering at the last run |
| CompareKey | Single line of text | Load, capacity and ward group in one string |
| Status | Single line of text | `OK` or `Over`. **Plain text, not Choice.** |
| Load | Number | Last load |
| Capacity | Number | Last capacity |
| LastChangedAt | Date and time (include time) | When the numbers last changed |
| FlaggedSince | Date and time (include time) | When it first went over |
| LastAlertedAt | Date and time (include time) | Last coordinator alert |
| LastNudgedAt | Date and time (include time) | Last nudge to the pharmacist |
| LastCheckedAt | Date and time (include time) | Last run that processed it |

Do not rename Title. The flow creates rows itself, so start with the list empty.

**History** (designed, not built): one row per ward group per run. Title (user), Timestamp, Wards, Status, Load, Capacity. See section 13.

---

## 4. Variables (all initialised at the top level, above the loop)

Power Automate will not create a variable inside a loop.

| Name | Type | Value |
|---|---|---|
| varTimeNum | Integer | `int(convertFromUtc(utcNow(),'GMT Standard Time','HHmm'))` |
| varPenalty | Integer | `20` |
| varMinCapacity | Integer | `50` |
| varNudgeMins | Integer | `60` |
| varEscalateMins | Integer | `120` |
| varShiftCol | String | `if(less(variables('varTimeNum'),1300),'Pharmacist AM','Pharmacist PM')` |
| varActiveGroups | Array | `[]` |

`1300` is a **placeholder** for the handover time. Settings are typed into the flow on purpose (the user chose this over a settings table, "Option B"). To change a value, edit the flow.

---

## 5. Flow design

### 5.1 Overview

```
Recurrence (every 10 min, Mon-Fri)
  -> outside 08:30-17:00? stop quietly
  -> set variables, read Wards and pharmacistDB
  -> build the list of pharmacists on shift (AM or PM column)
  -> FOR EACH pharmacist:
        their wards -> load % per ward -> sum = Load
        capacity from number of wards
        ward group text + email lookup
        find (or create) the Snapshot row for that ward group
        work out flags: over / changed / handed over / nudge / escalate / resolved
        send Teams messages for any flag that is true
        save the new state to the Snapshot row (always)
  -> clean up flagged ward groups that no longer exist (Part C)
```

### 5.2 Part A: before the loop (runs once per run)

1. **Recurrence**: Frequency Week, Interval 1, On these days Mon–Fri, At these hours 8–17, At these minutes 0,10,20,30,40,50, Time zone (UTC+00:00) Dublin, Edinburgh, Lisbon, London (handles daylight saving).
2. **Initialize variable** `varTimeNum` (section 4).
3. **Outside_hours** (Condition): `or(less(variables('varTimeNum'),830), greater(variables('varTimeNum'),1700))`. If true, **Terminate** with status **Succeeded**, so the extra runs at 08:00–08:20 and 17:10–17:50 exit without showing as failures.
4. *Not used.* There is no Get_settings action, because variables are typed in.
5. **Initialize the other variables** from section 4.
6. **Get_wards**: Excel Online (Business) → List rows present in a table (Wards table).
   **Get_pharmacists**: same action on the `pharmacistDB` table. Turn **Pagination on** (threshold 5000) in the action's settings, otherwise it returns only 256 rows.
7. **Select_users**: From `body('Get_wards')?['value']`. Key/value mode: Key `User`, Value (fx) `item()?[variables('varShiftCol')]`.
8. **Filter_users**: Filter array on Select_users output, advanced mode: `not(empty(item()?['User']))`
9. **Users** (Compose): `union(body('Filter_users'), body('Filter_users'))` (removes duplicates).

Result: the distinct pharmacists on shift right now, as `[{"User":"Name 12345"}, ...]`.

### 5.3 Part B: inside **Each_pharmacist**

Apply to each over `outputs('Users')`. **Concurrency OFF.** Build in exactly this order.

1. **Filter_user_wards** (Filter array)
   From: `body('Get_wards')?['value']`
   Condition (advanced): `@equals(item()?[variables('varShiftCol')], items('Each_pharmacist')?['User'])`

2. **Select_load** (Select, key/value mode)
   From: `body('Filter_user_wards')`
   Key `Load`, Value (fx): `float(if(empty(item()?['TTO Load %']), 0, item()?['TTO Load %']))`
   Output example: `[{"Load":0.5},{"Load":0.33}]`

3. **Select_ward_names** (Select, key/value mode)
   From: `body('Filter_user_wards')`
   Key `Ward`, Value (fx): `item()?['Ward']` (use `item()?['Ward ']` if the header has a trailing space)

4. **Load** (Compose):
   ```
   mul(float(xpath(xml(json(concat('{"r":{"v":', string(body('Select_load')), '}}'))), 'sum(/r/v/Load)')), 100)
   ```

5. **Capacity** (Compose):
   ```
   max(sub(100, mul(variables('varPenalty'), sub(length(body('Filter_user_wards')), 1))), variables('varMinCapacity'))
   ```

6. **CompareKey** (Compose):
   ```
   concat(formatNumber(outputs('Load'), '0'), '|', outputs('Capacity'), '|', replace(replace(replace(replace(string(body('Select_ward_names')), '{"Ward":"', ''), '"}', ''), '[', ''), ']', ''))
   ```
   Example result: `83|80|Ward 3,Ward 7`

7. **WardGroup** (Compose):
   ```
   replace(replace(replace(replace(string(body('Select_ward_names')), '{"Ward":"', ''), '"}', ''), '[', ''), ']', '')
   ```
   Example result: `Ward 3,Ward 7`

8. **Append to array variable**: Name `varActiveGroups`, Value (fx) `outputs('WardGroup')`.

9. **Filter_pharmacist** (Filter array)
   From: `body('Get_pharmacists')?['value']`
   Condition (advanced): `@equals(item()?['Name + Bleep'], items('Each_pharmacist')?['User'])`

10. **UserEmail** (Compose): `coalesce(first(body('Filter_pharmacist'))?['UserEmailText'], '')`

11. **Get_snapshot** (SharePoint → Get items, Snapshot list)
    Filter Query (fx): `concat('Title eq ''', replace(outputs('WardGroup'), '''', ''''''), '''')`
    Top Count: `1`
    (The `replace` doubles any apostrophe so names like O'Brien do not break the query.)

12. **No_snapshot** (Condition): Left (fx) `empty(body('Get_snapshot')?['value'])`, is equal to, Right (fx) `true`.
    **True branch only:** SharePoint → Create item, renamed `Create_snapshot`, Snapshot list, **Title** = (fx) `outputs('WardGroup')`. This only creates an empty placeholder row so it has an ID; `Update_snapshot` fills it in later in the same run.

13. **Prev** (Compose, **outside** the condition): `coalesce(first(body('Get_snapshot')?['value']), json('{}'))`

14. **SnapId** (Compose): `coalesce(outputs('Prev')?['ID'], body('Create_snapshot')?['ID'])`

15. **Ten decision Composes**, in this order (later ones read earlier ones):

    | Name | Expression |
    |---|---|
    | IsOver | `greater(outputs('Load'), outputs('Capacity'))` |
    | Changed | `not(equals(outputs('CompareKey'), coalesce(outputs('Prev')?['CompareKey'], '')))` |
    | MinsSinceChange | `div(sub(ticks(utcNow()), ticks(coalesce(outputs('Prev')?['LastChangedAt'], '2000-01-01T00:00:00Z'))), 600000000)` |
    | MinsSinceNudge | same pattern with `LastNudgedAt` |
    | MinsSinceAlert | same pattern with `LastAlertedAt` |
    | HandedOver | `and(outputs('IsOver'), not(empty(outputs('Prev')?['CurrentUser'])), not(equals(outputs('Prev')?['CurrentUser'], items('Each_pharmacist')?['User'])))` |
    | SendAlert | `and(outputs('IsOver'), outputs('Changed'))` |
    | SendNudge | `and(outputs('IsOver'), not(outputs('Changed')), not(outputs('HandedOver')), greaterOrEquals(outputs('MinsSinceChange'), variables('varNudgeMins')), greaterOrEquals(outputs('MinsSinceNudge'), variables('varNudgeMins')))` |
    | Escalate | `and(outputs('IsOver'), not(outputs('Changed')), greaterOrEquals(outputs('MinsSinceAlert'), variables('varEscalateMins')))` |
    | SendResolved | `and(not(outputs('IsOver')), equals(outputs('Prev')?['Status'], 'Over'))` |

    `600000000` is the number of ticks in one minute. The 2000 date is a placeholder for "never", so a blank date counts as a long time ago.

16. **Five Conditions** (each: Left fx = expression below, is equal to, Right fx = `true`; Teams action in the **True** branch; False branch empty):

    | Name | Left box | Sends to |
    |---|---|---|
    | If_SendAlert | `outputs('SendAlert')` | Coordinator |
    | If_SendNudge | `and(outputs('SendNudge'), not(empty(outputs('UserEmail'))))` | The pharmacist |
    | If_Escalate | `outputs('Escalate')` | Coordinator |
    | If_SendResolved | `outputs('SendResolved')` | Coordinator |
    | If_HandedOver | `and(outputs('HandedOver'), not(empty(outputs('UserEmail'))))` | The new pharmacist |

    **Teams settings.** Coordinator messages: Post as Flow bot, Post in Channel, coordinator's team and channel. Pharmacist messages: Post as Flow bot, Post in Chat with Flow bot, Recipient (fx) `outputs('UserEmail')`.

    **Message expressions (fx):**

    If_SendAlert:
    ```
    concat('OVER CAPACITY: ', items('Each_pharmacist')?['User'], ' is at ', formatNumber(outputs('Load'),'0'), '% across ', outputs('WardGroup'), ' (capacity ', outputs('Capacity'), '%).')
    ```
    If_SendNudge:
    ```
    concat('Your workload for ', outputs('WardGroup'), ' is showing over capacity and has not changed for a while. Please check the workload figures are up to date.')
    ```
    If_Escalate:
    ```
    concat('STILL OVER CAPACITY: ', items('Each_pharmacist')?['User'], ' on ', outputs('WardGroup'), ' has been over for 2+ hours (load ', formatNumber(outputs('Load'),'0'), '%, capacity ', outputs('Capacity'), '%).')
    ```
    If_SendResolved:
    ```
    concat('RESOLVED: ', items('Each_pharmacist')?['User'], ' on ', outputs('WardGroup'), ' is back within capacity (', formatNumber(outputs('Load'),'0'), '% of ', outputs('Capacity'), '%).')
    ```
    If_HandedOver:
    ```
    concat('You have picked up ', outputs('WardGroup'), '. It is currently at ', formatNumber(outputs('Load'),'0'), '% (capacity ', outputs('Capacity'), '%).')
    ```
    The pharmacist's name includes their bleep number, so the coordinator can bleep them straight from the alert.

17. **Update_snapshot** (SharePoint → Update item, Snapshot list). **Last action in the loop, outside every condition, so it runs every time.** Without it, every run looks like a change and re-alerts.
    Id (fx): `int(outputs('SnapId'))`. Click **Show all** to see every column.

    | Field | Value (fx) |
    |---|---|
    | Title | `outputs('WardGroup')` |
    | CompareKey | `outputs('CompareKey')` |
    | Status | `if(outputs('IsOver'),'Over','OK')` |
    | Load | `outputs('Load')` |
    | Capacity | `outputs('Capacity')` |
    | CurrentUser | `items('Each_pharmacist')?['User']` |
    | LastChangedAt | `if(outputs('Changed'), utcNow(), outputs('Prev')?['LastChangedAt'])` |
    | FlaggedSince | `if(outputs('IsOver'), coalesce(outputs('Prev')?['FlaggedSince'], utcNow()), null)` |
    | LastAlertedAt | `if(or(outputs('SendAlert'), outputs('Escalate')), utcNow(), outputs('Prev')?['LastAlertedAt'])` |
    | LastNudgedAt | `if(outputs('SendNudge'), utcNow(), outputs('Prev')?['LastNudgedAt'])` |
    | LastCheckedAt | `utcNow()` |

### 5.4 Part C: after the loop (clean up ward groups that no longer exist)

Needed because a ward group flagged Over in the morning may stop existing at handover (split, merge or regroup). Nothing would touch that row again, and it would stay Over until the next morning. **Top level, not inside the loop.**

1. **Get_flagged** (SharePoint → Get items, Snapshot list): Filter Query `Status eq 'Over'`, Top Count `500`.
2. **Orphaned** (Filter array): From `body('Get_flagged')?['value']`, advanced condition: `@not(contains(variables('varActiveGroups'), item()?['Title']))`
3. **Each_orphaned** (Apply to each over `body('Orphaned')`, concurrency off) containing:
   - *(Optional, undecided)* a Teams message to the coordinator: "[Title] was over capacity but is no longer covered as a group. The wards have been regrouped, so check the new groups."
   - **Reset_orphan** (Update item): Id (fx) `int(items('Each_orphaned')?['ID'])`, Status `OK` (plain text), CompareKey `reset` (plain text, because SharePoint can ignore blanks), FlaggedSince (fx) `null`.

### 5.5 The 6am reset flow (separate flow, not built yet)

- Recurrence: Week, Mon–Fri, hour 6, minute 0, UK time zone.
- Get items (Snapshot list), Apply to each.
- **Recommended:** delete every row. The main flow recreates any row it needs, and the list stays tidy.
- **Alternative:** Update item with Status `OK`, CompareKey `reset`, and FlaggedSince, LastAlertedAt, LastNudgedAt, LastChangedAt, CurrentUser cleared.
- Result at 08:30: every ward group is treated as new, so any group already over alerts the coordinator straight away, and no false "resolved" messages go out.
- Do not clear the History list.

---

## 6. Alert rules

| Message | Fires when | Goes to |
|---|---|---|
| **Alert** | Over capacity and the situation changed since last run (or new group) | Coordinator |
| **Nudge** | Over, unchanged for the nudge time, no nudge in the nudge time, and not a handover | The pharmacist |
| **Escalate** | Over, unchanged, and the escalate time has passed since the last coordinator alert | Coordinator |
| **Resolved** | Not over now, but the snapshot said Over last run | Coordinator |
| **Handover** | Over, and a different pharmacist is now covering the same ward group | The new pharmacist |

Defaults: nudge 60 min, escalate 120 min. A nudge and an escalate can fire in the same run if both conditions are met.

---

## 7. Handover and regrouping behaviour

The snapshot is keyed by **ward group**, so state follows the work, not the person. At handover the shift column switches from `Pharmacist AM` to `Pharmacist PM`.

| Scenario | What happens |
|---|---|
| Same wards, different pharmacist | Same snapshot row is found. Timers carry on. Coordinator is not re-alerted. The new pharmacist gets the handover message if over. |
| Same wards, same pharmacist | Nothing changes. |
| Split (P1 had Ward 1+2; afternoon P1 has Ward 1, P2 has Ward 2) | Two new rows. Coordinator is alerted for either that is over. Old group cleaned up by Part C. |
| Merge (the reverse) | One new row, alerted if over. Old groups cleaned up by Part C. |

Notes:
- Timers, including the escalation clock, restart on a new grouping.
- Ward group text depends on row order in the Wards table. If someone re-sorts the table, `Ward 3,Ward 7` could become `Ward 7,Ward 3` and look like a new group. If that is likely, add a sort step.

---

## 8. Power Automate and Excel gotchas found along the way

- A **Select in key/value (JSON) mode can only output objects**, not plain numbers. That is why Select_load outputs `{"Load": x}` and the Load expression sums `/r/v/Load`.
- Power Automate has **no `round()`** function. Use `formatNumber(value, '0')`.
- In a Condition, the right-hand `true` must be entered **as an expression (fx)**, not typed as text, or it compares against the word "true".
- Expressions are entered on the **fx tab**; do not type the leading `@` there.
- Action names matter: expressions refer to them, and spaces become underscores (`Get wards` → `Get_wards`).
- **Status must be plain text** in SharePoint (not Choice).
- SharePoint can ignore blank values in Update item, so use a placeholder such as `reset` for CompareKey when clearing.
- Names with apostrophes break filter queries unless the apostrophe is doubled (done in Get_snapshot).
- Excel column headers must match exactly, including trailing spaces and the `%` in `TTO Load %`.
- `Get_pharmacists` needs **Pagination on**.
- The flow only sees **saved** Excel data. The workbook must be on SharePoint or OneDrive with autosave on.
- Check how `TTO Load %` comes back in a test run: `0.5` (use as is), `50` (remove `mul(..., 100)` in Load), or `"50%"` (strip the `%` with `replace`).
- Blank users are filtered out (step 8), so **a ward with no pharmacist assigned is never checked** (see section 12).

---

## 9. Build status (as of 20 Oct 2026)

**Built and working:**
- Part A (steps 1–9)
- The whole loop (steps 1–17), including snapshot lookup and creation, the ten decision Composes, the five Teams conditions and Update_snapshot
- The user ran the test cases in section 10 and reported they passed

**Not built yet:**
- Part C (orphan clean-up)
- The 6am reset flow
- A failure alert (see section 11)
- History logging (deferred on purpose)

**Dropped:** the PCP checks, the combined workload score, the 80% warning tier, snapshots keyed by person, and the old person-based handover clean-up (see section 14).

---

## 10. Test cases

**Setup:** delete all Snapshot rows, raise a TTO in Excel so one ward group is over capacity, point all Teams actions at a test channel or the user, and put the user's own email in the two pharmacist Recipient fields as plain text. Run with **Test → Manually**.

| # | Test | What to do | Expect |
|---|---|---|---|
| 1 | Alert and snapshot saved | Run once | Alert message. Snapshot row has Status `Over` and every column filled. |
| 2 | No repeat alerts | Run again straight away | No messages |
| 3 | Handover | Set the row's `CurrentUser` to `Test Person 9999`, run | Handover message only |
| 4 | Nudge | Move `LastChangedAt` and `LastNudgedAt` back 2h 5m (leave `LastAlertedAt` at now), run | Nudge only |
| 5 | Escalate | Move `LastAlertedAt` back 2h 5m (leave the other two at now), run | Escalate only |
| 6 | Resolved | Lower the TTO in Excel so the group is within capacity, run | Resolved message, then none on the next run |
| 7 | Part C | Add a row titled `Ward 9,Ward 10` with Status `Over`, run | Row flips to `OK` |

Editing timestamps in the Snapshot row is better than changing `varNudgeMins` / `varEscalateMins`, because the flow stays exactly as it runs in production. `Update_snapshot` rewrites the row after each run, so re-edit before each repeat test. Do not change CompareKey or CurrentUser in the nudge and escalate tests, or you get an alert or handover message instead.

**After testing:** reset the variables to 60 and 120, put `outputs('UserEmail')` back in the pharmacist Recipients, point the coordinator messages at the real channel, and delete leftover test rows.

---

## 11. Pre-launch checklist

**Must do:**
- [ ] Build Part C
- [ ] Build the 6am reset flow
- [ ] Undo all test settings (variables, Recipients, channel, leftover rows)
- [ ] Confirm the real handover time (1300 is a placeholder)
- [ ] Check every person in pharmacistDB has a `UserEmailText` (a blank one means no nudges or handover messages for them, and nothing warns you)
- [ ] Add a failure alert: put everything after Outside_hours in a **Scope**, add a second Scope set to run only if the first **has failed**, and have it Teams-message the flow owner

**Worth knowing:**
- The Excel file must be saved on SharePoint or OneDrive with autosave on.
- The flow runs under the owner's connections. If that account is removed or its password changes, the flow stops. Consider a co-owner or service account.
- About 52 full runs a day, each doing several actions per ward group. Check the licence's daily action limit.
- On day one at 08:30, every ward group already over capacity alerts at once (the 6am reset cleared the state). This is expected.

**Recommended trial:** keep all Teams actions on a test channel for the first day, compare the runs and the Snapshot list against what is happening on the wards, and go live only when the alerts match reality.

---

## 12. Open questions and known gaps

- Exact header names in the Settings table (ward and TTO limit columns), and whether the `Ward` header has a trailing space.
- How `TTO Load %` is returned in the flow output (see section 8).
- The real handover time.
- Should Part C message the coordinator when it clears a regrouped ward group, or stay silent?
- Does any Pharmacist AM / PM cell ever hold two names? That would need splitting before step 9.
- Who is the coordinator, and is the alert a channel post or a direct message?
- Bank holidays: the flow runs on them. Optional fix: a Holidays list checked in the first condition.
- **Uncovered wards are invisible.** A ward with no pharmacist assigned is filtered out and never checked. Worth adding a check after the trial that alerts the coordinator when a ward has no one assigned.
- The old Excel score formula (section 14) uses fixed row-2 cells in Settings. With one Settings row per ward, every ward is compared against the first ward's values. It does not affect this flow but is worth checking.

---

## 13. Future improvements

- **History logging** (live tracking over time). Inside the loop, add a SharePoint Create item on the History list: Title = `items('Each_pharmacist')?['User']`, Timestamp = `utcNow()`, Wards = `outputs('WardGroup')`, Load, Capacity, Status = `if(outputs('IsOver'),'Over','OK')`. Place it after IsOver (or compute the status inline). Chart in Power BI or a SharePoint grouped view. About 1,000 rows a day at 7 wards; add a cleanup flow to archive old rows. Nothing else in the flow needs to change.
- Alert for wards with no pharmacist assigned.
- Bank holiday skip.
- A sort step so ward group text is order-independent.
- Distance-aware cross-cover penalty (only penalise wards in different zones).
- "Suggest who can help": list pharmacists under capacity in the coordinator alert.
- A rising-fast early warning using History.

---

## 14. Decisions log (what was chosen and why)

| Decision | Reason |
|---|---|
| Track per pharmacist, then key state by ward group | A pharmacist on two wards can be within limits on each but overloaded in total. Ward-group keying carries state through handover without re-alerting. |
| TTOs only | Simpler. PCP columns and the OverOn column were removed. |
| Combined workload score dropped | The user's Excel score formula `=(((D25/Settings!$B$2)*50)*(1+((N25*IF(N25>=Settings!$D$2,10,1))+((L25*1.5)*IF(L25>=Settings!$C$2,10,1))+K25)/100))/100` (D patients, B beds, N PCPs, L TTOs, K urgent queries) was explored, but the user went back to TTOs only with a cross-cover penalty. |
| Cross-cover penalty as a fixed % per extra ward, with a floor | Reflects the extra effort of covering more wards, and is easy for managers to understand. |
| Load as % of each ward's own limit | Wards have different limits, so raw TTO counts cannot be added. |
| Over means strictly above capacity | Hitting capacity exactly is still OK. |
| 80% warning tier removed | The user wanted a simple "if above, then alert". |
| Snapshot keyed by ward group, not person | The user wanted the "work" to carry on through handover, with only the notified person changing. |
| Part C by ward group | Handles splits, merges and regrouping so old rows do not stay flagged all day. |
| Settings typed into variables ("Option B") | The Settings table has one row per ward, so penalty and min capacity did not belong there. The user chose to type them into the flow. |
| Concurrency off in all loops | Safe use of Append to array variable; volume is small. |
| Name + Bleep as the person key | The user's pharmacistDB uses it for uniqueness (via a validated dropdown). Email is looked up from the same table. |
| History logging deferred | The user wanted to get the snapshot and alert system working first. |

---

## 15. Glossary

- **TTO**: "to take out" medicines, the discharge medication workload counted per ward.
- **Bleep**: the pager number for a pharmacist, included in the Name + Bleep value so the coordinator can contact them.
- **Ward group**: the set of wards one pharmacist covers, as text such as `Ward 3,Ward 7`. The key of the Snapshot list.
- **Cross-cover**: one pharmacist covering more than one ward at the same time.
- **Capacity**: the load a pharmacist can take, reduced by the cross-cover penalty.
- **Snapshot**: the saved state from the previous run, used to decide whether anything changed.
- **Handover**: the switch from the AM to the PM pharmacist column at the handover time.
- **Orphaned group**: a flagged ward group that is no longer being covered as a group.
