# powerapps_toolkit

Reference for building Power Apps and code components locally and pushing them with `pac`. Not an app itself.

- `docs/POWERAPPS_DEV_FLOW.md`: the full local-dev -> `pac` -> environment flow (canvas apps, PCF push, embedded-bundle shortcut).
- `docs/POWERAPPS_MSAPP_GUIDE.md`: low-level notes on `.msapp` / solution zip building.
- `scripts/build_calendar_todo.py`: example generator, a two-screen canvas app -> solution zip in `out/`.
- `scripts/build_ward_list_pcf.py`: wraps any HTML page as an app (needs `--html`).
- `templates/`: starting points the scripts read (guide app source + solution, Workload Figures export).

Setup: `export PATH="$PATH:$HOME/.dotnet/tools"`, then `pac auth create` and `pac org who` (see the dev flow doc).
