# Play on the same Wi-Fi

This branch adds **Play online** to the laptop-served Home, with room entry at `/online`. One laptop runs the game and stores its save; friends use their own browsers. Local Pass & Play and Study remain available. This work has not been published to Netlify. No paid service is required.

## Start the laptop server

Use Node.js 26 or newer. From the repository root:

```sh
npm ci
npm start
```

The server prints its local and Wi-Fi URLs, using port 8766 by default. Keep that terminal running and the laptop awake. On the laptop, open http://127.0.0.1:8766/ and choose **Play online**. On phones, use the printed Wi-Fi address: a phone's `localhost` points to that phone, not the laptop. Use the same address and port throughout a game so each browser can recover its identity.

1. Enter a name and create a room.
2. Share the invitation link or eight-character room code with friends on the same Wi-Fi.
3. Choose Casual/Tournament, starting chips, and called-clock length. Choose Play or Dealer only for the host. Approve guests; the table supports 2–10 playing seats plus a dealer-only host. Rule changes clear Ready confirmations.
4. Everyone selects **Ready**, then the host selects **Start game**.
5. The host selects **Deal hole cards**, **Deal flop**, **Deal turn**, or **Deal river** at each shared pause. Each player makes and confirms their own betting decisions.

For a laptop-only check, use two different browser profiles. Two tabs in the same profile share an identity and require **Use this tab** to transfer control; they are not two players.

## What works

- Private hole cards and guidance, betting, side pots, ongoing stacks, and automatic showdown. The server sends each browser only its permitted cards; opponents' hidden cards, burns, and future deck order remain on the laptop.
- Starting stacks: 100/300/500/700/1000 (default 100). Casual keeps 1/2 blinds; Tournament doubles them at 5/10/15-minute levels, applied next hand. No unsupported game-duration estimate is shown.
- Ordinary turns have no automatic deadline. After 30 seconds, another eligible player or the host can Call Clock. The lobby-selected 30/60/90-second countdown defaults to 60; expiry checks if free, otherwise folds. It never automatically calls or raises.
- Public all-in hands, current rankings, and hand equity. Preflop uses 20,000 samples; postflop is exact. Separate boards have separate results. Equity ignores hidden folded cards and burns and does not predict side-pot payouts.
- Simultaneous 1/2/3-run voting. Only your own vote is shown; the lowest choice wins. Missing votes become one run after 60 seconds.
- Casual supports approved chip requests, including zero-chip players, and approved ready newcomers between hands. Each receives one original starting stack. Tournament is a fixed field with no extra chips and returns to the lobby after an overall winner. Players Ready again for a fresh game.
- Host pause freezes shared clocks and preserves the decision. During dealing it waits for the moving card, then stops before the next. Player break requests give the host ten seconds to Grant/Decline; ignoring grants nothing. Multiple requests share the deadline, with one request per player per minute.
- Reconnects, explicit tab takeover, and host transfer. Disconnecting retains a seat and does not automatically fold it. Host transfers immediately on Leave or after 60 seconds offline. Dealer-only hosting grants no private-card access.
- Dark mode, 10/T notation, and instant concealment on focus loss. Reopening a private hand requires **Show my cards**; already-public cards remain visible.

The online screen reuses the Pass & Play styles, card renderer, clockwise seat layout, board labels, equity bars, and motion helpers. Your turn opens a focused view with explained buttons and matching action confirmations. **View table** conceals your private cards; **Return to your turn** keeps them concealed until you choose Show. Public runout votes show eligible hands without a shared-phone handoff.

The gear contains device preferences and room controls: invitation, Leave room, host break controls, and host-only **Delete room**. Dark mode, 10/T, seat labels and reduced motion stay personal. Shared dealing speed remains server-controlled at 850 ms per card. New live card updates animate from the deck; reconnects catch up without replaying old effects. Winner effects and chip collection never determine the actual payout.

The host can delete a lobby or an active game after confirmation. This closes the room for seated and pending guests, discards any unfinished hand without awarding its pot, and invalidates the invitation. Closing a room keeps browser identity, display preferences, and unrelated local saves. If the last member explicitly leaves a lobby, it closes too; a connected dealer-only host keeps that lobby open. Disconnecting or leaving during a game preserves its recovery rules.

## Saving and recovery

Accepted changes are written to SQLite before success is acknowledged. Saves live in `server/data/room.sqlite` and its sidecar files, outside public assets and excluded from Git. Keep these files; do not delete them to restart the server. Stop the server before copying them for backup.

A server restart or everyone disconnecting pauses unfinished play. Reconnect from the same browsers; the host can resume once two players still in the game are connected. Tournament and called-clock timing resume from the last persisted checkpoint. The server checkpoints at least every five seconds during play; an abrupt process stop can restore up to roughly five seconds of elapsed time under normal scheduling. Downtime does not advance blind levels. Pending break notifications are cancelled, not replayed. A save failure rejects the attempted change and pauses further betting; the host must retry saving before resuming.

