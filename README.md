# Pocket Poker

Play Texas Hold’em with **2–10 friends on one phone**. Pass the phone for private turns, save a game between hands, or practice with every card face up. The [public site](https://pocket-poker.netlify.app/) needs no account. Friends on the same Wi-Fi can also use separate devices with the [local room server](#same-wi-fi-multiplayer).

[Play Pocket Poker](https://pocket-poker.netlify.app/) · [Play guide](docs/play-guide.md) · [Development and deployment](docs/development.md)

![Pocket Poker for 2–10 players. A heart-marked phone rises from a green pocket between two playing cards.](web/brand/share.png)

## Play and study

**New game and Simulation start with two players.** Use **+** or the player count menu for up to ten. If you already have a setup in progress, refreshing the same tab keeps your choices.

### Pass & Play

1. Choose **Play together** or **Continue game**. For a new game, choose a starting stack of 100, 300, 500, 700 or 1,000 chips.
2. Drag the dots beside a name to change seats, or select **Shuffle seats** and review the draw. Seat 1 deals first.
3. Pass the phone to the named player. Tap **Ready**, then hold **Peek** to see your cards. Open **Hand details** for your best five and slide up while holding Peek to read about draws. Release to hide both your cards and the explanation.
4. Choose and confirm your action. The next player receives the phone with the cards hidden.
5. At showdown, see who won and why. Choose **Review hand** for each player’s chip change and the next dealer, or **Next hand** to keep playing.

**Casual** keeps the blinds at 1/2 and lets you add chips or players between hands. **Tournament** doubles the blinds every 5, 10 or 15 minutes. When betting is finished against all-in players, everyone still in the hand can vote to run the remaining board once, twice or three times. The lowest vote wins.

### Study

- **Learn to play** guides you through seven hands and decisions. Start with your first hand or jump to betting, ties, side pots or multiple boards. Completed lessons are marked on this browser.
- **Hand rankings** shows examples from royal flush down to high card. Tap a hand to see how ties are decided.
- **Simulation** lets you see every hand, control every seat and replay the same deck. Each deal starts with 20 chips per player and 1/2 blinds. Use **Study tools** to step through individual cards or follow a guided deal at the table.
- **Equity calculator** compares each hand’s share of the pot. Enter two cards per player and an optional board. Tap the remaining card count to jump to the next empty slot. The calculator samples 20,000 possible boards before the flop and checks every remaining board after it.

Equity bars include split pots. An ≈ marks an estimate. Simulation and public all-in hands show separate bars for each board. Actual chip awards can differ when there are side pots.

## Pocket Poker on a phone

| Home | Study |
| --- | --- |
| <img src="docs/images/home-screen.png" width="280" alt="Home with the phone and playing cards above Play together, Study, and Settings"> | <img src="docs/images/study-screen.png" width="280" alt="Study groups Learn to play and Hand rankings above Simulation and the Equity calculator"> |

| New game | Hand rankings |
| --- | --- |
| <img src="docs/images/setup-screen.png" width="280" alt="Two-player setup with draggable names, a Shuffle seats option and 100 starting chips"> | <img src="docs/images/rankings-screen.png" width="280" alt="Five-card examples with the royal flush explanation expanded"> |

| Shuffle | Private turn |
| --- | --- |
| <img src="docs/images/shuffle-screen.png" width="280" alt="Two green and gold card stacks interleave over the blurred table"> | <img src="docs/images/turn-screen.png" width="280" alt="Player 1 has two face-down cards beside Hold to peek and needs one chip to call"> |

| Hand details | Sound settings |
| --- | --- |
| <img src="docs/images/hand-details.png" width="280" alt="Player 2 peeks at pocket kings. Hand details groups both kings and the three kickers above the betting controls."> | <img src="docs/images/sound-settings.png" width="280" alt="Play settings with volume at 100%, Test deal and Card selected alongside Chip and Table"> |

| Learn to play | Guided practice |
| --- | --- |
| <img src="docs/images/lessons-screen.png" width="280" alt="Seven lessons grouped under Basics, Betting and Showdown"> | <img src="docs/images/practice-screen.png" width="280" alt="The first lesson shows how two jacks make a pair and highlights Check on the flop"> |

| Simulation | Equity calculator |
| --- | --- |
| <img src="docs/images/simulation-screen.png" width="280" alt="Two-player Simulation comparing ace-queen suited and pocket kings on the flop"> | <img src="docs/images/equity-screen.png" width="280" alt="Equity calculator comparing two hands on the flop"> |

Both screens show the same flop. Simulation has already burned one card, leaving 946 possible turn and river combinations. The calculator knows only the seven visible cards, so it checks 990 combinations. That’s why the percentages differ.

### One eight-player Pass & Play hand

Two players fold before the flop. Follow the six remaining players through the turn and see how the last card gives Player 7 four eights. Folded cards stay hidden.

| Preflop | Flop |
| --- | --- |
| <img src="docs/images/eight-player-preflop.png" width="280" alt="Eight seats after preflop betting, ready to deal the flop"> | <img src="docs/images/eight-player-flop.png" width="280" alt="The same eight-player table after flop betting, with three community cards"> |

| Turn | Showdown |
| --- | --- |
| <img src="docs/images/eight-player-turn.png" width="280" alt="Four community cards and two folded players at the turn"> | <img src="docs/images/eight-player-showdown.png" width="280" alt="Player 7 wins 156 chips with four eights at showdown"> |

Player 7 contributed 26 chips and collected 156, gaining **130 chips**. Review hand shows the same result alongside everyone else’s stacks.

| Winner | Hand recap |
| --- | --- |
| <img src="docs/images/eight-player-winner.png" width="280" alt="Player 7 wins with four eights and goes from 100 to 230 chips"> | <img src="docs/images/eight-player-recap.png" width="280" alt="Changes in chips for all eight seats and the next dealer"> |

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

Each public link opens a screen. Your cards and saved game stay on your device. Online invitations include a room code and require the laptop server. Opening `/play` resumes a valid local save with private cards concealed; without one it opens setup. Study entries survive screen changes in the same visit but reset on reload. The former `/dealing-prototype.html` entry redirects to `/`.

## Settings

Open the gear beside **Study** on Home or in the header during a game. Changes apply immediately and stay in this browser.

- **Play** lets you mute the game, adjust the volume or tap **Card**, **Chip** or **Table** to hear and select a button sound. Sound starts on at 100% with **Card** selected. **Test deal** plays a shuffle, a dealt card and a chip. Peek and votes stay silent. [Recording credits](docs/sound-credits.md)
- **Play** also controls hand guidance, how you reveal cards, reduced motion and dealing speed (0.5× to 4×). Changing the speed keeps the pauses before each street. Changing hand guidance or Peek during a game affects everyone at that table. Elsewhere, those choices set defaults for new games.
- **Display** switches between light and dark mode, four-color and red-and-black suits, and 10 or T for tens. You can also hide position labels or put quotes around chip amounts.
- **Table** opens first in Pass & Play. Manage players here or choose **Save & Leave**. Opening Settings hides private cards. Close the panel to return to the same turn, then Peek again.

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
npx playwright install chromium
npm run test:browser
```

Use Node.js 26+ and Python 3. The tests cover poker rules, saves, privacy, equity, navigation, real multiplayer requests, and local routing. See [validation](docs/validation.md) for browser and phone checks.

| Path | Purpose |
| --- | --- |
| `web/index.html` | App entry and static screen/dialog markup |
| `web/scripts/` | Poker rules, sessions, screens, routes, equity, and motion |
| `web/brand/card-back.svg` | Shared card back for the shuffle, deck, seats and private hands |
| `web/sounds/crisp.wav` | Recorded game sounds and winning notes |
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
