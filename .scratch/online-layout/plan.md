# Online play with the Pass & Play design

Status: implemented and validated locally; ready for user review. No push or deployment.

## Scope

Replace the separate online page's visual treatment with Pocket Poker's established Pass & Play experience. Add room deletion. Keep same-Wi-Fi hosting, zero purchases, and the existing server-owned poker rules. No push or deployment.

## Agreed decisions

- Q1: Reuse the header/logo, sticky board and pot, compact clockwise seats, full-screen turn view, action colors, settings, confirmations, and results. Online-specific room controls and connection state fit into that design.
- Q2: Only the current room host may delete a room, in the lobby or during a game. Place Delete room inside room settings. A red confirmation explains that all players leave the game, unfinished play is discarded without awarding its pot, and the old code stops working. Connected players see Room closed with create/join routes.
- Q3: Own-device turns, without Pass to or I'm ready handoffs. Own cards initially show when dealt; Hide/Show protects them. Interruption and reconnect conceal private cards until Show; public cards remain public.

## Existing constraints to preserve

- Only permitted player views reach each browser. Reusing a layout must not transmit the full local-game state or let the browser settle online bets.
- Fixed 60-second decisions, server-timed dealing, host shared actions, lowest-choice runouts, and local persistent recovery remain the online rules.
- Existing offline games, study scenarios, and saves remain independent.
- Real-phone connectivity remains unresolved and deferred; laptop browser checks cannot establish phone readiness.

## Code findings

- `web/scripts/app.js` and `web/styles/app.css` contain the established Pass & Play screen and styling. Some shared card/board/seat helpers live in `simulation.js`, which also starts the local simulation; reuse must extract only the needed presentation helpers rather than loading its controller into online play.
- Keep the online Socket.IO controller and server validation. Do not reconstruct a local Match with hidden game state to satisfy rendering dependencies.
- The server currently holds one room. Leaving the last lobby seat leaves an empty room until expiry; Q7 distinguishes explicit departure from accidental disconnection.
- New online fields needed by presentation must be public metadata only. Dealer/seated status, public result detail, and shared-board markers may be added; hidden cards, deck order, burn identities and opponent guidance must remain server-only.
- Preserve shared clockwise seat order and existing online rules unless a later answer explicitly changes them. A remote acting seat must not be labelled Your turn on everyone’s screen.

## Additional agreed decisions

- Q4: familiar Home with Play online → Create/Join, alongside existing local modes on the laptop server; published Netlify unchanged during review.
- Q5: Room section in Settings for invite/Leave/host break/Delete; primary game progression remains below the board.
- Q6: familiar dealing/winner effects driven by server events, with immediate catch-up and personal reduced motion.
- Q7: close an empty lobby immediately after its final seated player explicitly leaves; preserve accidental-disconnect recovery.


## Screen and control behavior

- Laptop Home keeps the existing local Play/Continue and Study routes, with Play online added. Online entry uses Create room / Join room, or Return to room when this browser already has an active seat. Existing /online invitation links remain usable. No online button is published to Netlify as part of this local build.
- Lobby uses the existing typography, card-like player sections, and button styles. Show names, host, connection and Ready status, with host approval/removal controls. Start remains disabled until the existing readiness rules are met.
- Waiting players see the compact table and their own hand. Their turn opens the familiar focused turn screen with board/pot, amount to call, private cards/guidance and betting controls. View table returns to the shared view; Return to your turn restores the same concealed turn.
- The countdown sits beside turn/vote context; shared dealing pauses have no decision countdown. Another player's highlighted seat says Acting or their name, never Your turn.
- Reuse current action confirmations, including Check, with their matching colors and concise captions. Confirming sends a request; a successful server reply determines the game update. Stale/rejected requests display the latest permitted state.
- The gear opens familiar Settings. Personal display preferences remain personal. Online dealing speed is fixed by the server; show that explanation rather than an ineffective speed slider. Room guidance remains host-controlled in the lobby and locked during a game.
- Room settings contain invitation details, Leave room, host Request break/Resume when applicable, and separated host-only Delete room. Leave explains seat retention during play; it does not pretend to save a private local copy of the online game. Normal settings/back navigation follows existing concealment rules.
- Deal street, Next hand, and Return to lobby remain primary shared actions below the board for the host. Other players see Waiting for [host]. Recovery shows the existing pause/save-retry controls.
- Runout votes remain simultaneous, with only the player's own choice acknowledged. Public all-in cards, per-board rankings, equity, collapsible boards and results use the familiar presentation.
- Retain shared clockwise seat order and identity when players bust. Reuse the existing compact layout treatment without renumbering server player identities.

