# Security policy

## Report privately

Use [Report a vulnerability](https://github.com/thakurmohit-afk/AudaCity-Platform/security/advisories/new) for the current preview. Include the affected revision, component, expected result and a minimal example using invented data. If the form is unavailable, ask the maintainer for a private channel without posting the details in an issue.

Omit launch links, codes, headers, personal addresses, real accounts, databases, recordings and game data. There is no guaranteed response time.

## Scope

Use the preview on a trusted development PC. The coordinator listens on IPv4 loopback using plain HTTP. Do not relay it to other computers or expose it through a tunnel or reverse proxy. Use disposable credentials. Local accounts, journals and workspace files rely on the operating system for protection at rest.

The terminal URL grants setup access or control of the showcase. Browser tokens are kept in tab storage. Closing the coordinator invalidates in-memory credentials. Agent and mobile pairing codes expire after two minutes. The optional load probe reports system-wide CPU and RAM usage.

The coordinator and local agents simulate sessions. The preview has no game launch, desktop capture, remote input, real save management or media path. The Android companion is experimental.
