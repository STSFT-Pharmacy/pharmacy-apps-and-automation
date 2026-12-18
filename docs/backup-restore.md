# SS_Requests backup and restore

## Backups

Location: STSFT Pharmacy SharePoint > Documents > Admin > Backups. Taken twice a day (every 12 hours).

| Folder | Contains | Use |
|---|---|---|
| `SS_Requests_Backups` | All rows, with more columns than the list has | The **data** |
| `SS_Requests_Backups_with_schema` | List export including column definitions | The **column structure** |

**Whenever a column is added or changed**, make a new with schema export: open `SS_Requests` > Export > **CSV with schema**, and save it into the second folder with the date in the name.

The backup job is not part of the exported solution. **[?]** Record here what runs it and who owns it.

## Restore

First try the easy route: SharePoint **Recycle bin** (deleted list or items) or an item's **Version history** (bad edit). Rebuild only if those fail.

These steps have not been rehearsed. Try them once on a test list.

1. **Stop changes.** Turn off **Daily Worker 1.0** and tell staff not to use the Shift Swap app.
2. **Keep the evidence.** If the old list still exists, export it and do not delete it yet.
3. **Recreate the list** from the newest with schema export (SharePoint > New > List > From CSV). Name it `SS_Requests`.
4. **Check the column types** against this table. Fix any that imported as text.

| Column | Type |
|---|---|
| RequestID | Single line of text |
| Requester, Recipient, RotaAdmin, Admin | Person |
| Group | Choice: `Pharmacist` |
| RequestType | Choice: Swap, Give Away, Take Away |
| ShiftType | Choice: Weekend, Late, Bank Holiday |
| Status | Choice: With_Recipient, With_Admin, With_RotaAdmin, Approved, Declined_by_Recipient, Rejected_by_Admin, Rejected_by_RotaAdmin, Cancelled_by_User, Expired |
| RecipientResponse | Choice: Pending, Accepted, Declined |
| RotaAdminRequired | Choice: Yes, No |
| EarliestShiftDate | Date |
| RequesterDates, RecipientDates, RestDays, RotaAdminNotes, AdminNotes | Multiple lines of text |
| RequesterEmailText, RecipientEmailText | Single line of text |

5. **Prepare the data.** Open the newest backup file.
   - Format `EarliestShiftDate` as a date (it shows as a number).
   - For the person columns, use the matching `...Email` column (`RequesterEmail`, `RecipientEmail`, `RotaAdminEmail`, `AdminEmail`) as the value to paste.
   - `Created`, `Modified` and their authors cannot be set on a new list. Keep the backup file as the record of them.
   - Backups taken before the `Group` column was added to the backup flow do not have it. Fill those rows with `Pharmacist`.
6. **Paste the rows** using **Edit in grid view**, a column block at a time, about 100 rows per batch.
7. **Check** the row count matches and spot check ten requests.
8. **Reconnect.** A new list has a new ID, even with the same name.
   - Power Apps: in Shift Swap App remove the `SS_Requests` data source, add the new list, check for formula errors, publish.
   - Daily Worker 1.0: re-select the list in every step that reads or updates `SS_Requests`.
9. Turn the flow back on and submit one test request.

## Other lists

`pharmacistDB`, `technicianDB`, `SS_RBAC`, `SS_Feedback`, `phonebookDB` and the CIV lists have no backup recorded here. **[?]** Confirm. The CIV lists hold patient data and `pharmacistDB` is needed by almost everything.
