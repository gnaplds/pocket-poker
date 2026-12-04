# Choose called-clock and disconnected-player rules

Type: grilling
Label: wayfinder:grilling
Status: resolved
Parent: ../map.md
Blocked by: none

## Question

How does a player still in the hand call clock on the acting player, and what happens on expiry, disconnect, pause, or restart?

## Confirmed inputs

- User wants to replace automatic per-player turn timers with Call Clock online.
- Another player still in the hand can call clock after a 30-second thinking grace period, without host approval. One clock per turn; expiry checks if free, otherwise folds.
- User correction: dealer/host chooses a countdown of 30, 60, or 90 seconds (not a fixed 30 seconds).
- Breaks freeze active clocks and preserve the current turn.
- Host chooses 30/60/90 in the lobby, default 60, fixed for the game. The separate thinking grace period remains 30 seconds.
- Host may call clock even as dealer only or folded, under the same rules. No self-call. Disconnected actors follow the same called-clock rule, not an automatic disconnect timeout.
- Runout voting retains its independent 60-second deadline, with missing votes counted as one run. Breaks freeze that deadline too.
- Recovery preserves an active clock's remaining time.

## Final clarifications approved

- Unfinished legacy online games switch from automatic turn deadlines to called clocks: 30-second thinking grace and default 60-second called countdown. Restore concealed cards as before.

## Review status

Rule questions answered; awaiting consolidated plan approval. No implementation authorized by this ticket.
