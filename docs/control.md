# Local Control architecture

The coordinator accepts authenticated requests on one ephemeral loopback port. Each persistent service has its own SQLite database with a service document, revision counter, credential proofs, heartbeat and unique host, player and run leases. Transactions use a single writer. The local dashboard polls every 3.5 seconds. The player preview polls every 2.5 seconds. No media passes through this API.

## Authorization and requests

- The launch fragment opens initial setup or the owner sign-in page. The showcase fragment is an administrator credential for a disposable service. Keep it out of screen recordings.
- `POST /api/v1/login` accepts account credentials or a single-use mobile pairing code. Subsequent calls use the returned bearer token. A player cannot select another player, see the host inventory or use operator commands.
- `GET /api/v1/service` returns a role-filtered snapshot, revision and server time. Collections include hosts, players, games, sessions, queue, bookings, saves and events. Owner clients can read them directly under the same API prefix. Named game collections are currently labels.
- `POST /api/v1/commands` accepts an action, payload and the last displayed revision. Stale edits are rejected. Play requests carry a unique request ID. Session operations require the run ID and generation. Each new assignment increments that host's generation.
- `POST /api/v1/pair`, `unpair` and `logout` manage mobile access and sign-out. The owner can invalidate all paired phones. Browser tokens expire after eight hours or when the coordinator exits. Agent credentials stay in memory until replaced, reset or shutdown.

## Placement and recovery

Each enabled game has explicit player grants and eligible PC IDs. The scheduler filters reservations, account expiry, installation, approval, progress location, host status and upload capacity. The most restrictive resolution, frame rate and bandwidth caps win. Capacity is reserved against one shared upload budget. The scheduler chooses the highest compatible quality, then the PC's resolution ceiling, name and ID. Requests are considered in arrival order. A blocked title does not prevent unrelated eligible titles from starting.

The simulation accounts for connected intervals only, with three introductory minutes per session. Link loss pauses the clock and holds the run for up to 120 seconds. Closing admissions leaves existing sessions intact. Drain also prevents reassignment after exit. A missing agent heartbeat, failed close or interrupted process blocks the affected host and progress. A simulated revision does not contain game files.

## Independent agent

1. Start the showcase or a workspace. Choose a free PC with at least one assigned game. Set the PC to **Maintenance** and reopen the host panel.
2. Select **Connect local agent** to see the port, one-time code and eligible game IDs. In another terminal in this checkout use the following command with the displayed port and ID. Repeat the allow option to approve other titles.

   ```powershell
   python -B -E -S agent.py <port> --allow <game-id> --height 1080 --fps 60 --mbps 25
   ```
3. Enter the code at the hidden prompt within two minutes. Set the PC to **Available**. Requests require both catalog approval and local approval. No executable paths, launch commands or raw device input are accepted.
4. Agent heartbeats carry the current generation and status. An attached PC waits for a ready acknowledgement before charging and a closed acknowledgement before releasing the seat. The adapter models these operations without starting any software. Missing heartbeats expire after 12 seconds. The start and close acknowledgement deadlines are 15 seconds.
5. Stop the process with Ctrl+C. Reconnect through a fresh one-time code after the previous heartbeat expires. Resolve any interrupted run in **Saves** before resuming admissions.

## After Dark workflows

- Use **Ctrl + K** to find a page, account, game, PC or action. **Overview → Why?** uses the same placement checks as dispatch. The phone overview exposes swipeable sessions. The activity button shows pending requests and review or offline alerts while connected.
- Under **Players**, create a group and grant games, or issue a guest pass with a time allowance and expiry. The code appears once. On `/play`, choose **Use a guest pass** and set a name and password. The pass is consumed when account creation commits. Its expiry applies to the account. Revoke unused passes in Players. Group grants supplement direct grants.
- In **Schedule → Game night**, select a group, one of its games and a start time. A transaction books a different eligible PC per member or rolls back. It prioritizes pinned progress. Bookings appear on the player page. Reservations constrain new placements and do not preempt active games.
- **Hosts → Resource Studio** previews additional stream capacity before applying limits. **Take back my PC after play** makes the PC personal after confirmed closure. In **Analytics**, inspect the seven-day usage estimate and open past runs for a timeline. Playtime at the seven-day boundary is estimated from total connected duration and session end time.
- **Settings → Edit service** changes the name, welcome, mark, accent and skyline. Setup retains non-password fields in this browser tab. The Overview checklist continues setup after account creation. All artwork is bundled.
- The independent agent CLI writes a local lease journal in `.platform-dev/agent-<host-id>`. An optional `--journal` selects a named profile. It records run, generation, game and writer state before replying to assignments. It does not contain game saves. The optional Windows-only `--report-load` flag reports CPU and physical memory load. The coordinator keeps up to 32 samples per attached host in memory for owner dashboards. Showcase graphs are explicitly illustrative.

## Additional API routes

- An owner can POST `/api/v1/invite` with rev, games, minutes and expires. POST `/api/v1/login` with pass, name and password to redeem. Access groups, guest revocation, Game Night, personal reservation and favorites use the existing revision-checked command endpoint.
- In showcase only, GET `/api/v1/storyboard` and GET `/api/v1/transport` return the isolated reel and current clock without operator access. Only the showcase desktop owner can POST transport changes. No service snapshot is read to populate the reel.
- POST `/api/v1/handoff` with player authentication, run and generation to request a 20-second single-use ticket for an attached playing session. Only that agent can POST the ticket to `/api/v1/admit`. The coordinator checks the service, player login, host, agent token, run, generation, game and connection epoch. This protocol is exercised in tests. There is no media endpoint or automatic browser-to-agent transport.

## Android development companion

The separate Kotlin project in `apps/control-android` uses JDK 17, Gradle 8.10.2 and Android SDK 35. Check source compilation with `gradle --no-daemon :app:compileReleaseKotlin :app:processReleaseMainManifest` in that directory.

The Compose pairing page targets loopback only. For a future authorized USB device test, use a dedicated development phone with an operator-configured port reverse to the same PC loopback port. Open **Settings → Pair Android** on the desktop. Enter that port and the single-use code within two minutes. The companion opens the responsive dashboard in a restricted WebView. Enable biometric lock to require authentication after backgrounding the companion. Disconnect closes the view. The pairing token is kept in memory. Re-pair after process exit. Use **Revoke mobile access** on the desktop to invalidate credentials immediately. No remote endpoint, push connection, production keystore or device installer is configured.

## Verification boundary

The dashboard is a local development tool. A real pilot requires a separately authorized private transport, agent authentication and durable recovery journal, verified process-specific capture and input, real save reconciliation, compatible installations and two independent PCs. Keep untrusted user data and personal service credentials out of this profile.
