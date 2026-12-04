# Choose shared game setup and tournament progression

Type: grilling
Label: wayfinder:grilling
Status: resolved
Parent: ../map.md
Blocked by: none

## Question

How should Online and Pass & Play share format selection, starting stacks, blind progression, pause behavior, and treatment of existing saved games?

## Confirmed inputs

- Starting-stack slider: 100, 300, 500, 700, 1000; default 100; equal initial stacks, play chips only.
- Choose Casual or Tournament before starting; format fixed during the game.
- Tournament has a fixed field and no extra chips after starting.
- Casual has no fixed finish; show a tournament schedule first, not an invented average completion time. Estimates require evidence.
- User explicitly extended starting amounts and Casual/Tournament setup to Pass & Play.
- Both modes default to Casual, with fixed 1/2 blinds.
- Tournament levels last 5, 10, or 15 minutes; default 10. Start at 1/2 and double. Apply increases at the next hand, showing current/next blinds and remaining time.
- Count ordinary play and ready-to-deal waits; freeze during explicit breaks and recovery. Pass & Play also freezes while hidden/closed; one online client's visibility does not freeze the server timer.
- Pass & Play includes between-hand chip additions and late entrants through Settings, confirmed and publicly recorded.
- Multiple elapsed levels are caught up on the next hand; stop doubling after the big blind reaches or exceeds the tournament chip supply.
- Existing saved 20-chip games preserve stacks and fixed 1/2 blinds. Rematches preserve configuration, resetting stacks and tournament levels.

## Final clarifications approved

- Unfinished legacy games become Casual with their existing stacks and original starting amount of 20. Their additions are 20, not 100. Completed games remain completed. New games use the new setup.
- Pause rules are recorded in [Dealer-only hosting and break approval](04-host-and-breaks.md); clock migration in [Called-clock rules](03-call-clock.md).

## Review status

Rule questions answered; awaiting consolidated plan approval. No implementation authorized by this ticket.
