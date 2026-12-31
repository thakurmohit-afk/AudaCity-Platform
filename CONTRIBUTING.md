# Contributing

Thanks for helping improve AudaCity. The current project is a local development preview; keep changes within its tested boundaries and label simulated behavior clearly.

## Before opening a change

1. Use a disposable workspace and fabricated accounts.
2. Read the [project overview](README.md) and [control workflows](docs/control.md).
3. Run the isolated Python tests and desktop build/smoke test from the README.
4. Add a regression test for behavior changes. Describe any untested platform or hardware assumptions.
5. Check `git status --short` and review the exact files and images in the change.

Do not include credentials, personal paths, databases, profiles, recordings, game files, copied game artwork or unsigned/installable binaries. Do not make the coordinator reachable outside loopback. Use only project-created or clearly licensed images and fonts, and retain their notices.

For scheduler changes, cover duplicate requests, revocation, disconnect, cancellation and uncertain save acknowledgements. Treat the local agent as a simulation until a separately reviewed real-host adapter exists.

Open one focused pull request at a time. Include a short summary, test evidence, screenshots for visible changes and a list of limitations. Report security issues privately using [SECURITY.md](SECURITY.md), not in a public issue.
