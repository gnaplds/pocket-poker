# Game formats and host controls — review draft

Status: user approved implementation on 2026-12-04. Local implementation complete with 183 passing automated tests. Browser checks and remaining phone acceptance are recorded in docs/lan-multiplayer.md; no push or deployment authorized.
Date: 2026-12-04

## Outcome

Friends can choose a relaxed Casual game or a Tournament in Online and Pass & Play. Casual players can join or add play chips between hands, including after running out. Online gains dealer-only hosting, player-called clocks, and host-approved breaks. Keep the current interface and the free same-Wi-Fi laptop server.

## Agreed rules

Each linked decision record owns its detailed rules:

- [Shared setup and tournament progression](issues/01-shared-setup.md): starting stacks, format, blind schedule, timing, rematches, and legacy saves.
- [Casual chip additions and player entry](issues/02-casual-entry.md): additions, capacity, readiness, re-entry, seating, house blinds, and departures.
- [Called-clock and disconnected-player rules](issues/03-call-clock.md): who may call, grace period, host-selected duration, timeout, voting, and recovery.
- [Dealer-only hosting and break approval](issues/04-host-and-breaks.md): roles, privacy, requests, pause, succession, and local breaks.

## Screen changes

### Setup and lobby

- Keep the existing player names/readiness flow. Add Casual/Tournament selection and a labelled starting-stack slider with the actual chip amount always visible.
- Tournament reveals the level-duration choice and a readable blind schedule. Explain that larger stacks do not guarantee a specific game length. Casual says “No fixed finish.” Do not show an unsupported average.
- Online host also chooses Play/Dealer only and the Call Clock duration. Other participants can see the game's rules. Changes before start invalidate existing Ready acknowledgments so players agree to the actual configuration.
- Game configuration becomes read-only after starting. Settings can show it, but cannot change starting amounts, format, level length, or called-clock duration midgame.
- Prefer current controls, colors, confirmations, and accessible labelled sliders. No new framework or dependency is required for these screens.

### Table and settings

- Pot/board strip shows current blinds. Tournament adds the next scheduled blinds and remaining time; if a level change is pending, clearly say it applies next hand. Do not overcrowd each seat with timers.
- Online room controls include Request Chips in Casual, Request Break, and Call Clock when eligible. Clock action names the acting player and duration before confirmation, using existing confirmation styling.
- Host Settings includes chip and join approvals, Pause/Resume, and current configuration. A host who is also playing can request their own addition and confirm it through the same visible record.
- In Pass & Play, Settings provides Add Chips, Add Player, Remove Player, and Pause/Resume where applicable. These controls always conceal private cards using existing Settings behavior.
- Zero-chip members remain reachable in the player management list even if their table seat is visually absent. Distinguish “Waiting for chips,” “Waiting for next hand,” and “Not ready.”
- Approved, not-yet-ready newcomers reserve an occupied place; pending unapproved applicants do not. At capacity, explain why an invitation cannot yet become a seat.
- No host kick feature or custom addition amount is introduced. Players explicitly leave; local removal requires confirmation.

### Break and clock feedback

- Break notification shows requesters, a ten-second countdown, Grant, and Decline. It is a notification rather than a forced betting dialog. It must remain usable if host controls are temporarily locked during dealing; granting finishes the current card then pauses.
- Pause is visible to everyone. Poker actions, votes, and further dealing are unavailable while paused. Settings, room administration, and leaving remain available.
- Show called-clock time to everyone, with clear expiry behavior. The 30-second thinking grace period is separate from the chosen countdown and freezes during a pause.
- Recheck requester eligibility and actor identity when a Call Clock confirmation is submitted; an old confirmation cannot clock a different player or a new turn.
- A break, pause, or administrative request cannot expose private cards. Public all-in cards remain public.

### Between hands and results

- Keep individual hand results, side pots, and existing winner effects. Tournament retains the overall winner/rematch flow.
- Casual's shared next-hand area explains queued entrants, additions, and departures. If fewer than two funded, ready participants remain, show the waiting state rather than a game-over winner.
- Apply queued departures and approved changes before validating and preparing the next hand. A departing participant receives any valid payout before their remaining chips leave the table.
- Approved additions remain pending until applied or the member leaves; a pending application cannot be duplicated by another request. Discard unapplied requests/additions when their member permanently leaves, with visible feedback.
- A returning guest after permanent departure requests entry again and receives a new starting stack only through the normal approval path. Past contributions and payouts retain the old participant reference.
- Rematches include the current room/group, including retained zero-chip members, not people who permanently departed. Preserve configuration, reset stacks and levels, and use the existing new-game dealer selection.

## Engine and identity integration

