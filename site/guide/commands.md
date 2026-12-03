# Commands

Catervas is used from the dashboard. The `catervas` command exists to start and stop it, and to look after its data.

| Command | What it does |
| --- | --- |
| `catervas start` | Starts Catervas in the background and opens the dashboard. Add `--no-open` to only print the link. If Catervas is already running but not answering, it says so instead. |
| `catervas open` | Opens the dashboard again. |
| `catervas status` | Says whether Catervas is running and lists your agents. |
| `catervas stop` | Stops Catervas. Agents that are running keep running. If Catervas has not stopped after 10 seconds, it says so and names the process to end. |
| `catervas doctor` | Checks the setup and says what needs fixing. |
| `catervas backup` | Makes a backup of Catervas's data. |
| `catervas backups` | Lists the backups. |
| `catervas restore <name>` | Puts a backup back. Catervas must be stopped first. |

## When running from the repository

| Script | What it does |
| --- | --- |
| `scripts/start.sh` | Installs what Catervas needs, builds it and starts it. Safe to run again after pulling changes. |
| `scripts/stop.sh` | Stops every agent and Catervas, and removes the Docker containers and networks Catervas created. |

## Removing the `catervas` command

```bash
catervas stop
npm uninstall -g catervas
```

This leaves your data in place. [Your data and backups](/guide/data-and-backups) says where it is.
