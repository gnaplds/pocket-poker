# Same-Wi-Fi multiplayer — review draft

Status: approved; local implementation authorized. Phone acceptance remains open.

## Goal

Friends play Pocket Poker on separate phones connected to the laptop's Wi-Fi. The laptop runs one shared game server. No purchases or external hosting. Preserve the existing Netlify website, shared-phone mode, Simulation, and Equity.

## Agreed product behavior

Canonical decisions live in the map's tickets:
- [Room entry and game scope](issues/01-room-lifecycle.md)
- [Turns, disconnects, and guest identity](issues/02-disconnects.md)
- [Recovery, expiry, and host succession](issues/03-server-recovery.md)
- [Online screens and shared controls](issues/04-online-flow.md)
- [Architecture and acceptance](issues/05-architecture.md)

## System design

Phones → laptop's local URL → Node.js + Socket.IO → poker engine + SQLite.

Serve the existing static assets and new multiplayer endpoints from the same laptop origin. Add a separate network-game controller instead of broadcasting the shared-phone Match.view. Keep local modes independent. Use a fixed port and print the usable local address at startup; phones must not use localhost, which points to themselves.

Server creates random guest credentials, binds approved guests to seats, and validates every command against the current connection, room, actor, hand, and turn. Nicknames and invitation codes never authorize seat ownership. Guest credentials must not appear in room links, public messages, or logs. Repeated commands carry unique IDs so a reconnect/retry cannot apply a bet twice; stale commands are rejected and followed by the current permitted view.

Serialize mutations within the room. Commit state plus command outcome to SQLite before acknowledging success or broadcasting results. Use server-side cryptographic shuffling; never accept a client-provided deck. Raw deck, burns, private opponents' hands, and recovery snapshots stay on the server. Send per-player filtered snapshots and a public game history. Validate and bound names/messages, escape displayed text, limit join/command attempts, and check browser origins on HTTP and live connections.

Use server deadlines and saved phase data for turns, votes, host succession, and scheduled dealing. Decorations never determine game outcomes. On restart, restore to a paused recoverable phase rather than applying a burst of expired decisions. If no connected seated host remains, select the earliest-joined connected seated player when one returns. Resume requiring two non-eliminated connected players applies to an unfinished game; completed results and the lobby must remain accessible with one connected player.

Keep equity work outside the server's action-processing path. Reuse browser workers with public eligible hands and public boards only; never disclose folded cards or burns for more precise odds. Preserve estimated preflop/exact postflop behavior and cancellation. Individual clients may have slightly different sampled estimates; percentages are informational, not authoritative payouts.

## Proposed local-network defaults for approval

- Use plain HTTP on a trusted private Wi-Fi for the initial local trial. This does not encrypt network traffic; it is not suitable for public/shared untrusted Wi-Fi. Player-specific filtering protects against ordinary clients receiving hidden cards, not a hostile network or the laptop administrator inspecting server data.
- Keep the same laptop address and port across game sessions where recovery is needed. Prefer a router address reservation when available; otherwise warn if the address changes. Do not promise recovery across changed origins under the original-browser-only rule.
- No router port forwarding. A local firewall permission may be required. Guest Wi-Fi/client-isolation settings may prevent devices reaching each other and must be checked during setup.
- Keep the laptop awake during play. Host-role transfer never transfers server hosting.
- First connectivity milestone: two devices exchange live room updates, reconnect, and restore guest identity through a laptop restart before expanding to the full poker flow.

## Acceptance

Automated checks cover authorized/private views, legal actor-only actions, duplicate/stale commands, concurrent requests, persisted acknowledgments, restart/save failure, host succession, room expiry, timeout/vote outcomes, and chip conservation through side pots and three runs. Existing offline suites must remain passing.

Real-device checks cover separate phones on the same Wi-Fi, turn visibility, card concealment, tab transfer, disconnection/reconnection, laptop restart, shared dealing, and result review. Exercise ten logical players and three boards under load; do not claim ten physical phones were tested unless they were. Measure action acknowledgement latency and responsiveness during equity calculation. Fail visibly on server loss; never continue an independent local copy of an online hand.

## Delivery boundary

Final review approves a build-ready plan. Application work, public exposure, GitHub push, and deployment require subsequent instructions. Future internet hosting is a separate decision and cannot silently introduce charges.

## Implementation checkpoint — 2026-12-03

User authorized implementation and confirmed the protocol/UI testing boundaries. Branch: `codex/lan-multiplayer`.

The local branch now supports the full hand flow: host-approved Ready lobby, private dealing and betting, votes, public all-in equity/rankings, automatic results, next hand/rematch, timers, recovery, and host succession. Automated checks and a two-browser complete hand are passing. See `docs/lan-multiplayer.md` for the current feature list, checks, and known limits.

The user reported phone connection timeouts and explicitly deferred that investigation while development continues. Two-real-phone acceptance and Wi-Fi/equity performance measurements remain outstanding. The online presentation is intentionally simpler than the existing shared-phone app; detailed motion and layout parity are not yet established. No push or deployment authorized.
