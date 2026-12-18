# PharmBoard

Power Apps code component (React, PCF) that reads Ward List reports (PDF or text) and shows a patient dashboard. An unreviewed items report can be loaded with it to add unreviewed counts to Copy patients. Everything runs in the browser and nothing is uploaded.

## Local development

Needs Node.js.

```bash
cd react_app
npm install
npm run start:watch
```

The test harness opens in your browser and reloads on changes. Dummy reports to load are `tests/fixtures/dg06wardlist*`.

## Build the solution

Needs the .NET SDK.

```bash
cd react_app/solution
dotnet build -c Release
```

The zip is written to `react_app/solution/bin/Release/`. Bump the version first (see [CLAUDE.md](CLAUDE.md)), or Power Apps ignores the import.

## Folders

| Path | Contents |
| --- | --- |
| `react_app/` | The component and its solution |
| `../workload-tracker/scripts/` | Office Script that fills the workload tracker from Copy patients |
| `guide_app_src/` | Guide canvas app source |
| `tests/fixtures/` | Dummy reports |

Never commit real patient data.
