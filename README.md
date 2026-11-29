# DUNE DERBY

A retro pixel-art camel racing and betting game, with bots that compute the odds of every move.

**Play it:** https://dune-derby.web.app, or download [`dist/index.html`](dist/index.html) and open it in a browser (it works offline).

![DUNE DERBY mid-race: the board, a bot's proposed move with every option it considered, and the live odds](docs/screenshot.png)

## How to play

Five racing camels run around a 16-space track, and two crazy camels run the other way. Camels that land on the same space stack up, and a moving camel carries every camel on top of it. On your turn you do one of four things:

- **Leg bet:** take the top ticket of a colour (5, 3, 2, 2 EP), betting that camel will lead when the leg ends.
- **Roll the pyramid:** reveal one die, move that camel, and earn +1 EP. A leg ends after five dice.
- **Spectator tile:** place a +1 (cheer) or −1 (boo) tile. You earn 1 EP each time a camel lands on it.
- **Race bet:** secretly bet on the overall winner or loser. Earlier correct bets pay more (8/5/3/2/1 EP); wrong bets cost 1 EP.

The race ends as soon as a camel crosses the finish line. The richest player wins.

Seats can be bots or humans (2–5 players). A bot shows its proposed move, the reasoning behind it, and every other option it considered. You can approve the move (Enter), click another option to override it, or let the bots run on **Auto bots**.

## How the bots think

- **Leg odds are exact.** The bot enumerates every remaining die order and value (up to 320,760 outcomes at the start of a leg, in about 30 ms).
- **Race odds are simulated.** 20,000 random races give the chances of each camel winning or finishing last.
- **Moves are scored by expected money.** Each bot plays to maximise its own expected money minus the average of the other players'. Two corrections: a race-bet card still in hand keeps some value, and any ticket worth more than the +1 for rolling is assumed to be grabbed by the next players in turn.
- **Levels:** L1 looks one move ahead, L2 also predicts the next player's answer, L3 looks one move further.

Bots only use public information: they never see other players' secret race bets.

## Development

Plain JavaScript with no dependencies. Node.js is only needed for the build and the tests.

```sh
node tools/build.js           # bundle web/ into dist/index.html
node --test tests/*.test.js   # rules, exact-vs-simulated odds, parity with the Python prototype
firebase deploy --only hosting
```

| Path | Contents |
|---|---|
| `web/rules.js` | game rules, no DOM |
| `web/engine.js` | odds and bot decisions |
| `web/sprites.js` | pixel art and pixel font, drawn in code |
| `web/ui.js`, `web/index.html`, `web/style.css` | the interface (open `web/index.html` directly while developing) |
| `dist/index.html` | single-file build: what is deployed and what you download to play offline |
| `tests/` | Node test suite; `python_parity.py` replays moves with the Python prototype |
| `legacy/` | the original Python prototype and an unfinished C++ port |

## Credits

An unofficial fan project, inspired by the mechanics of the board game *Camel Up* by Steffen Bogen. It is not affiliated with or endorsed by its publishers. The name, artwork and code here are original.