- Keep stable guest/player identity separate from playing-seat position and host role. Never splice a live hand's participants, cards, history, or payout references.
- The dealer-only host can administer the room without receiving a hole-card payload or privileged deck view. At least two funded, ready playing participants are needed to start a hand.
- Use the agreed Casual rotation separately from existing Tournament movement. Remember the previous BB location even if that occupant leaves. Derive labels and dealing/action order from the same hand seating data.
- Freeze blind amounts in each hand. Parameterize posting, the preflop bring-in/minimum raise, and postflop minimum bet/raise, not only displayed labels. Correctly support a short-stack blind all-in.
- Preserve existing offline Simulation and Equity defaults and behavior, including the existing evaluator and side-pot logic.
- Keep pot allocation across one/two/three boards and odd-chip rules unchanged. Top-ups never change a current pot, contribution, eligibility, or all-in status.

## Saving, timers, and recovery

- Version the new game configuration and chip accounting. Preserve a compatible original save until conversion succeeds; do not replace invalid saves with a fresh game silently.
- Track original chips, applied additions, and recorded departures. Validate that stacks plus unsettled contributions match the chips still in play. Reject invalid/unsafe amounts at the server boundary.
- Save administration and hand-boundary changes before acknowledging success. Retries cannot apply an addition twice, allocate the same seat twice, or duplicate a withdrawal. A failure leaves the previous valid state recoverable.
- Start tournament elapsed time with the game, excluding lobby time. Freeze it at hand boundaries only for actual breaks/recovery, not normal readiness waits. Catch up elapsed levels at the next hand and enforce the approved cap.
- Server time controls online deadlines. Host succession and room expiry continue independently of poker breaks. A single client hiding does not pause online play.
- Save accumulated play time and remaining decision/vote time. A restart requires existing recovery/resume flow, with no offline blind-level advancement or replay of expired request notifications.
- Local visibility/close handling conceals cards and pauses tournament play; periodic durable checkpoints bound loss if the process is killed without a close event. Document the measured checkpoint behavior during implementation.
- On migration, preserve all completed payouts and existing public/private visibility. Legacy unfinished online turns receive the newly agreed grace period, rather than an old automatic timeout firing during conversion.
- Existing completed games remain completed. Legacy unfinished Casual games retain their original 20-chip amount; the new-game slider still offers only the new presets.
- Delete Room retains its existing meaning, including cancelling pending administration and invalidating the code.

## Implementation order

1. Parameterized stacks/blinds and validated save compatibility, preserving existing local modes.
2. Shared setup, tournament timing, and local pause behavior.
3. Casual membership, additions, departures, and hand-boundary accounting in both modes.
4. Dealer-only host identity and online permissions, preserving card filtering and succession.
5. Called clocks, break requests, and recovery, then the shared UI integration.
6. Complete local play-through and documentation update before asking for publication.

Use the previously approved public test boundaries and TDD for non-trivial changes. Extend behavior tests, not private database-layout assertions. No implementation begins until the final review is approved.

## Acceptance checks

- All five starting amounts, both formats, short blind all-ins, and 2/10-player cases; unchanged Simulation/Equity behavior.
- Timer expiry during a live hand changes only the next hand; multiple elapsed levels, cap, break/resume, hidden local app, and online client tab changes.
- Zero-chip re-entry and positive-stack additions apply once; no midhand pot changes; rejected/duplicate/unauthorized requests cannot mint chips.
- Two-to-three and three-to-two participant transitions; multiple entrants/departures; full capacity; unready entrants; preserved clockwise identities and correct blind positions.
- A departing active player folds at their turn; a departing all-in player keeps payout eligibility; mere disconnect retains their place. Released chips are recorded, not redistributed.
- Dealer-only host sees no private hands, never posts blinds, and does not consume a playing place; host transfer keeps room rules and preserves ongoing play.
- Called clocks at all three durations; grace period, no self-call, eligible callers, stale confirmation, free Check versus owed Fold, pause and restart.
- Independent voting expiry, frozen during breaks; break notifications merge without extending time, expire honestly, rate-limit, and cancel on host change/restart.
- Existing 20-chip saves, completed saves, restart during queued changes, failed writes, and exact-once recovery of approved additions and payouts.
- Browser review in light/dark themes and narrow layouts: setup slider, dealer-only lobby, player/host permissions, notifications, waiting state, full-screen turns, and return from pause.

Actual phone Wi-Fi reliability and performance remain unverified until tested on real devices. Laptop/browser checks must not be described as proving those properties.

## Final review defaults

The cross-feature details above make the agreed rules concrete: changing lobby rules clears Ready acknowledgments; newcomers reserve a place once approved; pending additions are cancelled on permanent departure; rematches use the current group; and room administration remains available during a break. These defaults are included in the final approval question.

No purchases, internet hosting, GitHub push, merge, or deployment are part of local implementation approval.
