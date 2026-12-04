# Choose turn deadlines and disconnected-player behavior

Type: grilling
Label: wayfinder:grilling
Status: resolved
Assignee: planning collaborator
Parent: ../map.md
Blocked by: 01

## Question

What happens when a player disconnects, leaves, opens a second tab, or cannot recover their browser identity, and how long may a turn or vote wait?

## Answer

User approved Q9–Q12 on 2026-12-03:
- Betting turns have a visible 60-second deadline. Timeout checks if nothing is owed, otherwise folds; it never calls or spends extra chips. An all-in player's eligibility is preserved.
- Disconnects retain seats and chips and show Offline. Reconnect using the same browser identity returns the current state without replaying missed animations or restarting the hand. Disconnect/reconnect does not reset the deadline.
- A second connection with the same guest credential must explicitly choose Use this tab before taking control; the previous connection loses control.
- First release supports the original browser's remembered guest identity only. Clearing that identity prevents reclaiming the seat during the game. Nicknames are not proof of ownership; cross-device recovery is deferred.

User approved Q13–Q15 on 2026-12-03:
- Eligible players vote simultaneously for 1/2/3 runs, with a 60-second deadline. Individual choices stay hidden until voting closes. Missing votes count as 1; lowest choice wins.
- Leave table warns that the seat remains, blinds continue, and missed turns check/fold until return or elimination. Departure does not remove chips, cash out, or fold an all-in player.
- Host follows the same turn/connection rules as others. The room-host role has no permission to see private cards, act for others, or remove seated players during a game. Player approval/removal is limited to the lobby.
- Host replacement, shared pauses, and whole-server outages are separate decisions in recovery/online-flow tickets.
