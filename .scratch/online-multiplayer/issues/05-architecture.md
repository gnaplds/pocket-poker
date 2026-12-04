# Choose the server design and delivery checks

Type: grilling
Label: wayfinder:grilling
Status: resolved
Assignee: planning collaborator
Parent: ../map.md
Blocked by: none

## Question

Which server, transport, persistence, guest authentication, and internet hosting arrangement satisfy the agreed flow, and what tests establish privacy, action correctness, recovery, and usable performance?

## Comments

User accepted Q29–Q32 subject to a strict zero-purchase constraint:
- One Node.js server, Socket.IO transport, SQLite on laptop; online page and live connection served together; server owns hidden state and validates actions.
- One active room, up to 10 players, with explicit capacity rejection.
- Real Wi-Fi/mobile-data phone testing plus private-state filtering, authorization, duplicate-action, reconnect, host transfer, restart, save-failure, and 10-player/three-board checks.
- Stable address remains desired, but no domain purchase or paid plan is authorized. Previous custom-domain Cloudflare Tunnel recommendation is not final.
- Candidate replacement: Tailscale Funnel with a provided ts.net hostname on the free Personal plan. Official docs describe public access without visitors joining the private network, HTTPS, bandwidth limits, and beta status. Must validate WebSocket connectivity and restart/address behavior in a later technical trial before treating this as proven hosting.

Latest user decision supersedes the hosting candidates above:
- Same-Wi-Fi only for the first release. Laptop serves the website and game connection on one fixed port; friends use its local-network address.
- No Tailscale, Cloudflare Tunnel, public domain, port forwarding, purchases, or external hosting.
- Mobile-data play is deferred; acceptance now tests separate real devices on the same Wi-Fi, network interruption, and reconnect.
- Address stability and trusted-network transport limitations must be included in final review; changing the address/port changes the browser origin and can prevent saved guest credentials from reclaiming a seat.

Resolution: user approved the same-Wi-Fi architecture and later authorized implementation. The earlier internet-hosting candidates are superseded, not dependencies. Device acceptance remains open and is tracked in the implementation guide.
