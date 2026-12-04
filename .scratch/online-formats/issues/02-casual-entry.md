# Choose casual chip additions and player entry

Type: grilling
Label: wayfinder:grilling
Status: resolved
Assignee: Codex
Parent: ../map.md
Blocked by: none

## Question

Who can request chips, how much can the host approve, when do chips and newcomers enter play, and how are seats and blind obligations preserved?

## Confirmed inputs

- Online Casual allows host-approved chip additions and late entry between hands.
- Newcomers receive the original starting stack.
- Tournament allows neither additions nor late entry.
- Approved additions give one original starting stack, even to someone who still has chips, between hands only, with a public activity record.
- Pass & Play also supports chip additions and late entry through Settings, with confirmations; online request notifications remain online-only.
- One pending request per player, no expiry; host explicitly approves or declines. Approved additions take effect at a hand boundary.
- Casual waits for chips or players when fewer than two can play; host explicitly starts the next hand. Tournament still ends with one winner.
- User explicitly confirmed zero-chip players remain eligible for chip additions to return to Casual play. No re-entry into an ongoing hand.
- Zero-chip and disconnected players retain their room place and count toward ten until explicitly leaving; dealer-only host is outside that cap.
- Newcomers need host approval and Ready, waiting until a hand boundary. Unready newcomers do not block existing players. Pass & Play name-entry confirmation counts as Ready.

## Final clarifications approved

- Automatically assign newcomers an open seat, preserving everyone else's clockwise order. Advance the big blind clockwise to the next participating player; preceding participating seats become SB and button. Heads-up, the other player is button/SB. No entry blind or wait-for-BB requirement. This is the agreed Casual house rule, not a claim about casino cash-game rules. Tournament keeps its existing blind movement.
- Positive-stack additions never change position. Zero-chip re-entry uses the existing seat.
- Explicit Casual Leave queues departure until settlement. Fold a departing player when their turn arrives, unless already all-in; an all-in hand remains eligible. Remove and publicly record remaining chips only after settlement, then release the place. A mere disconnect keeps the seat and does not auto-fold.
- Pass & Play gets a confirmed Remove Player action using the same boundary rules.

## Answer

Resolved through Q9–10, Q17–20, and Q25–26 plus the user's explicit zero-chip clarification. The confirmed inputs and final clarifications above are the decision record. Final cross-feature plan approval remains pending.

## Facts

- Current engine nextHand uses tournament dead-button movement and explicitly excludes joins/rebuys. A separate casual rotation policy is needed.
- Hand arrays reference seat indices; changes must preserve the current hand's participant mapping until settlement.
- Current Pass & Play restore assumes total initial chips equal player count times 20. New saves require validated additions/withdrawals accounting and old-save support.
