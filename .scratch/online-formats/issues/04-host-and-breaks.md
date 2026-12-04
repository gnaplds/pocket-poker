# Choose dealer-only hosting and break approval

Type: grilling
Label: wayfinder:grilling
Status: resolved
Parent: ../map.md
Blocked by: none

## Question

How should a host without a playing seat control the game, grant breaks, and transfer responsibility after leaving or disconnecting?

## Confirmed inputs

- Host chooses Play or Dealer only in the lobby; role fixed until returning to lobby.
- Dealer only is outside the ten playing seats and cannot see private cards or the deck.
- Host may pause everyone. Player break requests alert the host for ten seconds; ignoring the request does not grant a break.
- An approved break pauses immediately, preserving the turn and freezing clocks; finish an already-moving card before pausing before the next card. Only host resumes.
- Requester sees granted or expired feedback.
- Multiple requests share one notification listing requesters, without extending its ten-second deadline. Grant/Decline are explicit; expiry grants nothing. One request per player per minute. Host change and server restart cancel pending notifications.
- Host transfers immediately on explicit leave or after 60 seconds offline to a connected player; successor retains their playing seat and game settings. Pause if no successor is available, preserving active clock time.
- Pass & Play Settings includes Pause Game/Resume, concealing private cards and freezing dealing and tournament time. Private resume uses a fresh handoff. No local Call Clock or request notifications.

## Review status

Rule questions answered; awaiting consolidated plan approval. Integration checks are in [the review draft](../spec.md). No implementation authorized by this ticket.
