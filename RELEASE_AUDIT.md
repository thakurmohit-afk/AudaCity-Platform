# Release audit · v0.1.0-preview.1

The first public build covers the local multi-host control plane. It is a source preview for trusted development machines. Review the [workflow](.github/workflows/checks.yml) and the [Actions results](https://github.com/thakurmohit-afk/AudaCity-Platform/actions) for each revision.

## Scope and decisions

- Exported a new repository with an independent root. No imported commits, tags, workspaces, profiles, runtime state or deployment records follow the export. The existing Windows player guide remains separate. The owner selected Apache-2.0 for original code and documentation. The license text was checked against the [official copy](https://www.apache.org/licenses/LICENSE-2.0.txt).
- Included the Python coordinator, simulation agent, React UI, experimental Android companion, local tests, templates and documentation. Removed an unused offline entry point and hidden shell option from the export because they depended on components outside the release. The retained path guards are in `host.py`.
- Excluded the Windows streaming engine, capture and input adapters, third-party native integrations, portal, updater, packaging and signing tools. None are needed for scheduling. Their integration, dependency and distribution reviews remain separate. No installable binaries are published.
- The UI uses setup screens and command-line flags. [Example settings](docs/workspace.example.md) contain no passwords or fixed service address. Generated output, private state, local configuration, signing material and recordings are ignored.

## Trust boundaries

| Boundary | Reviewed behavior | Residual risk |
| --- | --- | --- |
| HTTP | Random IPv4 loopback port, exact Host and Origin checks when Origin is present, rejection of Forwarded and X-Forwarded-For, 32 KiB JSON limit, no-store, CSP and a finite file list | Local HTTP assumes trusted software and users. The single request loop can stall under load. |
| Workspace | Restricted names, directory and reparse checks, single-link regular state files, marker and process lock. The public build also rejects linked UI directories and hard-linked assets. | SQLite data is local and unencrypted. These checks do not isolate mutually hostile users of the PC. |
| Accounts | Salted PBKDF2-HMAC-SHA256 proofs with 600,000 iterations, in-memory browser credentials lasting up to eight hours, throttled sign-in, owner/player projections and revocation | The launch URL is sensitive. Browser session storage is readable by same-origin scripts. No owner password recovery. |
| Assignment | SQLite transactions, unique host and player leases, generation checks, two-minute pairing codes and 20-second single-use handoff tickets | Agent credentials are process-local. Handoff is tested at protocol level. No browser-to-agent media connection. |
| Recovery | Missed acknowledgements and incomplete runs quarantine simulated writers. The optional journal records generation and closure. | Save revisions contain metadata only. Real file recovery and multi-machine failures remain untested. |
| CI | Read-only repository permissions, checkout credentials disabled, pinned actions, npm lifecycle scripts disabled. Browser test failures omit page content and raw exception messages. | Hosted jobs resolve tools and packages externally. Review pinned actions and dependencies again when updating. |

## Source, assets and dependencies

The preparation review checked both reachable source commits and unignored files for common provider tokens, private key blocks, personal paths, email and private IPv4 patterns. The legacy forwarding-address fixture and upstream attribution were outside the export. The release review checks the selected Git files, history, author metadata, binary inventory, links and package origins. Test passwords are synthetic. No production secrets are needed. Pattern scans cannot prove absence of arbitrary secrets.

The [asset and dependency inventory](THIRD_PARTY_NOTICES.md) records the license boundaries. Commercial game artwork and third-party models in the original campaign lacked complete redistribution evidence. The four README visuals instead use project-generated scenery, real browser captures of the disposable owner and player UI, and an original diagram matching the scheduler. The two source PNGs contain generation provenance. No private browser chrome, session link, real account or machine inventory is shown.

The desktop lock contains 43 package entries excluding the root. Declared licenses are MIT (38), Apache-2.0 (3), ISC (1) and OFL-1.1 (1). Lucide also retains the MIT terms for Feather-derived icons. Build output includes package notices. Python runtime and tests need no external packages. Android dependencies are declared separately and have no equivalent complete transitive audit here.

## Validation record

On 1 January 2027 UTC, [v0.1.0-preview.1](https://github.com/thakurmohit-afk/AudaCity-Platform/releases/tag/v0.1.0-preview.1) was published as a source prerelease at `ecf984f`. The [hosted run](https://github.com/thakurmohit-afk/AudaCity-Platform/actions/runs/53058932083) passed both Windows local-control checks and Android release assembly. The Android build was not distributed. Device pairing, biometrics and gameplay remain unverified.

- The released root contains 48 files. Reviewed all paths and reachable blobs, the author and committer no-reply addresses, the npm registry and integrity fields, and all five PNGs. The only email-shaped match in the export was a seven-byte sequence in compressed image data. No actionable secret, private IPv4 address, personal path or critical issue was identified within scope.
- The final local clone passed installation from the lock, 27 Python tests, TypeScript and bundling, and the Showcase and Setup scenarios in Edge. Chrome also passed in the release checkout.
- Anonymous reads of the README, license and four linked product visuals succeeded. The public visual and license bytes matched the local files. GitHub recognized Apache-2.0. Private vulnerability reporting was enabled and verified.

- Windows x64, CPython 3.13.11, Node 24.12.0 and npm 11.6.2. The wider development checkout passed 33 isolation/coordinator tests and three separate portal checks. Portal and legacy integration tests are outside this repository.
- A clean local clone of the initial candidate passed 27 preview checks, npm installation, TypeScript checking, bundling and browser scenarios. A direct loopback check returned HTTP 200 for the page and JavaScript.
- The release export was rebuilt with `npm ci --ignore-scripts --no-audit --no-fund` and `npm run build` in `apps/host-desktop`. The 27 Python checks passed after trimming the old entry point and strengthening asset checks. `npm audit` reported zero known issues at review time. Reproduce the tests from the [README](README.md).
- Inspect `test_coordinator.py` for the two-agent, three-player loopback scenario, account scope, booking rollback, lease expiry, handoff and recovery. `test_preview_safety.py` checks path confinement, unrecognized state, proxy headers and static files. The browser suite covers showcase, setup, player login, group sessions, guest redemption, mobile access and Director.
- The Android build requires JDK 17, Gradle 8.10.2 and SDK 35. No local Android toolchain or device test was available. Hosted compilation alone cannot validate USB pairing or biometric lifecycle.
- No hardware stream, controller input, GPU load benchmark, real save, production recovery or live multi-PC session was tested. A two-PC pilot requires a separate authenticated transport and reviewed capture, input and save providers.

## Next review

Recheck auth revocation and session expiry across reconnects, agent restarts and owner edits. Exercise Android on a dedicated device. Before tagging future builds, run the documented commands from a clean clone, inspect the release diff and assets, and verify the hosted jobs and the anonymous README.
