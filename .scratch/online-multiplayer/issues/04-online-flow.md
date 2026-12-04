# Choose the online table and shared controls

Type: grilling
Label: wayfinder:grilling
Status: resolved
Assignee: planning collaborator
Parent: ../map.md
Blocked by: 01, 02

## Question

How does each player's online view handle own cards, other turns, dealing, showdown, runout votes, settings, and host departure without shared-phone handoffs?

## Answer

User approved Q20–Q24 on 2026-12-03:
- Show the compact table/board while waiting; automatically open the player's full-screen turn view on their turn. Preserve View table, slider, explanations, and confirmations including Check. Remove shared-phone handoffs.
- Own cards are visible by default between turns too, with Hide cards. Tab departure/locking conceals private cards; returning requires Show my cards. Other hands remain private until an eligible public reveal.
- Host advances hole-card dealing, remaining streets, and Next hand. Others see Waiting for [host]. Keep deliberate animation; shared pauses have no betting countdown and do not require everyone to approve each street.
- Automatically reveal eligible hands and settle after river betting or completion of all all-in runouts. Fold wins remain immediate; folded cards stay hidden. Next hand waits for host.
- Host chooses game-wide guidance in the lobby, locked for that game. Guidance stays private; equity appears only after eligible all-in cards become public. Display preferences are personal.

User approved Q25–Q28 on 2026-12-03:
- Host can request a break at the next shared pause, after an active betting round or vote finishes. Show Break requested; no discretionary freeze of an active decision. Host resumes explicitly. Outage recovery is separate.
- Server sets the shared dealing schedule. The next turn's 60-second deadline starts after the scheduled deal finishes. First version uses fixed normal online dealing speed. Reduced motion skips visuals only; slow/reconnecting clients catch up rather than delaying the table.
- After the game winner, host returns everyone to the same room's lobby. Retain names/link; permit group and guidance changes; reset Ready flags. A fresh game starts all players at 20 chips with a new random dealer.
- Already-public all-in/showdown cards remain public through tab changes and reconnects. Concealment applies to still-private cards and private guidance.
