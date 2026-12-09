# Casino Night

Roulette, blackjack, Texas hold'em and backgammon that run in the browser, styled like the [Cribbage Counter](https://github.com/thegrogster/cribbage-counter). It's plain HTML, CSS and JavaScript with no dependencies and no build step. Everything runs on your machine. There's no server and no real money.

Open `index.html` for the lobby, or go straight to a game.

## The games

**Roulette** (`roulette.html`)
- European (single 0) or American (0 and 00) wheel, with an animated wheel and ball.
- Every standard bet. Click a number for straight-up, a line for a split, a corner for four numbers, the bottom edge of a column for a street, or between two columns for a six-line. You can also bet dozens, columns, red/black, odd/even and high/low.
- Winning bets stay on the table. Undo, Clear and Rebet work like you'd expect. Right-click a bet to take it back.

**Blackjack** (`blackjack.html`)
- Six-deck shoe, reshuffled when a quarter is left. The dealer stands on soft 17 and blackjack pays 3:2.
- You can double on any two cards (also after a split) and split up to four hands. Split aces get one card each. There's no insurance or surrender.
- Optional basic-strategy hints highlight the correct play.
- Optional Hi-Lo card counter shows the running count and the true count.
- Keys: `H` hit, `S` stand, `D` double, `P` split, `Enter` deal.

**Texas Hold'em** (`holdem.html`)
- No-limit against one to five computer players. Each has a style: Rock, Shark, Maniac, Calling station or Regular.
- Blinds: 1/2, 5/10, 25/50 or 100/200. Side pots, split pots and all-in run-outs are handled.
- Shows your hand and an estimated win chance (a Monte Carlo simulation), plus the pot odds you need to call.
- Keys: `F` fold, `C` check/call, `R` raise, `Enter` deal the next hand.

**Backgammon** (`backgammon.html`, engine in `bg-engine.js`)
- Play the computer on Easy, Medium or Hard. Hard looks one roll ahead; in self-play it beats Medium about two games in three and Easy about nine in ten.
- Click a checker to see every spot it can reach. Moves that use both dice happen in one click. Undo works until you press Done.
- **Coach (tutorial mode)**, switchable on and off during play:
  - It explains the plan for the position.
  - It shows the best move with arrows and says why (hits, points made, risk counted in rolls out of 36, the race).
  - It follows you move by move, and grades your move before you confirm it.
- Optional play-money stakes: a gammon pays ×2 and a backgammon ×3. There's no doubling cube.
- Keys: `Space` roll, `Enter` done, `U` undo, `Esc` deselect.

## Bankroll

All games share one play-money bankroll that starts at $1,000. It's saved in your browser's local storage. If you go broke, **Refill** appears in the header, and the lobby has a reset button.

## Fairness

Cards and roulette spins use the browser's cryptographic random number generator (`crypto.getRandomValues`). Nothing is rigged in either direction.
