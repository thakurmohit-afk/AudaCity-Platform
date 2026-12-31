# Example workspace

Run `python -B -E -S control.py --workspace arcade` and enter these values in the setup screens. This is a manual configuration example. The application stores your choices in SQLite and has no configuration file to import.

| Screen | Example |
| --- | --- |
| Create a service | Name **Evening Arcade**, owner **Operator**, upload budget **60 Mbps** |
| Hosts | Add **Studio** and **Orbit**. Set each to 1080p, 60 FPS and 25 Mbps. Use **Simulated GPU** for the GPU name. |
| Players | Add **June** and **Kai** with 60 minutes each. Choose a different disposable password for each account and the owner. |
| Library | Add **Coastline** to both hosts and **Emberfall** to Studio only. Grant both players access to both games. |

Use **New session** to start June on Emberfall. Open `/play` on the same origin and sign in as Kai. Request Emberfall and inspect **Why?** on the dashboard. Leave the queue and choose Coastline instead. Orbit can take that request while Studio stays busy.

The example exercises catalog entries and session records. No installed games or network changes are needed.
