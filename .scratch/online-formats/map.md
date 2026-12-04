# Plan game formats and host controls

Label: wayfinder:map
Status: approved and implemented locally; real-phone acceptance remains open

## Destination

A build-ready plan for Casual and Tournament setup in Online and Pass & Play, plus online chip requests, late entry, Call Clock, dealer-only hosting, and break approval. Obtain final shared-understanding approval before application changes.

## Notes

- Use wayfinder, grilling, domain-modeling, and charles-eli14. Local Markdown tracker conventions apply.
- User approved the initial recommendations on 2026-12-04, extending starting-stack and game-format setup to Pass & Play. Simulation is unchanged. Details remain in the child tickets.
- Keep the free same-Wi-Fi laptop server; no purchases or public deployment.
- Preserve existing uncommitted work. The user subsequently authorized implementation; push and deployment remain unauthorized.
- Existing online baseline: [Private online poker](../online-multiplayer/map.md). This effort deliberately revisits fixed stacks, fixed blinds, fixed membership, and automatic turn deadlines.
- Fact finding found that seat indices identify players throughout the engine; late entry must preserve that identity and blind obligations. Host currently occupies a seat. Blinds affect minimum raises as well as posting and labels.

## Decisions so far

- [Choose casual chip additions and player entry](issues/02-casual-entry.md): approved additions, zero-chip re-entry, late entry, house blind rotation, and safe departure.

## Not yet specified

- No remaining product-rule questions. The user approved the consolidated plan and implementation.
- [Review draft](spec.md) links the decision records and specifies screen integration, save compatibility, and acceptance checks. Real-phone Wi-Fi and performance checks remain deferred, not proven by laptop testing.

## Out of scope

- Real money, public internet hosting, paid services, and changes to Simulation or Equity.
- Publishing without a separate request.

## Implementation checkpoint — 2026-12-04

183 automated checks passed, including local/server pause departures and privacy on pause. The local server runs on port 8766. Earlier browser checks covered setup, chip approval, and breaks; browser access was unavailable for repeating the final visual review. See docs/lan-multiplayer.md for remaining device checks. No commit, push, or deployment.
