function main(workbook: ExcelScript.Workbook): string[][] {
  const skip = ["MISSING DUTIES", "DUPLICATE DUTIES", "NUMBER OF STAFF", "MISSING WARDS", "STH STAFF"];
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  // One-line tidy text; error values such as #REF! become blank
  const clean = (v: string | number | boolean): string => {
    const s = String(v).replace(/\s+/g, " ").trim();
    return /^#(REF!|N\/A|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!|SPILL!|CALC!)/.test(s) ? "" : s;
  };

  const rows: (string | number)[][] = [];
  for (const ws of workbook.getWorksheets()) {
    const week = ws.getName();
    if (!week.startsWith("Week ")) continue;

    const used = ws.getUsedRange();
    const lastRow = used.getRowIndex() + used.getRowCount();
    const data = ws.getRange("A1:AA" + lastRow).getValues();
    let section = "On-Call";

    for (let r = 5; r < data.length; r++) {
      const name = clean(data[r][0]);
      const up = name.toUpperCase();

      if (/DIRECTORATE$|^MANUFACTURING$|^WARFARIN CLINICS|^ADVANCED PRACTITIONERS|^CHOICE$/.test(up)) {
        section = name;
        continue;
      }
      if (name === "" || skip.indexOf(up) > -1) continue;

      // Columns N to AA: a pair (AM, PM) per day, date in row 2 above the first
      for (let c = 13; c <= 26; c++) {
        const duty = clean(data[r][c]);
        if (duty === "") continue;
        const first = c - ((c - 13) % 2);
        const date = Number(data[1][first]);
        const day = days[new Date((date - 25569) * 86400000).getUTCDay()];
        rows.push([week, date, day, c === first ? "AM" : "PM", section, name,
          clean(data[r][2]), clean(data[r][3]), clean(data[r][12]), duty]);
      }
    }
  }

  if (rows.length === 0) throw new Error("No rota entries found.");

  const headers = ["Week", "Date", "Day", "Session", "Section", "Name", "Team", "Bleep", "Skills", "Duty"];
  workbook.getWorksheet("Rota Data")?.delete();
  const out = workbook.addWorksheet("Rota Data");
  out.getRange("A1:J1").setValues([headers]);
  for (let i = 0; i < rows.length; i += 1000) {
    const block = rows.slice(i, i + 1000);
    out.getRangeByIndexes(i + 1, 0, block.length, 10).setValues(block);
  }
  out.getRangeByIndexes(1, 1, rows.length, 1).setNumberFormatLocal("dd/mm/yyyy");
  out.addTable(out.getRangeByIndexes(0, 0, rows.length + 1, 10), true).setName("tblRotaData");
  out.getRange("A:J").getFormat().autofitColumns();

  // Power Automate hands these to ImportRota as text
  return rows.map(r => r.map(v => String(v)));
}
