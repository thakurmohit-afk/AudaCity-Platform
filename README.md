![AudaCity — Your hardware. Your games. Your cloud.](docs/hero.png)

<p align="center">
  <a href="#run-the-preview"><strong>Run the preview</strong></a> &nbsp; · &nbsp;
  <a href="#player">Player</a> &nbsp; · &nbsp;
  <a href="#host">Host</a> &nbsp; · &nbsp;
  <a href="#how-placement-works">Architecture</a> &nbsp; · &nbsp;
  <a href="docs/control.md">API and agents</a>
</p>

**AudaCity** is a self-hosted cloud gaming project for people with more than one gaming PC. A player picks a game from one library. AudaCity works out which PC can run it, where the player's progress lives and how much upload capacity the session can use.

**[Public preview · v0.1.0-preview.1](https://github.com/thakurmohit-afk/AudaCity-Platform/releases/tag/v0.1.0-preview.1)**

The dashboard, accounts, scheduler and queue run locally. Hosts and sessions are simulated. The separate Windows streaming engine is outside this release. The preview doesn't launch games, stream video, send input or touch real saves.

## Run the preview

Use a local folder on 64-bit Windows with Git, Python 3.13, Node.js 24 with npm and Chrome or Edge. Python uses only its standard library.

```powershell
git clone https://github.com/thakurmohit-afk/AudaCity-Platform.git
cd AudaCity-Platform
npm.cmd --prefix apps/host-desktop ci --ignore-scripts --no-audit --no-fund
npm.cmd --prefix apps/host-desktop run build
python -B -E -S control.py --showcase
```

Open the private link printed in the terminal. The part after `#` grants access. Keep it out of screenshots and logs. The server uses a random loopback port and plain HTTP. Use a trusted PC with disposable credentials and keep the service off the network. Press **Ctrl+C** to stop it.

**Try this first.** In *Midnight Arcade*, two PCs are busy and one is free. Kai is still waiting for *Emberfall*. Click **Why?** in the queue to see the reason for each machine. Open **Studio PC → Open session → End session** and confirm. Watch where Kai lands.

## Player

Each player sees games granted directly or through a group. Select a cover to change the featured scene, mark a favorite or pick up a title from **Continue playing**.

![Player view with Beyond Atlas selected and three fictional games in the library](docs/player.png)

## Host

Manage PCs, people, access and session limits from one place. The showcase uses invented titles and sample hardware profiles. The numbers below describe simulated reservations.

![Two active sessions and one waiting player in the three-PC Midnight Arcade showcase](docs/overview.png)

| Owner task | How AudaCity handles it |
| --- | --- |
| Share a library | Grant individual games, manage groups or issue a single-use guest pass with a time allowance. |
| Plan a game night | Book a separate eligible PC for every group member. If one booking fails, the entire reservation rolls back. |
| Manage capacity | Set service, PC, player and game limits. **Resource Studio** estimates how many more sessions fit. |
| Reclaim a PC | Drain a busy machine so the current player can finish before it stops taking requests. |
| Recover a session | A simulated link loss pauses the clock and holds the assignment for up to 120 seconds. An uncertain close puts progress under review. |

## How placement works

![Kai waits for Emberfall because Studio PC and Orbit are busy and Nova lacks the game](docs/architecture.svg)

The [coordinator](services/coordinator.py) checks permissions, availability, agent approval, bookings, progress location and upload capacity. It ranks eligible PCs by resolution, frame rate, host resolution ceiling, then name and ID. **A blocked request keeps its place while a later request can use another eligible PC.**

In the showcase, Studio PC reserves 40 Mbps and Orbit reserves 25 Mbps. That leaves 35 Mbps of the 100 Mbps budget. Nova has enough bandwidth for a 25 Mbps session, but its library lacks *Emberfall*. The same placement function powers the explanation and the assignment.

The [Python API](control.py) serves the React and TypeScript interfaces on one loopback origin. SQLite transactions enforce one active lease per host and per player. The optional [agent](agent.py) acknowledges assignments, records their generation and checks its local game list. See [placement, pairing and API workflows](docs/control.md) for the protocol and the experimental Kotlin companion.

## Set up your own library

Stop the showcase and run `python -B -E -S control.py --workspace local` from the repository root.

1. Choose **Create a service**, enter a name, set a disposable owner password and choose an upload budget. [Example settings](docs/workspace.example.md) give you a starting point.
2. Select **Add your first host** and create a simulated PC. Add another to try placement across hosts.
3. In **Players**, add an account. In **Library → Add game**, select eligible PCs and grant the player access.
4. Open `/play` on the same origin in a second browser window. Sign in as the player, pick a title and choose **Simulate play**. Follow the session in the owner dashboard.

A named workspace persists under `.platform-dev/control-local/`. Start the same command to reopen it. One coordinator can own a workspace at a time. Owner password recovery is unavailable. Use **Saves** to review interrupted sessions and **Hosts** to reopen a PC after review.

<details>
<summary><strong>Troubleshooting and verification</strong></summary>

- **Missing UI** — Run both npm commands from the repository root before starting Python.
- **Access refused** — Open the newest terminal link directly, including its fragment. A proxy, a different hostname or an expired login can cause rejection.
- **Workspace won't open** — Use an ordinary local folder without junctions or symlinks. Close any coordinator using that workspace. Try a fresh name while keeping existing data intact.
- **No eligible host** — Check grants, host mode, game assignment, reserved bandwidth, bookings and progress location under **Why?**.

After the UI build, run the following in PowerShell. The browser suite uses Chrome by default. Set `$env:BROWSER_CHANNEL='msedge'` for Edge.

```powershell
python -B -E -S -W error -m unittest -v test_preview_safety test_coordinator
npm.cmd --prefix apps/host-desktop test
```

</details>

## What's next

The next milestone is an authenticated two-PC pilot with a third player waiting. It needs a reviewed connection to the Windows media pipeline, capture and input confined to the selected game, and verified recovery of real saves. The Android companion still needs physical device testing.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Release audit](RELEASE_AUDIT.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

AudaCity's original code and documentation are licensed under [Apache-2.0](LICENSE).
