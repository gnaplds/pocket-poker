# Pocket Poker

Play Texas Hold’em with **2–10 friends on one phone**. Pass the phone for private turns, save a game between hands, or practice with every card face up. The [public site](https://pocket-poker.netlify.app/) needs no account. Friends on the same Wi-Fi can also use separate devices with the [local room server](#same-wi-fi-multiplayer).

[Play Pocket Poker](https://pocket-poker.netlify.app/) · [Play guide](docs/play-guide.md) · [Development and deployment](docs/development.md)

![Pocket Poker for 2–10 players. A heart-marked phone rises from a green pocket between two playing cards.](web/brand/share.png)

## Play and study

Choose **Play together** to start or **Continue game** to pick up a saved hand. Tap the Home illustration to tuck the phone back into the pocket or pull it out again.

- **Pass & Play:** choose 100/300/500/700/1000 starting chips and Casual or Tournament. Casual keeps 1/2 blinds and allows chip additions and late entry between hands; Tournament doubles blinds at 5/10/15-minute levels. Both retain private Peek, betting confirmations, side pots, rotating positions, saved games, and 1–3 runout voting (the lowest choice wins). Choose **Next hand** to keep playing or **Restart** at game end to edit the setup. Tap the game logo to save and leave after confirmation.
- **Simulation:** visible hole cards, independent 20-chip deals, manual betting for every seat, street pauses, replay of the same deck, and optional per-card Study Tools.
- **Equity calculator:** enter two known cards for each player and one community board. Preflop uses 20,000 sampled boards; postflop enumerates every possible remaining board.

**Study → Learn to play** offers seven guided lessons. Play your first hand or jump straight to betting, ties, side pots or multiple runouts. A moving spotlight points to the next action. This browser remembers completed lessons and keeps practice separate from saved games.

**Hand rankings** lists hands from royal flush to high card. Five-card examples stay visible in a compact list; tap each entry to expand its explanation and tie rules.

Simulation and public all-in multiplayer seats show equity bars, with separate A/B/C bars for up to three runouts. The calculator shows bars beside each hand. Percentages remain readable: red → amber → green shows absolute equity; zero has an empty gray bar. Estimates use ≈. Equity includes split-pot shares and does not predict actual side-pot payouts.

Shuffle preparation, card dealing, showdown reveals, winning-card emphasis, and ordered chip collection give feedback without controlling payouts. Dealing blocks scrolling and taps until the next pause. Reduced motion skips decorative travel and pulses; private Peek always reveals and conceals immediately.

## Pocket Poker on a phone

| Home | Study |
| --- | --- |
| <img src="docs/images/home-screen.png" width="280" alt="Home with the phone and playing cards above Play together, Study, and Settings"> | <img src="docs/images/study-screen.png" width="280" alt="Study groups Learn to play and Hand rankings above Simulation and the Equity calculator"> |

| New game | Hand rankings |
| --- | --- |
| <img src="docs/images/setup-screen.png" width="280" alt="Four-player seating diagram, game format and starting chip slider"> | <img src="docs/images/rankings-screen.png" width="280" alt="Five-card examples with the royal flush explanation expanded"> |

| Learn to play | Guided practice |
| --- | --- |
| <img src="docs/images/lessons-screen.png" width="280" alt="Seven lessons grouped under Basics, Betting and Showdown"> | <img src="docs/images/practice-screen.png" width="280" alt="The spotlight highlights Call 1 in a practice hand"> |

| Simulation | Equity calculator |
| --- | --- |
| <img src="docs/images/simulation-screen.png" width="280" alt="Four-player Simulation with a flop, visible hole cards, and hand equity"> | <img src="docs/images/equity-screen.png" width="280" alt="Equity calculator comparing two hands on the flop"> |

### One eight-player Pass & Play hand

Two players fold before the flop. Follow the six remaining players through the turn and see how the last card gives Player 7 four eights. Folded cards stay hidden.

| Preflop | Flop |
| --- | --- |
| <img src="docs/images/eight-player-preflop.png" width="280" alt="Eight seats after preflop betting, ready to deal the flop"> | <img src="docs/images/eight-player-flop.png" width="280" alt="The same eight-player table after flop betting, with three community cards"> |

| Turn | Showdown |
| --- | --- |
| <img src="docs/images/eight-player-turn.png" width="280" alt="Four community cards and two folded players at the turn"> | <img src="docs/images/eight-player-showdown.png" width="280" alt="Player 7 wins 156 chips with four eights at showdown"> |

## Run locally

Use Python 3 from the repository root:

```sh
python3 tools/serve.py
```

Open [localhost:8765](http://127.0.0.1:8765/). No package installation or build step is needed. Use the local server rather than opening `index.html` as a file: routes and workers need HTTP.

## Same-Wi-Fi multiplayer

Run `npm ci` once with Node.js 26+, then `npm start`. Open the printed laptop address and choose **Play online**. The laptop serves the familiar Home, Pass & Play, and Study screens alongside online rooms on port 8766. Online uses the shared table design, private turn controls, room Settings, and confirmed host deletion. Copy the room invitation from the lobby, where the host can see who is ready to start. Hosts can play or deal only, manage join and Casual chip requests in the Requests panel, and pause shared play. Players can request breaks or call a host-configured 30/60/90-second clock after a 30-second thinking period. This is not part of the Netlify deployment. See [setup, supported features, recovery, and remaining device checks](docs/lan-multiplayer.md). Phone connectivity is still awaiting verification.

## Screens and URLs

| URL | Screen |
| --- | --- |
| `/` | Opening: play, continue, or study |
| `/new-game` | Player names and game settings |
| `/play` | Current local Pass & Play game |
| `/study` | Study-mode menu |
| `/tutorial` | Seven guided poker lessons with replay and local completion marks |
| `/simulation` | Open-card Simulation |
| `/equity` | Manual Equity calculator |
| `/hand-rankings` | Visible card examples with expandable explanations |
| `/online` | Same-Wi-Fi rooms, available through `npm start` only |

The offline routes open screens, not shared games. Online invitations include a room code and require the laptop server. Opening `/play` resumes a valid local save with private cards concealed; without one it opens setup. Study entries survive screen changes in the same visit but reset on reload. The former `/dealing-prototype.html` entry redirects to `/`.

## Settings

On Home, the settings gear sits beside **Study**. Display and Play group the preferences. In Pass & Play, Settings opens on Table with player controls and a persistent Save & Leave button. Dark mode starts off by default. Switching it changes every screen while keeping the cream card faces. Use the gear to choose 10 or T notation, four-color or traditional red-and-black suits, quote chip amounts, show or hide seat-position labels, toggle reduced motion, and adjust dealing speed with a slider across modes. Peek and guidance changes apply to the current multiplayer game; elsewhere they set defaults for new games. Card suits default to four colors. Other defaults are 10 notation, Follow device for motion, and 1× dealing speed. Speed options range from 0.5× to 4× and keep readiness pauses. Changes apply immediately and save on this device; a warning appears if saving fails.

Card ink stays the same in both themes. Betting controls, seat markers, and confirmation dialogs share the same colors for each action. Cancel and Leave room use neutral outlines.

Settings hides private cards and keeps Save & Leave inside the panel. Close, Escape, or in-app browser Back dismisses the panel first. Closing normally returns to the same turn with cards concealed.

## Saves and privacy

One multiplayer game is saved in this browser's local storage. Changing paths on the same domain preserves it; a different domain, browser, or device has a separate save. Clearing site data deletes it. Use one active tab per game.

Settings → Save & Leave and in-app browser Back confirm before leaving Pass & Play. Reloading or closing a tab relies on automatic saves; a custom leave dialog cannot be guaranteed outside the app. Private cards hide on handoff, focus loss, and resume. Already-public all-in cards stay public.

This is a shared-device game among trusted players. Browser storage and developer tools can reveal game state. Hosted assets need a connection to load; offline reload, a service worker, and PWA installation are not implemented. There are no third-party runtime requests.

## Code and checks

The website uses plain HTML, CSS, JavaScript, and a locally hosted Inter font. One entry page loads focused source files; no framework or bundler is required.

```sh
npm ci
npm test
python3 tests/server_test.py
```

Use Node.js 26+ and Python 3. The tests cover poker rules, saves, privacy, equity, navigation, real multiplayer requests, and local routing. See [validation](docs/validation.md) for browser and phone checks.

| Path | Purpose |
| --- | --- |
| `web/index.html` | App entry and static screen/dialog markup |
| `web/scripts/` | Poker rules, sessions, screens, routes, equity, and motion |
| `web/scripts/home.js` | Interactive Home illustration and saved-game actions |
| `web/styles/` | Shared styles, tabletop theme, and pocket artwork |
| `web/fonts/` | Inter and its license |
| `tests/` | Automated tests; not published to Netlify |
| `server/` | Same-Wi-Fi HTTP/Socket.IO server and online screens |
| `tools/serve.py` | Local server with clean-route support |
| `docs/` | Current play, development, and validation guides |
| `GLOSSARY.md` | Poker and game terms |
| `.scratch/` | Historical plans, experiments, and research |

The Godot Android rewrite stays on `codex/godot-android`. This website cleanup does not merge or change it. Historical plans may describe superseded behavior; current guides describe this branch. Production changes only after an approved merge/push to `main` and a successful Netlify deployment.

## Deployment

Netlify publishes `web/` with no build command or environment variables. `netlify.toml` defines old-link redirection, missing-asset handling, and the app route fallback. Tests and guides remain in GitHub rather than the public site. See [deployment steps](docs/development.md#deploy-on-netlify).

## References and license

The calculator idea drew from [PokerCoaching](https://pokercoaching.com/odds-calculator/) and the [poker.net demo](https://poker-calculator.johnbelthoff.com/). Pocket Poker uses its own JavaScript evaluator; it does not embed [poker.net](https://github.com/JBelthoff/poker.net). Earlier [rules research](.scratch/pass-and-play/research/continuing-game-rules.md) remains in the repository.

Project code and original documentation use the [MIT License](LICENSE). Inter uses the [SIL Open Font License](web/fonts/Inter-LICENSE.txt). GT Maru is not bundled.

The research screenshot `.scratch/mobile-calculator/research/pokernet-demo-river.png` depicts third-party content and is not covered by this project's MIT grant. External projects, names, and materials retain their original rights.

### Interface consistency

Simulation keeps betting controls below a scrollable table, with the board visible during play. Player details start closed, and action confirmations name the decision and chip amount. Settings shows 10/T and hold/tap choices directly. The Equity card picker keeps its Close button visible while cards scroll. Both themes use the same heading scale. Solid 5 px action borders make betting status visible. Folded players become compact gray markers with their name and chips, preserving clockwise seating; reduced motion skips the brief shrink.
