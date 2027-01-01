# Build and Fight

You build a car out of parts, drive it into trouble, and shoot your way out. Then you find a better part and do it again. It's for one, two or three players, each on their own iPad or iPhone, on the same Wi-Fi as a Mac that runs the game.

There are twelve stops on the map. Eleven are levels full of robots. The twelfth is Clankosaurus, a robot dinosaur who does not want visitors.

## Play it

You need a Mac with [Node](https://nodejs.org) 22 or newer.

```
npm install        # the first time only
npm run play
```

It prints an address and a QR code. Open either on an iPad or iPhone, turn it sideways, and pick a player. To play together, one taps **Play together** and **New game**, and the others scan the code on their screen or type its four letters. A third player can join at any time: the garage goes on showing the code.

After changing anything, or downloading a newer version, stop it (Ctrl+C), run `npm run play` again and refresh the iPads.

## The saves

Everybody who plays has a name. Pick yours from the list on the start screen, or choose "New player" at the bottom of it. The pencil beside the list changes a name or a favourite colour, or deletes a player. There can be twenty players, and any three of them can be in a game together. One player can only play on one device at a time.

Every player also picks how hard the robots are: Easy, Medium or Hard. The button on the map changes it, and the next level you start uses it. Nothing you've found is lost, and the prizes are the same on all three. In a game together, everybody plays at the easiest setting among them. Friends make it harder, not easier: the robots are tougher and hit harder for each player who joins. All the numbers are in `shared/sim/strength.ts`.

Everything the players have won is in `data/`, one small file each. The first three are `p1.json`, `p2.json` and `p3.json`; everyone since has a longer, random name, and the player's own name is inside. They aren't in git, so **copy that folder somewhere safe now and then**. The server also keeps a spare copy of each beside it, made each time it starts (`p1.json.bak`). To go back to one, stop the game, rename `p1.json.bak` to `p1.json`, and start again. Do it before the next restart, because every start replaces the spare copy.

It also copies everybody's save once a day into `data/copies/`, in a folder with the date as its name, and keeps the newest thirty. To bring one back, stop the game first:

```
npm run bring-back                       # which days there are, and who is in each
npm run bring-back -- 2027-01-31 Sam     # one player, as they were that day
npm run bring-back -- 2027-01-31         # everybody
```

What they had until then is kept beside it, as `p1.before-bringing-back-<date and time>.json`, so choosing the wrong day does no harm. These copies are on the same disk as the saves, so they're no help if the computer itself is lost.

Stop the game with Ctrl+C, once. It finishes what it's saving first, which you won't notice. Pressing it again stops it at once.

Three more kinds of copy are never replaced:

- `before-named-players/` has the saves as they were before players had names.
- `p1.before-starting-over-<date and time>.json` is the old game, kept when somebody uses "Start the whole game again".
- `p1.deleted-<date and time>.json` is a deleted player.

To bring one of these back, stop the game, copy it to `p1.json` (or whatever its name starts with), and start again.

`data/fights.jsonl` has a line for every fight at a fence: how long it took and how much it hurt. That's how we find out which ones are too easy.

## Handy addresses

Add these to the end of the game's address:

| Address | What it's for |
|---|---|
| `/releases` | What's new in each version |
| `/?gallery=sounds` | Listen to every sound. To use your own, see [sounds/README.md](sounds/README.md) |
| `/?gallery=robots` | Every robot, in every mood |
| `/?gallery=boss` | Clankosaurus, doing everything he does |
| `/?debug=1` | Sliders for the driving numbers, and a frame counter |

## Work on it

```
npm run dev          # reloads as you edit
npm run test:quick   # as you go
npm test             # every unit test, before you commit
npm run test:e2e     # the real game in Safari's engine, before you call it done
npm run typecheck
npm run lint
```

The slow unit tests are slow for a reason: they drive whole levels, with real builds, to check that nobody can win by holding down one button.

Never test against the players' real saves. `DATA_DIR=/tmp/somewhere PORT=8090 npm start` runs a second copy of the last build with its own.

## Where things are

| Folder | What's in it |
|---|---|
| `shared/` | The game itself: parts, rules, levels and the simulation. No screens, so tests can run it alone |
| `client/` | What you see, touch and hear |
| `server/` | Hands out the pages, keeps the saves, and passes messages between the players |
| `art/` | The drawings, unpacked from the design by `tools/` |
| `sounds/` | Your recordings, if you make any |
| `tests/` | `unit` and `e2e` |

One idea explains most of the code. The simulation in `shared/sim` never draws, speaks or makes a noise. It takes the buttons being held, moves the world on by a sixtieth of a second, and says what happened: *a shell landed here, that robot woke up*. Everything on screen is an answer to one of those events. `ExploreRun.step` is the place to start reading, and `DriveScreen` is where its events arrive.

Difficulty and feel are numbers, kept together in `shared/tuning.ts` and in the `const` blocks at the top of each file in `shared/sim`. Change one and the balance tests will tell you who can no longer finish a level.

## Read more

- [SPEC.md](SPEC.md): what the first version set out to be, and what has changed since
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md): what's left to build, and the decisions so far
- [.claude/DEVELOPER_LOGS.md](.claude/DEVELOPER_LOGS.md): the story of how it was built, traps included