Rooms expire after 24 hours without any connected playing participant or host, including time while the server is off. An expired invitation cannot recover the old game. Guest browser identities can remain stored after room expiry, but no longer claim those seats.

## Network limits

This build uses plain HTTP on a trusted private network; traffic is not encrypted. Do not enable router port forwarding or expose this server to the internet. Host/origin checks, bounded requests, and filtered snapshots are safeguards for the local trial, not public-hosting infrastructure.

An IP address is a valid website address. A connection timeout usually means the phone cannot reach the laptop: check that the server is running, both devices use the same Wi-Fi, the laptop firewall permits the port, and guest-network isolation is off. Changing the laptop address or port changes browser storage origin and can prevent a guest from reclaiming a seat.

Phone connectivity previously timed out and troubleshooting is deferred at the user's request. Laptop browser success does not establish working phone access.

## Verification and remaining acceptance

Run `npm test`. In environments that restrict Node's test-process isolation, use `node --test --test-isolation=none tests/*.test.cjs`.

Automated tests exercise real HTTP/Socket.IO requests with temporary databases: room approval, authorization, private-card filtering, stale/duplicate actions, timers, votes, host succession, restart (including process termination), failed saves, expiry, rematch, request limits, host-only room deletion, failed deletion/restart recovery, stale-room commands, final lobby departure, and ten logical players with three boards. Browser-controller tests cover legal controls, private guidance, public rankings, and cancelled equity. Existing offline tests remain included.

A two-browser manual check covered approval → Ready → start → confirmed all-in/call → three-run voting → all nine street pauses → matching 13/27-chip payouts from a 40-chip pot → winner dialog. Separate checks covered dark-mode Settings, cancelling Delete room, and compact A/B/C collapse. A ten-seat/three-board visual fixture checked narrow layouts in both themes; it is not a ten-device network test. Browser errors were absent in that check. The test room used an in-memory database, separate from the saved local room.

Still required before calling this phone-ready: resolve the phone connection timeout, play a complete game on two real phones, verify narrow-screen touch/privacy behavior and interruption, and measure real Wi-Fi response time while equity runs. Ten physical devices and phone performance have not been tested. No GitHub push or deployment is part of this checkpoint.

## Casual membership and chips

Request Chips sends one original starting-stack request. The host explicitly approves or declines; a pending request has no automatic expiry. Approved additions wait for the next hand and cannot be approved twice. Additions, joins, and withdrawals are publicly recorded. The server persists changes before acknowledging them and checks total chip conservation.

Newcomers need approval and Ready. They reserve a place once approved but do not delay existing players while unready. Offline and zero-chip members keep their places until explicitly leaving; ten occupied places is the limit. The house blind rule advances BB to the next participating player clockwise, with no extra entry blind.

An explicit Casual Leave queues release until settlement, folds at the player's next decision unless already all-in, and withdraws remaining chips after payouts. Mere disconnect does none of these. A returning departed guest requests a new entry. With fewer than two funded players, the table waits for chips or a ready newcomer.

Existing unfinished rooms migrate to Casual with their original 20-chip amount. Legacy automatic turn deadlines become called-clock turns. Completed games remain completed.

## Game-format validation checkpoint

Local browser checks covered a 300-chip Tournament setup and pause, independent host/guest lobby entry, chip-addition confirmation, a ten-second break notification, grant/resume, and readable current stacks. Automated checks cover zero-chip re-entry after an all-in loss, next-hand membership changes, departed chip accounting, called-clock permissions, frozen timer behavior, and exactly-once additions across restart. Actual phone/Wi-Fi acceptance is still outstanding.

Latest local validation: 183 automated tests passed on 2026-12-04. This includes leaving during a break, resuming without a departed actor, and concealing private cards when a shared pause begins. Final browser access was unavailable after those fixes, so their visual behavior still needs a repeat check.


## Lobby and table interface
Game setup and the lobby show visible format and duration choices, a compact lobby rules summary with Edit rules, a readiness count, and specific start blockers. Invitation arrivals prioritize Join room; Copy invitation copies the actual room URL or shows a manual-copy fallback.

Hosts review join and chip requests in a separate Requests panel. Opening it conceals private cards; Close, Escape, and browser Back dismiss it without leaving the room. Approved additions are labelled for the next hand. Break requests appear inside the open Requests panel or above room administration near betting history. Only the community board stays sticky. During a private turn use View table; during scroll-locked dealing a request may expire before the host reaches it. Ordinary management stays separate from betting. Grant break and Cancel align right. Actionable requests expire after ten seconds; outcome messages also expire after ten seconds without extending on refresh. Hole cards move face down and remain hidden at the recipient seat until the final hole-card flight finishes.

The acting seat has a clockwise dashed outline in Online, Pass & Play, and Simulation. Reduced motion keeps the outline still.

The latest local run passed 190 automated tests. Browser checks covered admission, chip approvals, readiness, request feedback, and the acting outline in Simulation. Exact target viewport sizes, a complete dealer-only visual play-through, and physical-phone acceptance still need checking.
