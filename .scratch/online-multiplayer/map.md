# Plan private online poker

Label: wayfinder:map
Status: planning resolved; implementation and device acceptance tracked in spec.md

## Destination

A build-ready design for private, real-time Pocket Poker on the same Wi-Fi: guest entry, rooms, game flow, privacy, reconnect/recovery, laptop hosting, and acceptance checks. Plan approved; subsequent user instruction authorized local implementation, without push or deployment.

## Notes

- Use wayfinder, grilling, domain-modeling, and plain-English explanations.
- Local Markdown tracker follows setup-matt-pocock-skills/issue-tracker-local.md. Tickets hold decisions; this map indexes resolutions.
- Starting constraints explicitly approved on 2026-12-03: invite-only play-chip games for 2–10 friends; nickname plus remembered guest identity; laptop hosting for planned internet game nights; online mode added alongside existing modes.
- Latest scope supersedes internet hosting: same-Wi-Fi multiplayer first, using the laptop alone. Node.js, Socket.IO, SQLite, and one-room capacity are accepted. No tunnel, Tailscale account, or external hosting required.
- Budget constraint: zero purchases, paid subscriptions, or paid domains. User prioritizes working real-time multiplayer.
- Code review: poker.js is reusable; session.js is built for one shared phone. Its view has no requesting-player identity, and raw state/saves contain hidden cards and the deck. Never broadcast them to clients.

## Decisions so far

- [Choose room entry and the first game scope](issues/01-room-lifecycle.md): Approved planning destination, host-approved guests, Ready lobby, fixed group, and current poker rules.
- [Choose turn deadlines and disconnected-player behavior](issues/02-disconnects.md): Timed turns and votes, reserved offline seats, explicit connection takeover, and limited host powers.
- [Choose room lifetime and server recovery](issues/03-server-recovery.md): Durable actions, explicit recovery resume, 24-hour empty-room expiry, and automatic host succession.
- [Choose the online table and shared controls](issues/04-online-flow.md): Own-device turns, host-led shared pauses, automatic results, synchronized dealing, and lobby rematches.

## Architecture and implementation

- [Server design and delivery checks](issues/05-architecture.md): resolved for one-room, same-Wi-Fi laptop hosting.
- See [implementation checkpoint](spec.md#implementation-checkpoint--2026-12-03); phone connectivity and performance acceptance remain open at the user’s request.

## Out of scope

- Application implementation, pushes, and deployment during planning.
- Public matchmaking, real-money play, payments, cash prizes, and replacing existing local modes.
- Internet access from other networks, router port forwarding, tunnels, and paid infrastructure in the first release.