## Deletion and recovery

- Confirmation title: Delete room. Caption: This ends the game for everyone. An unfinished hand and its pot will be discarded. This room code will stop working. Actions: red Delete room and secondary Cancel, following the app's existing modal ordering.
- Validate current host authority and the targeted room when the command arrives. A late command from a former host or deleted room cannot affect a new room.
- Persist room closure before acknowledging it. Stop room clocks and pending deals, invalidate its invitations/seat claims, and notify seated and pending guests. No automatic payout is invented.
- Keep anonymous browser identity available for joining/creating another room; closing one room does not delete unrelated local Pass & Play saves or device preferences.
- If saving closure fails, report failure and use existing save-error protection. Do not announce successful deletion or let a restart revive a room previously reported as deleted.
- Concurrent bets/deals and deletion are serialized: only changes accepted before closure apply. After closure, stale commands cannot mutate or reopen the room.
- Explicit departure of the final seated lobby player performs the same durable closure, including pending guests. Accidental disconnection retains the existing 24-hour expiry/recovery rules. Leaving during play retains the reserved-seat rule.
- Room closed provides clear Create room / Join room routes. Reconnecting cannot reclaim a deleted room. A new room must not reuse an active old invitation.

## Motion

- Reuse the familiar dealing, reveal and winner effects, driven by accepted server events. Effects never delay authoritative turns or payouts.
- Reconnects and late clients render the latest state without replaying an old deal/celebration queue. Newer room/hand state cancels stale effects. Reduced motion preserves information without decorative travel.
- Existing server pacing and shared readiness pauses remain. No client can alter the shared dealing clock through a personal setting.

## Implementation and acceptance

1. Add deletion and final-lobby-departure behavior test-first at the previously approved real-client boundary, including permissions, race/stale commands, timers, saved closure/restart, failed saves and notification of pending guests.
2. Extract the smallest useful shared presentation pieces from existing screens. Retain separate local and server-owned game controllers; never supply hidden state to reuse a renderer.
3. Integrate Home/entry/lobby/settings and online views with the familiar layout, controls and effects. Test at the already approved UI-action boundary.
4. Verify private-card filtering and concealment, direct invitations, takeover/reconnect, public all-in equity, votes, and results. Run offline regressions to protect local games and saved data.
5. Browser review: two sessions through a complete hand, deletion in lobby and during a hand, immediate new-room creation, light/dark and narrow layouts. Check ten-seat and three-board layouts without claiming ten real devices.
6. Present the local preview for user review. No commit, push, merge, deployment or purchases. Real-phone network troubleshooting and performance acceptance remain deferred.

## Final review defaults

Keep existing invitation paths; offer Return to room for an existing seat; preserve shared clockwise order. Room closure removes room membership but retains browser identity and unrelated local saves. Online speed follows the laptop while personal reduced motion changes visuals only.


## Implementation checkpoint — 2026-12-04

- Shared presentation extracted into `web/scripts/presentation.js`; local controllers keep their existing behavior. The online page uses the shared stylesheet, card/board/seat helpers, equity bars and effects while retaining filtered server snapshots.
- Laptop Home includes Play online. Online has focused turns, simultaneous public runout voting, room settings, matching action confirmations, compact seats, collapsible boards and showdown details.
- Room deletion and the final explicit lobby departure persist closure before notification. Old room commands are rejected; hidden cards and identity/save separation remain protected.
- Final suite: 165 passing tests, including existing offline tests, real online clients and UI actions. JavaScript syntax and whitespace checks pass.
- Browser review: two identities completed a three-board hand (40 chips paid as 13/27); matching results, winner popup, all-in confirmation, settings, private concealment, collapse, and next-hand preparation were checked. No browser errors in the observed flows. A separate ten-seat/three-board fixture checked narrow light/dark layouts. Host deletion itself is covered by real-client tests; browser review checked the confirmation and cancellation.
- README, development map and LAN play/recovery guide updated. Normal local entry: http://127.0.0.1:8766/ → Play online.
- Remaining acceptance: real-phone connectivity, touch behavior, and actual Wi-Fi performance. These remain deferred as requested. No commit, push, merge or deployment.
