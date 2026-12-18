# Live data and dashboard

Flow: **Workload Tracker - Live Data Tracker**. Every 10 minutes (07:50 to 17:10 **UTC**) it adds one row per SURG ward to the live data list on the SharePoint site.

| List column | From tracker column |
|---|---|
| Title, Time | Run time in UTC |
| Directorate | Always `SURG` |
| Ward | Ward |
| PharmacistAM, PharmacistPM | Pharmacist AM, Pharmacist PM |
| TechAM, TechPM | Tech AM, Tech PM |
| Trainee | Trainee |
| Patients | Pts |
| PCP | PCPs |
| TTO, UQ, MB | TTO, UQ, MB |

## Does it match the v2 tracker?

Checked against the v2 workbook: the table the flow reads is `surg_workload`, and every column above exists. In Power Automate, open `Surg_Table` and confirm **File** is the live tracker.

### Optional: record more columns

`RV > 7d`, `PCP High Risk`, `PCP Med Risk` and `TTO Load %` are not saved. To add one:

1. Add a column to the SharePoint list (`RV > 7d` and `TTO Load %` as Number, the PCP ones as text).
2. Edit the flow > `Create_item_1` > fill the new field with an expression, for example `items('Apply_to_each_1')?['TTO Load %']`.
3. Save, run, check the new row.

## Using the dashboard

File: `workload-tracker/dashboard/index.html`.

1. Open the live data list in SharePoint > **Export** > **Export to CSV**.
2. Download `index.html` and open it in Edge or Chrome.
3. Choose the CSV. Pick a measure, group by **Hour of day** (when the pressure is) or **Date** (trend), and set a date range.

Each ward has its own chart on a shared scale. Hover a bar for the value. Times are shown in UK time. The file is read on your computer only. It has been checked with made up data, not a real export.

## Keep an eye on list size

About 500 rows are added each day. SharePoint views struggle past 5,000 items. Index the `Time` column now, export in date filtered views, and archive or delete old rows every few months. Check that the export really contains the dates you expect.
