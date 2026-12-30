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

Everything the players have won is in `data/`: `p1.json`, `p2.json` and `p3.json`, each made the first time that player plays. They aren't in git, so **copy that folder somewhere safe now and then**. The server also keeps a spare copy of each beside it, made each time it starts (`p1.json.bak`). To go back to one, stop the game, rename `p1.json.bak` to `p1.json`, and start again. Do it before the next restart, because every start replaces the spare copy.

"Start the whole game again", on the start screen, clears one player or everybody. It keeps the old game first, as `p1.before-starting-over-<date and time>.json`, and nothing ever replaces that one. To bring it back, stop the game, rename it to `p1.json`, and start again.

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
