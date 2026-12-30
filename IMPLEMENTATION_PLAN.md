# Build and Fight — Implementation Plan

> Source of truth: `SPEC.md`. Visual reference: `design/Build and Fight design.html`.
> Where they disagree, the spec wins. This file is deleted when v1 is done.

---

## What the design file actually contains

The spec talks about an `art/` folder with SVGs and a `mounts.json`, and a `reference/`
folder of screenshots. Neither exists. Instead, everything is packed (twice, gzip +
base64) inside the single design HTML. Unpacked, each of the three screens holds:

| Found in the design | Becomes |
|---|---|
| `<symbol>`s: wheel, cabin, engine, cannon, booster, wing, armour, drill, shield, spring, propeller, magnet, chassis (buggy), flyer (helicopter) | `art/parts/*.svg` (keep `currentColor`; inline the shared `shade` / `steel` / `dark` / `gold` / `glass` / `tyre` gradients into each file) |
| `SOCKETS`, `SIZE`, `ANCHOR` in the garage prototype script | `art/mounts.json` (positions in chassis art units, 160 = 1 m) |
| Inline boss shapes in the boss screen | `art/world/boss.svg`, split into `tail`, `spikes`, `legBack`, `body`, `legFront`, `arm`, `jaw`, `head`, `eye`, `core` groups |
| Sky, hills, trees, clouds, sun, ground, open chest + light beam, volcano | `art/world/*.svg` |
| Nunito (latin, woff2) | `client/fonts/` (Lilita One is **not** embedded and must be downloaded once, OFL) |
| The three rendered screens | `reference/1-garage.png`, `2-explore.png`, `3-boss.png` |

**Mount data from the design** (chassis is 640 × 340 art units = 4.0 × 2.1 m):

```
deck  [172,186] top     mid [312,180] top     hood [452,200] top
roof  [318, 72] top     nose [552,226] nose   rear [ 82,214] rear
rw    [170,268] axle    fw  [462,268] axle
```

Top parts are centred on x and sit on y (cannon anchors at x+56, wing at x+88); nose
parts hang right of x; rear parts hang left; all are vertically centred except top ones.
The design pins the roof to the `mid` cabin; the spec lets the cabin move, so the roof
is stored **relative to the cabin**: cabin top-left + (94, 8).

**Design vs spec, resolved in favour of the spec**
- Tray shows 10 parts ("x of 10 found"), not 12. No propeller, magnet or helicopter.
- Both players drive buggies (orange `#ff7a1a`, blue `#3d8bff`).
- Found-a-part card uses "Keep driving" / "Fit it now", not "Find the boss".
- Explore screen gains a small garage button (the design only shows one on the boss screen).
- Each axle needs a second slot for the spring; the design has one slot per mount.
- The chest art is only drawn open, the boss core is only drawn open, so a closed chest and the boss shutter need drawing.

---

## Architecture in one page

```
client/   screens (HTML), render (Pixi), game loop, input, audio, net
shared/   parts, mounts, rules, level data, boss sim, tuning, names, protocol
server/   static files, ws rooms, profile store
art/      SVGs + mounts.json (extracted from the design)
tools/    extract-design.ts, (later) level preview helpers
tests/    vitest (rules, physics, server) and playwright (two-player)
data/     saved profiles (git-ignored)
```

Three ideas carry the whole build:

1. **Physics lives in `shared/`, not `client/`.** The Planck world, the vehicle builder
   and the boss state machine never import Pixi or the DOM. That lets Vitest drive a
   car up a 25° slope with no screen, and later lets either device run the boss.
2. **Intents and world state are separate from day one.** The local player emits
   events (`openChest`, `hitBoss`, `rockSmashed`, `move`); the world applies them.
   Solo play is a room with one player, so the two-player version is the same code
   with a second sender, not a rewrite.
3. **The server owns saves; the browser only caches.** Profiles are JSON files written
   to a temp file and renamed. Chest and build changes go to the server first;
   `localStorage` is a fallback for a fast first paint, never the real copy.

---

## Milestone 0: Foundations

## Stage 1: Project scaffold and device shell
Goal: An empty, landscape-only game page served from the Mac and opened on the iPad.
- `.gitignore` (`data/`, `dist/`, `node_modules/`) ready for the repo supplied later, TypeScript strict, Vite, Vitest, ESLint + Prettier.
- Folder layout above. `npm run dev`, `npm run play`, `npm test`, `npm run test:e2e`.
- `server/` serves `dist/` and a `ws` endpoint on one port, binds to `0.0.0.0`, prints LAN IP, `<mac>.local` address and a terminal QR code.
- Device shell: viewport meta, safe-area padding, no pinch/double-tap zoom, no selection, no bounce, "turn me sideways" overlay in portrait, pause on `visibilitychange`.
- Fonts bundled locally (Nunito from the design, Lilita One downloaded once).
Success Criteria:
- `npm run play` prints three ways to connect; iPad Safari opens the page over Wi-Fi.
- Rotating to portrait shows the overlay; pinching does nothing.
- `npm test` runs (a trivial test) and lint is clean.
Status: Complete (iPad hand-check still to do)

## Stage 2: Extract the art
Goal: `art/` and `reference/` exist exactly as the spec assumes.
- `tools/extract-design.ts` unpacks the design HTML and writes part SVGs, world SVGs, the split boss SVG, `mounts.json` and reference PNGs. Re-runnable; output is committed.
- Draw the closed chest and the boss shutter in matching style.
Success Criteria:
- Test: every part in `shared/parts.ts` has an SVG and a `mounts.json` size entry; every mount in the spec's table exists.
- Test: each part SVG contains `currentColor` and no external references.
- A throwaway page renders all parts in orange and blue side by side and matches the design.
Status: Complete

---

## Milestone 1: Drive

## Stage 3: Headless vehicle physics
Goal: A Planck buggy that meets the spec's numbers without any rendering.
- `shared/tuning.ts` with every number from spec §5 (gravity, step, torque, suspension, grip, booster, hop).
- `shared/sim/vehicle.ts`: build chassis + part bodies from a build and `mounts.json` (mass and centre of mass from part positions), wheel joints with motors and springs, one collision group per car, cars don't collide with each other.
- Behaviours: motors off while boosting; air tilt from left/right; gentle in-air levelling (stronger with a wing); self-righting after 2 s upside down and nearly still.
Notes from building it: in the air, left/right lean the car towards ±35° instead of spinning it, so holding "right" through a jump can't flip it. The booster gap became 17 m in Stage 8, not 13 m (see `shared/level/features.ts`).
Success Criteria (Vitest, fixed 1/60 step):
- Top speed on flat ≈ 14 m/s (±1).
- Cabin + 2 wheels, no engine, climbs a 25° slope.
- From a 20° ramp: ~10 m without booster, ≥ 15 m with booster.
- Upside-down car is upright within 3 s.
- Adding an engine measurably raises climb speed.
Status: Complete

## Stage 4: Render it and drive it on the iPad
Goal: Milestone 1 playable on a short hilly test track.
- Pixi app at `min(devicePixelRatio, 2)`, camera scaled to screen height, fixed-step physics with render interpolation.
- Part textures: load SVG, swap `currentColor`, rasterise at 3x; wheels spin, suspension visibly squashes, body tilts.
- HTML controls: left, right, Boost; multi-touch (hold drive + boost together).
- `?debug=1` slider panel bound live to `tuning.ts`.
Success Criteria:
- All Milestone 1 "done when" items, checked on a real iPad.
- 60 fps on iPad with the debug overlay's fps counter.
Status: Complete (iPad hand-check still to do)

---

## Milestone 2: Garage

## Stage 5: Build rules
Goal: All fitting rules as pure, tested functions in `shared/rules/build.ts`.
- `mountsFor(part, build)`, `fit`, `remove`, `swap`, `canLeaveGarage(build) → {ok} | {missing: mount, message}`.
- One cabin (fitting elsewhere moves it), roof exists only with a cabin and moves with it, removing the cabin removes the roof part, spring only on an axle with a wheel, one spring per axle.
- `stats(build)` for the speed / firepower / toughness bars, derived from tuning, not hand-picked.
Success Criteria:
- Table-driven test: every part × every mount matches spec §5 exactly.
- Tests for each rule above, including removing a wheel that has a spring.
Status: Complete

## Stage 6: Profiles, protocol, persistence
Goal: The server saves each player's name, colour, collection and last build.
- `shared/protocol.ts`: message types from spec §9 plus runtime validation (reject anything malformed, log it).
- `server/profiles.ts`: one JSON per player in `data/`, write-temp-then-rename, load on boot, default profile for new players.
- Client net layer with automatic reconnect; sends `build` on change; caches last profile locally.
Success Criteria:
- Tests: atomic write survives a simulated crash mid-write; invalid messages are rejected without crashing the server.
- Close Safari, reopen: the build is still there. Restart the server: still there.
Status: Complete

## Stage 7: Garage screen
Goal: The garage from `reference/1-garage.png`, driving exactly what was built.
- Vehicle panel, parts tray (10 parts, unfound faded), stats bars, big yellow button, "Start again".
- Tap a part → only valid mounts glow; tap a mount to fit. Drag-and-drop too. Yellow plus = empty, dark plus = swap, minus = remove.
- Missing cabin or wheel: that mount pulses and the button says what to add.
- iPhone layout: tray becomes one sideways-scrolling row. Buttons ≥ 64 px iPad / 48 px iPhone. Keyboard and screen-reader labels (the design already has good ones: "Fit the cannon to the bonnet").
- Entrance, hover/focus, fit "clunk" animations; sound hooks.
Success Criteria:
- All Milestone 2 "done when" items.
- Engine on vs off is obvious on the same hill.
- Checked at 1194 × 834 and 844 × 390.
Status: Complete (iPad hand-check still to do)

---

## Milestone 3: Explore

## Stage 8: Green Hills as data
Goal: The full 200 m level, built from data, that can never trap a player.
- `shared/level/greenHills.ts`: ground points, objects (rocks, chests, gate), checkpoints at 0 / 60 / 95 / 160 m, the lower road under the gap, the cave side path and its 1 m step.
- Wreck: car pops apart, respawns at last checkpoint after 3 s, nothing lost.
Success Criteria (Vitest):
- No ground segment is steeper than 25°.
- Headless car clears the 13 m gap with booster, falls short without, and the lower road leads back to the main path.
- A starter build with no drill and no spring can drive from 0 m to the boss gate.
- A starter car reaches every chest in the way spec §7 describes.
Status: Complete
Notes from building it: the gap is 17 m (at full speed 14 m was cleared without the booster). The cave is layered under the road: drill the rocks, drop in, hop a 1 m step (its top corner bevelled 0.5 m), drop into the exit pit. Hop is 6 m/s, not 5: at 5 the step only worked from one exact spot. Checkpoints sit at 0 / 57 / ~110 / ~176 m, where they're on solid ground. A "Stuck? Back to the flag" button appears after 5 s of pushing without moving, so a driller with no spring is never trapped in the cave.

## Stage 9: Chests and collections
Goal: Chest rules (spec §7) implemented and tested harder than anything else.
- `shared/rules/collection.ts`: pure `openChest(collection, chestId)`; server applies it, saves immediately, replies `collection` to that player only, `foundSomething` to the other.
- Found-a-part moment: chest opens, light pours, part spins with its name, "Keep driving" / "Fit it now".
- Tray lights up found parts.
Success Criteria:
- Tests: opening twice gives one part; Player 1 opening changes nothing for Player 2; collections carry between solo and together.
- Found parts survive a server restart and an iPad restart.
Status: Complete
Notes from building it: the server side was already done in Stage 2. A car touches a chest when its centre is within 2.4 m sideways and between level with the chest's base and 2.5 m above it, so the cave chest needs the hop and the lower road can't reach the arch chest. The drive resumes from the last checkpoint after a trip to the garage. Found parts surviving a server restart is covered by the server-profiles tests plus an e2e test across two fresh browsers; the iPad-restart check is still a hand check.

## Stage 10: Explore HUD and feel
Goal: The explore screen from `reference/2-explore.png`, feeling alive.
- Health panel(s), drive buttons, action buttons only for fitted parts (Boost / Fire / Hop), drill is automatic, small garage button.
- Cracked rocks smashed by drill contact. Hop from springs.
- Effects: exhaust puffs, boost flames, wheel dust, drill sparks, screen shake on big hits; shake and flashes off under Reduce Motion.
- Audio: unlocked on first tap; engine pitch follows speed; a sound for every action.
Success Criteria:
- All Milestone 3 "done when" items.
- One full run takes 2–3 minutes on the iPad at 60 fps.
Status: In Progress. Done: the explore screen's panels and buttons, smashing rocks with the drill, hopping on springs, and dust on sand. Not done: exhaust puffs, boost flames, drill sparks, screen shake, and all audio.

---

## Milestone 4: Fighting

Added 2026-12-28 (decision 7): robots in three sizes along the level, fought with
the cannon (and the drill), before the boss. Robots and the boss are deterministic
state machines in `shared/`, fed `hit` events, so the same code runs solo, on the
host, and in headless tests.

**Starting numbers** (to tune on the iPad)

| | Scrapper (small) | Bolter (medium) | Crusher (large) |
|---|---|---|---|
| Size | ~0.8 m, on wheels | ~1.6 m, two legs | ~3 m, armoured |
| Health | 20 (2 shots) | 50 (5 shots) | 120 (12 shots) |
| Wakes up | you come within 12 m | within 14 m | within 12 m |
| Attack | rolls at you and bumps: 8 damage, knock-back, 1 s between bumps | 0.8 s glow, then a slow bolt along the ground: 12 damage; hop or a front shield blocks it | lifts a foot for 1.5 s, then a 4 m shockwave: 20 damage; back away or hop |
| Blocks the road | no | no | yes, until destroyed |
| Drops | bolts; 25% chance of a health pickup (+25) | bolts; 35% chance | bolts; always a health pickup |

- Cannon shell: 10 damage to robots (boss shield 2, boss core 10, from the spec).
- Drill: 40 damage a second on contact with any robot.
- Ramming does nothing, so the cannon and drill are what count.
- Destroyed robots stay destroyed for the rest of the run, even if you're wrecked. Damage on a living robot stays too. Start again brings them all back.
- No robot may wake up within sight of a checkpoint, so nobody respawns into a fight.

## Stage 11: Health and the cannon
Goal: The player side of fighting.
- Player health 100. It recovers slowly after 5 s without a hit. Armour takes 40% off damage. The shield takes 25% off and blocks scrap and bolts from the front.
- Health 0 wrecks the car: back at the last flag in 3 s, at full health (the wreck already exists).
- Cannon: a Fire button appears when a cannon is fitted. One shell every 0.6 s for each cannon. It aims itself at the nearest target within 35° of straight ahead, and fires straight ahead if there's none. Shells are sensors that fly fast with a little drop and stop at the ground.
- Health panel at top left (both players when together), as in `reference/2-explore.png`.
- Practice targets in tests only.
Success Criteria:
- Vitest: damage maths, armour and shield sums, regen timing, auto-aim cone, fire rate with one and two cannons, shells stopped by the ground.
- Playwright: Fire appears only with a cannon fitted; holding Drive and Fire together works.
Status: Complete. Notes: the first shell leaves the moment Fire is pressed. Shells are moving points checked along their whole path (ray cast for ground and rocks, segment-circle for targets), not physics bodies. Two cannons take turns. `ExploreRun.hurt()` and `targets` are ready for the robots. The partner's shells aren't drawn yet (Stage 18).

## Stage 12: Robots (simulation)
Goal: The three robots as state machines, placed in level data.
- `shared/sim/robots/`: asleep → awake → attacking (with a warning) → destroyed. Inputs are `hit(robotId, damage)`. Outputs are attacks, drops and events.
- Level data gains `robots: { id, kind, x }`. Green Hills gets about 4 Scrappers, 2 Bolters and one Crusher on the road before the boss checkpoint, placed so none wakes near a flag.
- Health pickups: touching one heals 25.
Success Criteria (headless, like the other physics tests):
- A robot-driver bot with the starter build drives Green Hills from start to gate, shooting, and arrives alive more often than not.
- Without destroying the Crusher, no car gets past it.
- Every attack has a warning of at least 0.8 s, and hopping clears a bolt and a shockwave.
- Destroyed robots stay destroyed after a wreck, and Start again restores them.
Status: Complete. Robots live in `shared/sim/robots.ts` and their numbers in `robotKinds.ts`. Placeholder shapes are in `client/src/render/robotView.ts`. In two-player each device runs its own robots until Stage 18. One rule was added during play-testing: a robot you have driven past gives up, because the cannon only points forward.

## Stage 13a: The guide's robots (simulation)
Goal: Green Hills fights the robots from the design canvas's Robot guide, in place of the Scrapper, Bolter and Crusher (decision 8).
Each robot shows what it's about to do, and its weak spot glows red ("Aim for anything that glows red").
Sizes come from the guide's 2 m lines (about 42 px per metre).

| Robot | Size | Health | What it does | How to beat it |
|---|---|---|---|---|
| Zipbug | small, 1 m | 10 | Swarms of 3 zoom at the car. One that reaches a slow or stopped car bites (5). | Drive over it faster than 2 m/s, or shoot it (one shell) |
| Buzzbolt | small, 1.3 m, flies 2.5 m up | 20 | Hovers ahead of the car, glows for 0.8 s, then drops a bolt straight down (10). A red spot marks where it lands. | Shoot it, or hop or jump into it |
| Boingo | medium, 1.6 m | 40 | Crouches for 0.8 s, leaps 3 m up towards the car and squashes (15). It can't be hurt in the air. After landing it's dizzy for 1.5 s, with its eyes glowing red. | Drive under it while it's up, then hit it when it lands |
| Rumbleball | medium, 1.8 m | 60 | Spins in place for 1 s, then rams at 10 m/s (15, plus a big shove). Shells bounce off while it rolls. If it misses and hits a wall, it's stunned for 2.5 s and takes double damage. | Hop over it so it hits a wall |
| Blockhead | medium, 2.6 m | 100 | Rolls slowly behind a big shield that faces the car and blocks shells from the front. It fires a bolt every 3 s (12). | Shoot down at it from above (the shield doesn't cover the top), or drill it |
| Snapjaw | mini boss, 4.8 × 3 m | 200 | Guards the gate as a solid block. Its claws open for 1 s, then grab a car within reach and shake it (6 a second). | Wiggle free (swap left and right 6 times), or the other player shoots the claw. Its red body target takes the damage |

- The rules from Stage 12 stay: robots wake when close, and give up once you're past (Blockhead included: you beat it from above, not from behind). Damage stays when you're wrecked, robots come back on Start again, and drops are steady.
- The big bosses (Stingbot, Mammotron, Mega Clankosaurus) wait for their own levels.
- Green Hills placements: a Zipbug swarm near the start, a Buzzbolt on the hill, a Boingo on the run-up, a Rumbleball with a wall behind where you hop, a Blockhead below a lip you can shoot down from, a second Zipbug swarm, and Snapjaw at the gate. None is in reach of a flag.

Success Criteria (headless):
- One test per robot for its attack, its warning (at least 0.8 s), and its "how to beat it".
- The bot with the starter build still fights from start to gate without being wrecked, and nothing passes Snapjaw while it stands.
- Snapjaw's grab can always be wiggled out of alone.

Status: Complete. The code is in `shared/sim/robots/` (kinds, squad, small, medium, snapjaw), with 37 robot tests. Changes found while play-testing:
- Buzzbolt hovers nearly overhead, so a hop reaches it.
- The drill's first touch does 100 damage to robots that don't block the road.
- Blockhead's shield also drops for a second after each bolt.
- Rumbleball's hit circle is its solid 1.4 m ball, its spikes hurt cars that drive into it, and a ram only counts while it's coming at you.
- Snapjaw lets go after 4 s at most.
- The last checkpoint moved 7 m along, so the Rumbleball can sit on the exit ramp.
- The bot reaches the gate in about 40 s, with its health at 63 at the lowest.

## Stage 13b: Robots on screen
Goal: The robots look like the guide.
- Each robot's SVG symbol is copied from the guide into `art/robots/` (with the gradients it uses) and loaded like the part art.
- Simple movement: Zipbug wheels spin, Buzzbolt's rotor turns, Boingo's spring squashes, Rumbleball rolls, Blockhead's treads roll, and Snapjaw's claws open and close.
- Warnings glow, the weak spot glows red, robots flash when hit, and a burst plays when one is destroyed. Health bars appear once a robot is damaged. Movement is reduced under Reduce Motion.

Success Criteria:
- Screenshots on iPad and iPhone sizes of each robot: asleep, warning and destroyed.
- 60 fps on the iPad with every robot awake (hand check).

Status: Complete, except the 60 fps hand check on a real iPad, which is waiting for you. The guide is kept in `design/Robot guide.html`, and `npm run extract-robots` cuts it into `art/robots/`. Rigs are in `client/src/render/robotRig.ts`. `/?gallery=robots` shows every robot in every state, and `tests/e2e/robots.spec.ts` screenshots them at iPad and iPhone sizes. Changes from the plan:
- Blockhead's shield swings down like a drawbridge, rather than sliding into the ground.
- Snapjaw's arm stretches to reach a car it grabs.
- The wheels get faint spoke marks, so you can see them turn.

---

## Milestone 5: Two players

## Stage 14: Rooms and joining
Goal: Two devices in one room.
- Start screen: title, two player buttons (renamable), Play alone / Play together.
- New game → 4-letter code from a lookalike-free alphabet (no O/0, I/1/L…), QR code of the join URL. Join by scan or typed code.
- `room` message: who's here, who is host, who is ready. Garage strip shows the partner's live build; start when both are ready.
Success Criteria:
- Tests: code alphabet, room join/leave, same player can't join twice.
- Playwright (WebKit): two browsers join one room and each sees the other's build.
Status: Complete (server/rooms.ts, together screen, partner strip, ready-up; QR scan by hand still to do on real devices)

## Stage 15: Playing together
Goal: Shared level and shared fight.
- `move` at 20 Hz; remote car drawn ~100 ms behind with interpolation, using its real build.
- Off-screen arrow to the partner. "Player 1 found something!" toast.
- `rockSmashed` shared. Host runs the boss; others send `hitBoss`, host broadcasts `boss`.
Success Criteria:
- Playwright: one opens a chest; the other's chest is still closed.
- Both players' hits move the same health bar on both screens.
Status: In Progress (exploring together done: moves, smoothing, arrow, found-something, shared rocks. Robot and boss parts move to Stages 18–20)

## Stage 16: Drop-outs and rejoining
Goal: Nobody loses anything when Wi-Fi blinks or Safari sleeps.
- Rejoin token per device; "Waiting for Player 2" for up to 60 s with "Carry on alone".
- Host migration: the other player becomes host and the boss continues from its last known state.
- Reconnect on return from background.
Success Criteria:
- Playwright: one player reloads during the boss fight and rejoins with the right boss health.
- Manual: switch the host's iPad off mid-fight; the other player carries on.
Status: In Progress (60 s grace, banner, host hand-over, reload-and-rejoin done; the boss-health part moves to Stage 20)

## Milestone 6: Boss

## Stage 18: Shared robots
Goal: One set of robots for both players (decisions 7 and 13), built in four steps.

How it works:
- **One device runs the robots.** It is the host's device while the host is in the level, otherwise the other player's. The server picks it, and says so in the room state. (Today the host may be in the garage or on another level, so "the host" alone isn't enough.)
- **It sends the robots 10 times a second.** Only robots that are awake or changed are sent, plus a full copy now and then. The server keeps the latest full copy for hand-overs and late joiners.
- **The other device draws them** about 100 ms behind, as it does the partner's car. It sends its hits (`hitRobot`); it never runs the robots itself.
- **Your own device decides when bullets and rockets hit you.** Each device flies them itself from the moment they're fired, so what you dodge on your screen stays dodged. Touch attacks (bites, squashes, rams, grabs) are decided by the device running the robots. Your own device takes off the damage, so armour, shields and wrecks work as now.

## Stage 18a: Robots that can fight two players (simulation)
Goal: `RobotSquad` takes a list of players instead of one. Nothing changes for someone playing alone.
- Each robot goes for the nearest living player, and doesn't swap back and forth between two at about the same distance. Attacks can hit anyone they touch. Snapjaw holds one player at a time, and the other can shoot them free.
- With two players in the level, robots have 1.6 times the health. The share of health left is kept when a player joins or leaves.
- A wreck: robots turn on the other player. They go home when nobody living is near them. Any robot waiting at the wrecked player's flag goes home too, so nobody comes back into a fight.
- A health pickup heals both players.
Success Criteria:
- Every existing robot and balance test passes unchanged for one player.
- Vitest: the nearest player is chosen; both can be hurt; health scales and keeps its share; one wreck doesn't stop the other's fight; a flag is safe to come back to; a pickup heals both.
Status: Complete
- Who a robot goes for lives in `shared/sim/robots/targeting.ts`. It switches only when the other player is 4 m closer, and never mid-attack.
- `ExploreRun.partners` is how a second player gets in; it stays empty until Stage 18c, so nothing changes in the game yet.

## Stage 18b: Messages and server
Goal: The robots' state travels safely between devices.
- New messages: `robots` (what changed, 10 a second, even if nothing did), `robotEvents` (shots, explosions, blows to the other player), `hitRobot`, `restartLevel`. All are checked on arrival: known ids, sensible numbers, limited sizes.
- `server/robotLedger.ts` names one device per level the runner, and keeps it while it stays: changing hands needlessly would only make robots jump. It adds each update to a full copy, which it sends to anyone who arrives or takes over.
- Restarting clears that level's robots and smashed rocks for the room.
Verified: Vitest with a fake server. Malformed messages and updates from the wrong device are dropped; latecomers get the full copy; the runner changes when it leaves, drops out or goes quiet for 2 s.
Status: Complete

## Stage 18c: On both screens
Goal: Two iPads show the same fight.
- `client/src/game/sharedRobots.ts`: the runner fights both cars and tells the other device; the follower's robots glide to where they're said to be, and its hits are sent to the runner.
- Bullets and rockets fly on both devices, and each decides whether its own car is hit: what you dodged on your screen stays dodged.
- The other car's turrets and shells are drawn. A wrecked partner disappears until it's back.
- "Start the level again" says it restarts for both, takes both to the first flag, and tells the other player who pressed it.
Verified: two real runs joined by a pretend server (`tests/unit/shared-robots.test.ts`); Playwright with two browsers: a destroyed robot stays gone when the runner reloads, and restart takes both back.
Status: Complete

## Stage 18d: Balance for two
Goal: As hard together as alone.
- Test pilots play in pairs on all four levels: car with car, and car with helicopter.
- The 1.6 stays. 2 and 2.5 hardly changed the wrecks (the pilots never miss or wait), only how long robots took to beat.
Measured:
- Two cars: 0-2 wrecks each (alone: 1-4). Car and helicopter: 0-4 each, except Dusty Dunes, where the helicopter flies off and leaves the car alone against robots made tough for two: 9 wrecks.
- A pair that only drives never reaches the gate.
- About 1-2 KB a message, so under 20 KB a second, with one message of about 18 KB on arrival.
Open: only a hand test with two children can say whether pairs find it too easy, or being left behind too hard.
Status: Complete

# The Clankosaurus fight (Stages 19a-20c)

Agreed 2026-12-29:
- **Where:** its own stop on the map, after Dino Volcano, in the design's empty top-left spot. Until Dino Volcano is built, finishing Moon Base opens it. Dino Volcano stays a separate, later level.
- **How hard:** properly hard. Expect two or three wrecks before a win, in about 3 to 4 minutes alone. The spec's 300 health is less than Snapjaw's 450, so the numbers go up. The boss keeps its damage when you're wrecked.
- **Attacks:** Stomp and Scrap spit from the design, plus Tail sweep, Charge and calling in robots.

How it works:
- **The arena is a level** (`clankosaurus`) in the level registry, about 40 m wide with a wall at each end and one flag by the left wall. Picking it, opening it, saving the win, restarting and rejoining then work as they do for any level. The rules for long levels (length, robots, gate, flags) don't apply to it. Winning finishes it, not reaching a gate.
- **The boss lives in `shared/sim/boss/`**, a state machine with no screen code. The cannons already swing round to shoot behind, so it can be fought from either side.
- **Together, the device that runs the robots runs the boss too** (`server/robotLedger.ts`). The spec has the room's host do it, but the runner already covers a dropped or silent iPad. The unused `hitBoss` and `boss` messages and the `arena` place are removed.
- **One dip in the floor**, deep enough to hide a car. The boss strides over it.

## Stage 19a: The arena, the shutter and the first two attacks (simulation)
Goal: Clankosaurus can be fought and beaten, alone, without a screen.
- The shutter (100) covers the core. Shells do 4 to it (the spec's 2 took half a minute a time) and the drill does 40 a second at the front leg. When it breaks, the core is open for 8 s and each shell does 10. Then the shutter closes again.
- Core health is 900, set in 19b. Two players: 1.6 times, like the robots.
- Stomp: lifts its foot for 1.5 s, then a shockwave runs along the ground. Back away, or be in the air.
- Scrap spit: jaw opens and glows for 1 s, then three slow lumps land where you were when the jaw opened. A shield stops them from the front.
- One attack at a time, at least 2.5 s apart. Below half health the eye brightens and attacks come faster, but never closer than 2.5 s.
Success Criteria:
- Unit: every attack warns for at least 1 s, and no two are closer than 2.5 s.
- Unit: a wreck keeps the boss's damage; restarting the level doesn't.
- Unit: a starter car and a starter helicopter can each win. A drill makes it clearly quicker.
Status: Complete

## Stage 19b: Tail sweep, Charge, robots and balance
Goal: The whole fight, properly hard.
- Tail sweep: turns its back for 1.2 s, then the tail swings low. Back off, hide in the dip, or fly over it.
- Charge: paws the ground for 1.5 s, then runs the arena. Hide in the dip or fly over it. It hits the wall and is stunned for 4 s with its shutter knocked open.
- At half health it roars, once, and a few Zipbugs and Buzzbolts join in. They stay destroyed.
Success Criteria:
- Unit: each attack can be dodged by a car and by a helicopter, using starter parts.
- Test pilots: a pilot who doesn't dodge is wrecked 2 to 4 times, and still wins. Alone here; in pairs in 20b.
- A pilot who only drives never wins.
Status: Complete

Measured with test pilots:
- A car that ignores every warning is wrecked 3 times and wins in about 3½ minutes; a helicopter 4 times, in a little more.
- A car or helicopter that reads the warnings is wrecked about once.
- Holding a drill to its leg without ever dodging wins in a bit over 2 minutes, with about 6 wrecks.

## Stage 20a: The fight on screen
Goal: It looks like the design's boss screen (`reference/3-boss.png`).
- The purple arena, orange sun and volcano, and the boss built from the design's drawing, with its head, jaw, arm, legs and tail moving. The shutter cracks as it weakens, and falls off.
- "Clankosaurus", its health bar and "Break the shield, then hit the red core" at the top. The words come from `shared/names.ts`.
- Every warning can be seen: lifted foot, glowing jaw, turned back, pawing foot. Nothing shakes or flashes under Reduce Motion.
- The map's 12th stop, with the boss's face.
Success Criteria:
- Screenshots of every attack at iPad size, and the fight and map at iPhone size, next to the design.
- E2e: the stop is on the map, closed, and says what opens it.
Status: Complete

## Stage 20b: The fight together
Goal: Two players, one Clankosaurus.
- The boss travels with the robot updates, and the server keeps its latest state. Each device decides whether its own car is hit. It goes for the nearest player, one attack at a time.
Success Criteria:
- Unit: both players' hits count; the boss's health survives the runner dropping out; bad messages are refused.
- Playwright: both screens show the same boss health, and a player who reloads mid-fight comes back to it.
Notes: Against two it has 2.6 times the health, not the robots' 1.6: at 1.6 the fight was over in under two minutes. The unused `hitBoss` and `boss` messages are gone; the boss travels in the robot messages.
Status: Complete

## Stage 20c: You did it!
Goal: A win worth celebrating.
- The boss breaks apart, then "You did it!" shows both vehicles and fireworks (still ones under Reduce Motion), with Play again and Garage.
Success Criteria:
- The win is saved for everyone in the fight. Screenshots at both sizes.
- A browser test wins the fight for real.
- Full unit and browser suites pass.
Notes: The browser test starts from a boss a pretend second player has worn down to about 5%, so it takes half a minute, not four; whole fights are played by the test pilots in the unit tests.

Made harder 2026-12-29, after the first players beat it with ease. Their helicopters had found two holes: a nose shield stopped all scrap, the only thing that reached them up high, and two cannons emptied it in a minute. Now a shield only softens scrap; it spits at anything overhead; the steel shield is tougher (twice so against two) and slams shut after an eighth of its health; hits hurt a third to a half more; rests are shorter. With those same two vehicles together: 3 to 4 minutes (was under 2), 1 wreck each if they read the warnings and about 8 if they don't.
Status: Complete

## Stage 21: Polish and hand-test pass
Goal: v1 ready for the family.
- Full iPhone pass, accessibility pass (contrast, labels, focus order), sound pass.
- Story-style `README.md`, `.claude/DEVELOPER_LOGS.md` up to date.
- The spec's 10-minute hand test with the child, notes captured.
Success Criteria:
- Full test suite and Playwright suite green.
- Every spec "done when" item ticked.
Status: Not Started

## Milestone 7: Levels

Agreed 2026-12-28: Dusty Dunes is the second level. Reaching the gate finishes a level until the bosses exist. Paddle wheels are built as a real part. Playing together, either player picks the level.

## Stage 22: Levels as data, and a finish line
Goal: The game knows about more than one level, and a level can be finished.
- `shared/level/levels.ts` lists all 11 levels: number, name, a line about what changes, prize part, and whether it's built yet. Green Hills becomes the level with id `green-hills`. `LevelData` gains an `id` and a list of chests with what each one holds. The global chest list is built from every level's chests, and Green Hills' chest ids stay the same so existing saves still work.
- Driving past the gate (once Snapjaw is beaten) gives a `levelFinished` event. A "Level complete!" panel says what opened next and has a button back to the map.
- Saved profiles gain `finishedLevels`. The server saves them through a new `finishLevel` message, which is checked like `openChest`. Level 1 is always open. Each finished level opens the next *built* level, so the map's numbers keep their final order while levels are missing.
- Moves and room places carry the level id, so the other car is only drawn when you're both in the same level. The last-checkpoint memory and the resume data are kept per level.

Success Criteria:
- Unit: unlock rules, alone and together (a level is open if either player has unlocked it). Finishing is saved, survives a reload, and can't be faked with an unknown level id.
- Unit: the bot finishes Green Hills and gets `levelFinished` exactly once.
- Existing saves load, keeping their found parts and opened chests.

Status: Complete.
- Built: the level list (`shared/level/levels.ts`), the registry of built levels (`registry.ts`), level types (`types.ts`), unlock rules (`shared/rules/levels.ts`), the `finishLevel` message, and the "Level complete!" card (`client/src/ui/levelComplete.ts`).
- Places are now `garage | map | level | arena`, and moves carry the level id. A tab saved before this, still saying `hills`, reads as Green Hills.
- Until the map exists, the card's button goes back to the garage. `tests/e2e/finish.spec.ts` drives the whole level in a browser.
- Found while testing, and left for the gameplay tweaks: a car with no spring that's rammed by the Rumbleball on the exit ramp can roll back into the exit pit and get stuck, held up by its booster and nose part with its wheels in the air. "Stuck? Back to the flag" gets it out, and the next try usually works (58 s in the simulation).

## Stage 23: The level map
Goal: Pick a level on a map that looks like the design's.
- A map screen sits between the garage and driving: "Pick a level", 11 stops along a winding road, each with its number, name and prize part.
  - Open levels can be tapped. Locked ones are dimmed with a padlock. Built-but-locked levels say "Beat level N". Unbuilt levels say "Coming soon".
  - It's keyboard and screen-reader friendly, with entrance and hover animations that are reduced under Reduce Motion.
- The garage's Go goes to the map. Driving's garage button stays the same, and there's a new "Back to map" button.
- Together: both players see the map, with each level's unlocks shared between them. Whoever taps a level takes both players there. The room remembers the choice (`pickLevel` message), and the other screen says "Sam picked Dusty Dunes". A reload rejoins the picked level.
- Part icons for levels that aren't built yet come from the design's `art/parts` (saw, spikes, ball, grab, hover, walker, paddle).

Success Criteria:
- Playwright, alone: garage → map → Green Hills. Locked levels can't be started.
- Playwright, together: player 1 picks and both browsers start the same level.
- Screenshots at iPad and iPhone sizes, compared with the design's map.

Status: Complete
Notes:
- Built-but-locked stops say "Finish level N", not "Beat level N": there are no bosses yet, so "beat" would be the wrong word.
- The prize pictures come from the design's level map (`npm run extract-prizes` → `art/prizes/`), not the part art, so they match the map exactly.
- Picks are counted (`n`), so picking the same level for a second trip still moves both players. Someone arriving on the map later ignores old picks.
- A pick of a level that isn't open for either player is refused on the server.

## Stage 24: Paddle wheels
Goal: The Dusty Dunes prize, as a real part.
- A new chest part, `paddle`, that goes on an axle in place of a wheel. A car can leave the garage with a wheel or a paddle wheel on each axle, and springs fit either.
- On sand, paddle wheels lose no grip and aren't slowed. Elsewhere they drive like normal wheels, a little heavier.
- Art: `paddle.svg` from the design's parts, painted in the player's colour like the wheel. It turns like a wheel on the axle.

Success Criteria:
- Unit: build rules (a paddle counts as a wheel for leaving the garage, springs fit, it can't go on a top or nose mount) and saving.
- Unit: on a sand test strip, a paddle car is clearly faster than a wheeled car. On normal ground they're about the same.
- Garage screenshot with paddle wheels fitted.

Status: Complete
Notes:
- Sand came forward from Stage 25: a ground chain can be `surface: 'sand'`. The world sets grip per touch (pre-solve), so sand takes grip from wheels but not from paddle wheels, and plain wheels in sand feel a drag of 45 × speed.
- Measured: on flat sand plain wheels top out near 13 m/s (14 on ground), matching LEVELS.md. Up a 20° sand slope the no-engine car climbs 9.7 m on wheels and 20.8 m on paddles in 8 s.
- A paddle wheel is bigger (its paddles), so it's geared: it spins slower with more torque, and drives at the same speed as a wheel on ordinary ground.
- Art comes from the level map's paddle (`npm run extract-prizes` writes it to `art/parts/` too).

## Stage 25: Dusty Dunes (simulation)
Goal: Level 3 is playable from start to gate.
- Ground can be marked `sand` or `rock`. On sand, tyre grip is 0.8 and there's a slowdown force of 45 × speed (LEVELS.md §4). Flat rock is fast, so choosing your route matters.
- Sinking sand pits pull a car down slowly. Keep driving or boost to get out. Sinking all the way back to the last checkpoint costs nothing.
- About 200 m: rolling dunes, rock shelves, two sinking pits, and the dinosaur skeleton with the paddle-wheels prize chest inside. Then the robots and Snapjaw at the gate (Stingbot comes with the bosses). The robots are a mix suited to the desert: Zipbug swarms on the flats, Buzzbolts over the dunes, Rumbleballs rolling down slopes, and a Blockhead.
- The two small paint and sticker chests wait until there's a paint and sticker system.

Success Criteria:
- Unit: sand slows a car down and the pits pull. Starter parts are enough: the bot reaches the gate without being wrecked and in 2 to 5 minutes of play. Every slope on the main path is within what the sand table says a car can climb (25°).
- Unit: placement checks for the new level (robots on the ground, checkpoints out of robot range, chest reachable).

Status: Complete
Notes:
- The road is built from stretches of rock, sand and sinking sand. Neighbouring stretches of the same ground merge into one physics chain.
- Sinking pits hold every car to 3 m/s (6 m/s boosting or on paddle wheels). Sitting in one for 4 s swallows the car: no wreck, straight back to the last flag, like the "Stuck?" button. Driving straight through never sinks a car.
- No route choice yet: one road, with rock stretches as the fast bits. A rock ledge over a pit for boosters would be the way to add one.
- About 220 m to the gate. The bot (hold right and Fire) finishes in about 39 s of simulated time without a wreck; a bare car with no engine drives the whole road.
- The placement checks now run on every built level (tests/unit/levels-built.test.ts).
- Locked stops on the map name the level that opens them ("Finish Green Hills"), since unbuilt levels are skipped.

## Stage 26: Dusty Dunes on screen
Goal: It looks like the design's desert artboard.
- Scenery cut from `LevelDesert` with the extraction tool: a warm sky, mesas, the pyramid, the sun, the skeleton's bones, cacti and the sand pits. A backdrop and ground colours chosen per level.
- Puffs of dust behind wheels on sand. The top-left card shows "3 Dusty Dunes: Deep sand slows you down", and the top-right card shows the chest prize, as in the design.

Success Criteria:
- Screenshots at iPad and iPhone sizes next to the artboard.
- 60 fps hand check on the iPad.
- Done when: finished with starter parts alone and together, a chest opened by one player stays closed for the other, and someone new can tell what's dangerous.

Status: Complete. The 60 fps check on a real iPad still needs a person. Screenshots were checked at iPad and iPhone sizes, and the e2e suite covers the level cards.

---

# Milestone 8: Long levels

The levels work but are over in about 40 seconds. A platform game like this needs each level at least five times as long: about 1,100 m, or 2.5–3.5 minutes of driving. Agreed 2026-12-28:
- **Fill:** mix and remix the obstacles we already have (bumps, small jumps, 20° hills, booster gaps, cracked rocks over caves, spring steps, exit pits, rock shelves, sand and sinking pits). It gets harder towards the gate, with a calm stretch every so often. No new obstacle types.
- **Robots:** about three times as many (25–30), in groups with quiet driving between fights.
- **Chests:** the same chests and prizes, with the same ids (so saved progress keeps working), spread along the road with harder paths to them.
- **Flags:** one about every 120 m (about 9 per level).

## Stage 27: Levels built from sections
Goal: A level is a list of sections laid end to end, so a long level is easy to write and change.
- Each section (start bumps, hill with a chest, booster gap, arch and valley, cave, exit pit, gate run…) takes where it starts and gives back its ground, its robots, chests, flags and scenery, and where it ends.
- Green Hills and Dusty Dunes are rewritten as section lists that come out exactly as they are today. Nothing changes for the player yet.

Success Criteria:
- Every existing level test passes unchanged, and a new test checks that sections join without a step or a gap.

Status: Complete. `shared/level/builder.ts` lays a level out; `sections/hills.ts` and `sections/desert.ts` hold the sections. Compared point by point with the old data, Dusty Dunes is identical. Green Hills' ground, chests and flags are identical; its end wall is 7 cm nearer and lower. Robots get `<kind>-<n>` names unless given one; chest ids stay fixed because they're saved.

## Stage 28: Green Hills, five times longer
Goal: Green Hills is about 1,100 m.
- An outline: start bumps and the hilltop drill (as now) → the first booster gap → a calm meadow → rolling hills with a Buzzbolt swarm → a second, longer booster gap with the spring chest over it → a rock-wall stretch to smash through → the cave with the third chest → twin hills → the exit pit → Snapjaw and the gate.
- About 28 robots in groups that get bigger along the road; a flag about every 120 m, each out of reach of every robot.

Success Criteria:
- Tests: about 1,100 m to the gate; no flag more than 140 m from the next; 25–32 robots; the starter build (driven by the test bot) reaches the gate without being wrecked; a bare car with no engine or booster still drives the whole road; each chest still needs what it needs today (booster for the gap chest, drill and spring for the cave chest).
- Screenshots of the new stretches at iPad and iPhone sizes.

Status: Complete. About 1,170 m to the gate, 28 robots, 14 flags (never more than 130 m apart), three booster gaps. The bot holds right and Fire and finishes in about 108 s with no wreck; the browser test takes 2 minutes. Changes from the outline:
- No rock wall. Only the drill breaks rocks, so a wall across the road would stop every car without one. Bumpy stretches with small jumps fill that spot instead.
- The second gap is the same 17 m as the first. A longer gap might be impossible even with the booster.
- The cave had two faults that only showed up at full speed. The hole is now 10 m (a driller at 14 m/s sailed over 8 m), and the step is 10 m past the hole (a car falling into an already-open hole landed on the step's corner and bounced up it without a spring). The road over the cave now ends 3 m past the step, over a 7 m pit floor, so a slow car can't hang on the step's corner with its wheels in the air. That last one is the Rumbleball wedge from your tweaks list.

## Stage 29: Dusty Dunes, five times longer
Goal: Dusty Dunes is about 1,100 m.
- An outline: soft dunes → the first rock shelf → a run of sinking pits, some short and some long → the skeleton chest (paddle wheels) about halfway, after a long sandy climb that paddle wheels make easy → rolling dunes with Buzzbolts → a field of rock shelves over pits → the Rumbleball ridge → Blockhead rock → Snapjaw and the gate.
- About 6 sinking pits, more cacti and bones along the road, robots and flags as in Stage 28.

Success Criteria:
- The same tests as Stage 28, plus: driving straight through any pit never sinks a car, and paddle wheels are clearly quicker over the whole level than plain wheels.
- Screenshots at iPad and iPhone sizes.

Status: Complete. About 1,090 m to the gate, 32 robots, 15 flags (never more than 136 m apart), 9 sinking pits. Holding right and Fire, the starter car fights through in about 142 s without sinking or being wrecked. Paddle wheels are quicker: 103 s against 120 s on a bare car. Rules learned along the way, now checked by tests:
- No pit is wider than 8 m. Sinking builds up the whole time you're in a pit, at 3 m/s, so a wider pit swallows a car that never stops.
- No pit is steeper than 18°. A 6 m pit 0.8 m deep is 23° at its sides, and a crawling car couldn't climb out. Short pits are now 7 m wide and 0.7 m deep.
- Pits are at least 18 m apart, and there is sand between a pit and the next rock shelf. Climbing a shelf straight out of a pit, the starter car sank every time.
- The long climb to the skeleton is a smooth sandy slope, never steeper than 10°, so plain wheels make it too.

## Stage 30: Long levels play well
Goal: Long levels stay smooth and fair in the real game.
- The browser test that drives Green Hills to the gate gets a longer time limit. The test bot in the unit tests already drives every level end to end, much faster than a browser.
- Check the frame rate on a long level; if drawing the whole ground at once costs too much, draw it in chunks near the camera.
- Playing together: both players can be far apart on a long road, so check the camera, the "where's my partner" behaviour and rejoining at a far flag.

Success Criteria:
- tsc, eslint, all unit tests and the full Playwright suite pass.
- A hand check on the iPad: the full level at 60 fps, alone and together.

Status: Complete, except the hand check on a real iPad, which needs a person. In the Playwright browser on a Mac both long levels hold 60 fps with no slow frames, so the ground is still drawn in one piece (chunking would be work with nothing to show for it). Nothing in the game assumed a 200 m level. The partner arrow points along the line to the other car at any distance, and rejoining uses the flag's index. The browser test drives Green Hills to the gate in about 2 minutes, with a 7-minute limit. tsc, eslint, 390 unit tests and 31 Playwright tests pass.

---

# Milestone 9: Dangerous robots

Playing the long levels showed the robots are far too easy, and driving straight past them costs nothing. Today the car has 100 health, heals itself after 5 s, and robots hit for 5–15. The cannon auto-aims forward only, so every robot but Snapjaw gives up once you're past it. In testing, the starter car destroyed 16 robots without ever being wrecked. Agreed 2026-12-28:
- **Driving past:** robots keep chasing and shooting at your back. The cannon turns round to fight them, so running away hurts but is allowed.
- **Danger:** about 8–10 hits wreck a car. No more self-healing; health comes back from pickups and from reaching a new flag.
- **Weapons:** rapid-fire blasters, homing rockets and lasers.
- **Wrecks:** robots you destroyed stay destroyed. You go back to the last flag at full health.

## Stage 31: Danger and consequences
Goal: Robots are a real threat even before they get new weapons.
- No self-heal. Reaching a new flag fills health to full. Pickups still heal 25, and robots drop them more often.
- Robot hits sized for a wreck in 8–10 hits: about 10–15 each, still reduced by armour and shields.
- Robots chase: nobody gives up once you've passed. Ground robots run at you (you can outrun the small ones), Buzzbolts fly after you, and robots only give up when you're about 40 m away. After a wreck, every awake robot goes home and back to sleep, so nobody respawns into a pack.
- Tougher robots: about 1.5–2× today's health (a Zipbug still dies to one shell).
- The cannon aims all round: it locks onto the nearest robot in range, ahead or behind, and the turret swings round to face it.

Success Criteria:
- Vitest: a robot keeps attacking after the car passes, and gives up beyond 40 m; health doesn't come back on its own but is full after a new flag; awake robots go home after a wreck; the cannon fires at a robot behind the car.
- Balance bots, on both levels: one that only holds right (no Fire) is wrecked at least twice; one that fights (holds Fire, and stops while a robot is close) finishes.

Status: Complete

Notes:
- Robot numbers: health Buzzbolt 30, Boingo 60, Rumbleball 90, Blockhead 150, Snapjaw 300 (Zipbug stays 10). Hits 8 (bite) to 18 (squash, ram), so armour makes a starter car last about ten. Drops 25–80%. The drill's first touch went up to 150, so it still smashes straight through.
- Chasing: Zipbugs and Blockheads already walked; Buzzbolts lost their leash; Rumbleballs roll after the car between rams; Boingos hop after it (only where there's ground to land on). Giving up is at 40 m, measured as a straight line.
- After a wreck every living robot (not only awake ones) goes home, so one that dozed off near a flag can't ambush the respawn.
- The turret turns on an arc over the top of the car (35° down at the front to 35° down at the back), so it never swings down through the car when a robot passes underneath. Found from a screenshot.
- Balance bots: a car that only drives is wrecked 13× on Green Hills (stuck at the cave robots) and 7× on Dusty Dunes (Snapjaw); a car that fires gets through. Driving and firing still finishes without a wreck: Stages 32–34 add the weapons that should change that.
- Not done: a partner's turret doesn't turn on your screen yet (aims aren't sent over the network). Comes with Stage 18.


## Stage 32: Rapid-fire blasters
Goal: Bursts of bullets fill the screen.
- A shared bullet system: fast, small shots that a shield stops from the front, drawn as bright tracers.
- Buzzbolts glow, then fire a burst of 4 quick shots down at the car while chasing it. This replaces the single dropped bolt.
- Zipbugs bite harder, and swarms of 3 become swarms of 4–5 in the later halves of both levels.

Success Criteria:
- Vitest: a burst's shots land around the car's position; a shield from the front stops them.
- Screenshots of a Buzzbolt burst at iPad and iPhone sizes.

Status: Complete

Notes:
- Bullets live in shared/sim/robots/bullets.ts: straight and fast (14 m/s), gone after 1.2 s, stopped by the ground (the check widens with speed so none slip through). A shield faces the way a bullet travels.
- Buzzbolt: 0.8 s glow, then 4 shots 0.12 s apart, 4 damage each, aimed where the car will be and spread 0.9 m along it. Most of a burst lands on a car standing still; driving doesn't dodge it.
- Tracers are hot orange with a yellow core: the first pale-yellow ones were lost against the sky.
- Zipbug bite 10. Later swarms: Green Hills 4 and 5 bugs, Dusty Dunes 5 (34 robots, so the level rule is now 25–36).
- Screenshots: a bullet only lives about 0.2 s, so single page loads kept missing it. A throwaway script took 30 frames through the encounter and found the tracer frames by colour, on iPad and iPhone.
- Driving and firing still finishes both levels without a wreck (104 and 136 damage taken, refilled at flags).


## Stage 33: Homing rockets
Goal: Rockets you have to outrun, hop or shoot down.
- Blockheads fire a salvo of 2 rockets that curve after the car for about 4 s, leaving a smoke trail, then burst.
- Rockets can be shot: the cannon aims at a rocket that's coming at you.
- A clear warning before each salvo: Blockhead's launcher glows.

Success Criteria:
- Vitest: a rocket turns towards a moving car; it can be shot down; boosting away outruns it.
- Screenshots of a salvo and its smoke trails.

Status: Complete

Notes:
- Rockets live in shared/sim/robots/rockets.ts: 17 m/s (a car's flat top speed is 14.2, a boost about 24), turning 3.2 rad/s, 4 s life, 14 damage in a 1.6 m blast. The blast isn't stopped by a shield.
- The first numbers (15 m/s, 1.8 rad/s) were wrong both ways: from behind they never caught a moving car, and against a parked one they looped right over it. Launching lower (35° and 55°) and turning tighter fixed both.
- Blockhead's ground bolt is gone, replaced by the salvo every 4 s. Its shield now drops while the launcher glows and for 1.5 s after the salvo. Without that, a cannon spent each opening on rockets and took 106 s to win; now it's about 30 s.
- The cannon puts a rocket first only once it's within 10 m (URGENT_RANGE_M), for the same reason.
- Screenshots (frames on iPad and iPhone): the glowing launcher, two rockets with smoke trails, a chase over the booster gap, and bursts on the car. The launcher was lowered to sit on the roof.
- Balance, drive and fire: Green Hills 76 damage (down from 104: rockets get shot down, while the old ground bolt didn't), Dusty Dunes 150. Still no wrecks.


## Stage 33b: Way harder
Goal: Robots make you struggle. Driving past them, or ploughing through them with the drill, gets you wrecked; getting through takes stopping and fighting.

Why: playtesting after Stage 33 found it far too easy. With Player 1's real build (two cannons, drill, booster, springs, paddles), a driver that only holds right finishes Dusty Dunes without firing a shot: the drill smashes 31 of 34 robots on contact, and it takes only 25 damage across the whole level.

Decisions (asked 28 Dec): the drill grinds, not smashes; "Hard"; all four levers; do it now, before lasers.

- The drill grinds. There's no instant first-touch hit any more, only steady grinding while you push into a robot. It still smashes rocks.
- Ram damage. Touching any awake robot's body hurts your car and shoves it back, once every half second. This applies to the drill too, so ramming is a trade, not a free kill. Zipbugs can still be squashed, but each squash costs you a bite.
- Much tougher robots, about 3× today's health, so no robot dies to one shell, not even a Zipbug. Snapjaw scales to match.
- Hit harder, more often. A car without armour is wrecked in about 5–6 big hits. Attacks come more often: shorter Buzzbolt and Blockhead intervals, Rumbleballs resting less, Zipbugs biting faster. Bullets and rockets hit harder.
- More robots, in packs. Each level's robots are regrouped into ambushes of 3–5 mixed kinds, with quieter stretches between, so you fight several at once. The robot count rule is raised to match. Flags stay safe: nobody respawns into a fight.
- The numbers are tuned with test drivers on both levels, using Player 1's real build and the starter build.

Success Criteria (revised while tuning, see notes):
- Balance tests on both levels with the starter build (tests/unit/balance.test.ts), every driver pressing "stuck" when wedged, as a player would:
  - a driver that only holds right is wrecked at least 3 times and never reaches the gate;
  - a driver that holds right and Fire (boosting at gaps) reaches the gate, wrecked no more than 6 times.
- Player 1's full build on Dusty Dunes: firing gets it to the gate; driving past is wrecked at least 3 times.
- No respawn trap: starting at any flag and standing still, the car is never wrecked within 5 s.
- Vitest: the drill grinds instead of one-shotting; a robot's touch hurts with a cooldown; no robot dies to a single shell; packs keep the flag-safety rule.
- Screenshots of a pack on iPad and iPhone.

Notes from tuning:
- 3× health was far too much: nobody finished. Settled on 2× (Zipbug 20 up to Blockhead 300; Snapjaw 450), with hits about 30% harder than before.
- Firing on the move works best. The probe's "stop and fight" bot finishes both levels but with 13–14 wrecks, so standing still near a pack is punished. The planned "fighter finishes with 1–4 wrecks" criterion was dropped: on the move gets 1 wreck on Green Hills and 5 on Dusty Dunes.
- With the full build, drive-only finishes Dusty Dunes after about 16 wrecks, because robots stay hurt between lives. So "never finishes" is only required of the starter build.
- The full build stalls in Green Hills' cave on its paddles. That's not new (it never finished Green Hills), so Green Hills isn't in its check.
- Bugs found on the way: a Boingo landing on higher ground was buried inside the hill, where shells couldn't reach it. It now looks for the ground from the top of its leap. And a rocket counts as "urgent" for the cannon only once it's heading for the car, so the cannon keeps shooting the Blockhead during its open moment.
- Three Blockheads were taken back out of places where a pack sat on a climb (Green Hills' big hill, two Dusty Dunes stretches).

Status: Complete

## Stage 34: Lasers
Goal: A beam you have to jump or boost through.
- Snapjaw sweeps a laser along the road as you come up to the gate: first a thin aiming line for 1 s, then a beam sweeping along the ground. Hop over it or boost through it.
- Blockheads in the second half of each level take turns: a rocket salvo, then a laser sweep.

Success Criteria:
- Vitest: a hop at the right moment clears the beam; a car sitting in its path is hit once per sweep, not every frame.
- Screenshots of the aiming line and the beam.

Status: Not Started

## Stage 35: Feel and balance
Goal: Fights feel hectic and fair on the iPad.
- A red flash at the screen edge and a small screen shake on every hit (off under Reduce Motion), and a low-health warning.
- Tune with the balance bots: a child who fights should be wrecked about 1–3 times per level; one who only drives, a lot more.
- Robot placements re-checked so no flag is in reach of the new weapons.

Success Criteria:
- tsc, eslint, all unit tests and the full Playwright suite pass.
- A hand check on the iPad: hectic, readable, and never unfair (every attack warns first).

Status: Not Started

# Milestone 10: New levels

A break from the robot stages (Stages 34–35 wait), so the test players have more places to drive. Agreed 2026-12-28:
- **Levels:** Frozen Peak (level 4) and Moon Base (level 10). LEVELS.md calls them the quickest to build, because they mostly need new physics numbers and new scenery.
- **Robots:** the same as the two existing levels: about 55 in mixed packs, Snapjaw at the gate, and the same balance tests.
- **Prizes:** real working parts, as the paddle wheels were. Spiked wheels grip on ice; hover pads glide.
- **Size:** about 1,100 m each, with a flag about every 120 m, like the long levels.
- **Art:** the design canvas (claude.ai artifact 76c39424…) has a screen for every level. The Ice and Moon screens are now saved as `design/Level ice.html` and `design/Level moon.html`, and their scenery is cut from them with the extraction tool, as Dusty Dunes' was.
- **Unlocking:** Frozen Peak opens when Dusty Dunes is finished, and Moon Base when Frozen Peak is.

## Stage 36: Spiked wheels and ice
Goal: The Frozen Peak prize, as a real part, and the ground it's for.
- Ground can be marked `ice` or `snow`. On ice, tyre grip is 0.25 (LEVELS.md §4). Snow is ordinary ground that looks different.
- A new chest part, `spikes`, goes on an axle in place of a wheel. It keeps full grip on ice, and elsewhere drives like a normal wheel, a little heavier. Springs fit it.
- Art: `spikes.svg` from the design's parts, painted in the player's colour, and turning like a wheel.

Success Criteria:
- Unit: build rules (counts as a wheel, springs fit, axle only) and saving.
- Unit: on an ice test strip, plain wheels spin and slide, and a 10° icy slope from standstill is hard on wheels but easy on spikes. On normal ground the two are about the same.
- A garage screenshot with spiked wheels fitted.

Status: Complete
Notes:
- Ground chains can now be `surface: 'ice'` or `'snow'`. The world sets grip per touch, as for sand: ice gives plain wheels 0.25 and spiked wheels the normal 1.2. Snow is only a label for now (ordinary grip), for the scenery in Stage 38.
- Measured with the starter build: 40 m from standstill takes 3.9 s on ground and 5.6 s on ice on plain wheels, and 3.9 s on spikes either way. Up a 10° icy slope in 8 s, plain wheels climb 6.9 m and spikes 16.4 m, the same as on ground.
- A spiked wheel rides on 72 art units (the tips reach 86 and dig in) and is geared like the paddle wheel, so it drives at the same speed on ordinary ground.
- Letting go doesn't brake hard on any ground, so a car coasts about as far on ice as off it. Ice only bites when you drive or climb.
- Art comes from the level map's spiked wheel (`npm run extract-prizes` writes it to `art/parts/`).

## Stage 37: Frozen Peak (simulation)
Goal: Level 4 is playable from start to gate.
- Sections for a mountain (`sections/snow.ts`): snowy climbs, flat ice sheets, the long icy slide down, ice ledges, and snow patches as safe grip. On the main path, icy hills stay under 10° (LEVELS.md §4).
- The prize chest, spiked wheels, sits behind the pine trees at the bottom of the slide.
- About 55 robots in packs, from the kinds that suit the snow, and Snapjaw at the gate. Flags are kept out of robot range.

Success Criteria:
- Unit: the placement checks for every built level pass (robots on the ground, flags safe, chest reachable).
- Balance tests as for the other levels: driving past never reaches the gate, while firing on the move does, with no more than 6 wrecks. No flag is a trap.
- The starter build can finish without spiked wheels, and spiked wheels make it clearly quicker.

Status: Complete
Notes:
- About 1,200 m to the gate, 58 robots, 11 flags. Up the mountain in snowy 20° steps with icy terraces and two gentle icy ramps (6.7°), a 26 m peak, a 260 m icy slide (9° at its steepest), the chest behind the pines at the bottom, the frozen lake, two icy ledges, the crevasse (Green Hills' booster gap, on snow), rolling ice, and the gate.
- The level's base ground is snow (`LevelBuilder.baseSurface`), so Green Hills' climbs, descents and booster gap work here unchanged.
- Balance (starter build): driving past is wrecked 4 times and never reaches the gate; firing on the move finishes in about 174 s with 3 wrecks. On spiked wheels: about 155 s with 2 wrecks.
- Spiked wheels only help when setting off on ice. At full speed ice doesn't slow a car, so with no robots they're barely quicker (3% flag to flag). With robots stopping you, they're about 11% quicker. The test checks the run with robots.
- Only Snapjaw is solid: a Blockhead at the top of an icy ramp didn't stop a car that just drives. What wrecks a driver is damage piling up between two flags, so the robots are bunched into three busy stretches (the high terraces, the frozen lake, the run to the gate).
- Until Stage 38 the level wears Green Hills' sky and earth, with white snow and pale blue ice edges and simple pines.

## Stage 38: Frozen Peak on screen
Goal: It looks like the design's Ice screen (`design/Level ice.html`).
- Scenery cut from the Ice screen: the pale blue sky, snow-capped mountains, icicles hanging at the top, pine trees with snow on them, white snow slopes over blue ice, and falling snow. A spray of snow behind wheels, and a glint when tyres slip on ice.
- The level card says "4 Frozen Peak: Slippery ice and giant snowballs", and the prize card shows spiked wheels, as on the screen.

Success Criteria:
- Screenshots at iPad and iPhone sizes, next to the Ice screen.
- The e2e suite covers the new level card, and Frozen Peak opens on the map after Dusty Dunes.

Status: Complete
Notes:
- Frozen Peak's theme comes from LevelIce: its sky gradient, the mountain range with snow caps (given one more valley so it repeats without a seam), the icicle overhang from the artboard's corner (passing by now and then), the blue ice body under a thick white snow edge, pale ice streaks for pebbles, and pines traced from the artboard.
- Snow falls over the whole screen (`client/src/render/snowfall.ts`) and slides against the camera; it stays still under Reduce Motion. Wheels on snow throw up white puffs, using the desert's dust.
- The level card still says "Ice is slippery". The artboard's "Slippery ice and giant snowballs" comes in with the snowball (Stage 39).
- Not done: a glint when tyres slip on ice.

## Stage 39: Frozen Peak hazards
Goal: The level's own dangers, from LEVELS.md.
- A giant snowball chases you down the long slide, as on the Ice screen. It warns with a rumble and a shadow first, and a car that keeps going or boosts gets away. Being caught counts as a big hit, not a wreck.
- Icicles hang from ledges. They wobble for a second before they drop, and hurt when they hit.

Success Criteria:
- Unit: the snowball can be outrun by the starter build; icicles always wobble before they fall; neither can reach a flag.
- Screenshots of both warnings.

Status: Complete

Notes:
- The snowball waits just past the top of the slide and rumbles for 1.2 s when you pass. Then it rolls after you, speeding up to 13 m/s, and bursts 2 m before the bottom flag. Being caught costs 35 health and a shove. Driving on gets you away; stopping on the slide does not.
- The camera looks ahead, so a chasing ball is nearly always off the left of the screen. A pulsing snowball badge with an arrow sits on the left edge while it is, and grows as the ball gets closer.
- The icicles hang in a new ice tunnel just after the ice bridge (snow.ts iceTunnel): six of them, none within 10 m of a flag. They wobble for 1 s when a car is underneath, then drop. Driving through at speed misses them all.
- Both come back after a respawn. With Reduce Motion on, nothing shudders: a red glow warns instead, and the screen doesn't shake.
- The level card now says "Slippery ice and giant snowballs".

## Stage 40: Hover pads
Goal: The Moon Base prize, as a real part.
- A new chest part, `hover`, goes on an axle in place of a wheel. The pad floats a little above the ground and drives the car forward.
- It glides over sand and ice without losing grip or slowing down. It also carries the car over gaps up to 3 m without dropping (LEVELS.md §3).
- Art: `hover.svg` from the design's parts, painted in the player's colour, with a soft glow underneath.

Success Criteria:
- Unit: build rules and saving. On sand and ice, hover pads are as fast as wheels on ordinary ground. A hover car crosses a 3 m gap at walking pace, and a wheeled car falls in.
- A garage screenshot with hover pads fitted.

Status: Complete
Notes:
- On the ground a hover pad is a wheel that nothing can make slip, slow or sink. Over a gap (nothing within 1.6 m below) it holds the height it left at for 3.4 m, pushing the way you steer (`shared/sim/hover.ts`). Downhill it stays on the ground.

## Stage 41: Moon Base (simulation)
Goal: Level 10 is playable from start to gate.
- Gravity becomes a per-level number. On the moon it's 3.5, so jumps go about three times as far and you come down slowly (LEVELS.md §4). Robots and shells fall moon-slow too.
- How far the car can spin in the air is limited, so long boosted jumps don't flip it over.
- Sections for the moon (`sections/moon.ts`): crater gaps of up to 25 m that work without a booster, rocky crater rims and long low slopes.
- The prize chest, hover pads, is across the giant crater, beside the rocket.
- About 55 robots in packs, and Snapjaw at the gate. Flags are kept out of robot range.

Success Criteria:
- Unit: the placement checks pass, and every crater on the main path can be jumped by the starter build without a booster.
- The same balance tests as the other levels.
- On the moon, the car lands boosted jumps on its wheels.

Status: Complete

Notes:
- About 1,130 m, nine craters, 60 robots. The usual limit is 25 m, which a car clears from a 16° rim without a booster. The wider ones (36 m and 28 m) start from higher ground.
- Craters are never traps: the sides are gentle enough to drive out of, and robots wait at the bottom.
- Moon Base opens after Cloud Islands, the built level before it, not Frozen Peak as first written.
- Helicopters may fly 4 m up, as on ground levels. Higher ceilings cut the damage they took by up to a quarter.

## Stage 42: Moon Base on screen
Goal: It looks like the design's Moon screen (`design/Level moon.html`).
- Scenery cut from the Moon screen: the dark starry sky, the Earth, grey ground with craters, the glass dome, and the rocket beside the prize chest. Dust puffs drift slowly in low gravity.
- The level card says "10 Moon Base: Low gravity makes jumps huge", and the prize card shows hover pads, as on the screen.

Success Criteria:
- Screenshots at iPad and iPhone sizes, next to the Moon screen.
- The e2e suite covers the level card, and Moon Base opens on the map after Cloud Islands.

Status: Complete

Notes:
- The scenery is drawn in code from the Moon screen's own shapes: stars, Earth, hills, crater marks, domes and rocket.
- A boosted jump goes higher than the screen could show, so on this level the camera pulls back (at most 1.6 times) until the ground is in view again.

## Stage 43: Meteors
Goal: Moon Base's own danger, from LEVELS.md.
- Meteors fall on some stretches, streaking in as on the Moon screen. A round shadow grows where each will land, for at least a second first. A hit hurts and knocks the car about.

Success Criteria:
- Unit: every meteor shows its shadow for at least a second; none falls near a flag.
- A screenshot of a shadow and a landing.

Status: Complete

Notes:
- 11 landing spots: two on the long slope, six on the meteor plain, three on the last plain. The shadow grows for 1.2 s, the fall takes 0.6 s, and a hit does 16 damage (`METEOR` in `shared/sim/hazards.ts`).
- Each device drops its own meteors, as with Frozen Peak's snowball.

---

# Milestone 11: Cloud Islands and the helicopter

Built before Moon Base (Stages 40–43 wait). Agreed 2026-12-28:
- **Helicopter:** a second body you can swap in on the build screen, from the start; it isn't won in a chest. The cabin, cannon, engine, booster, armour and drill bolt on as they do on the car. Wheels and springs don't fit, and the rotor and skids come with the body. The art is traced from the design's "flyer" body.
- **Flying:** left and right tilt and move as now. Holding a big Lift button (Up on the keyboard) climbs, and letting go sinks gently. The Lift button only shows for the helicopter.
- **Level:** Cloud Islands is level 9 in the design: grassy floating islands over a sea of cloud, windmills, gusts of wind ("Let the wind carry your jumps"), and chests floating in the sky. It opens after Frozen Peak until levels 5–8 exist. About 1,100 m, about 55 robots in packs, a flag about every 120 m, and Snapjaw at the gate.
- **Both bodies can finish it:** cars jump from island to island on the gusts, while helicopters fly but are slower and hold less height. The sky chests are easiest to reach by helicopter.
- **Agreed:** sky chests hold a new part that helps flying. On the ground levels, a helicopter can fly at most about 4 m above the ground. Robots can still reach it and it can't skip whole levels. Inside tunnels, the roof stops it as normal.

## Stage 44: The helicopter body (rules and saves)
Goal: A build can be a car or a helicopter, everywhere a build is stored or checked.
- `Build` gains `body: 'car' | 'helicopter'`. Saves without it load as a car, so nobody's car is lost.
- Helicopter fitting rules: no axle mounts, so no wheels, paddles, spikes or springs. Every other mount works as on the car. It needs an engine to lift. Its body has its own cockpit, so a cabin is optional.
- The server checks the body like any other build field. Stats (weight, power) include the rotor.

Success Criteria:
- Unit: old saves load as cars; wheels are refused on a helicopter; a helicopter without an engine is flagged; the server rejects a bad body value.

Status: Complete

Notes:
- `body` is left out for a car, so every existing save, message and test build stays as it was. `switchBody` takes the axle parts and springs off when you become a helicopter.
- The server, saves and messages from the other player all go through `sanitiseBuild`, which keeps only `'helicopter'` and turns anything else into a car.
- The rotor and skids weigh 20 kg (`ROTOR_MASS_KG`). The speed bar rates a helicopter as the same build on two wheels, times 0.85, and 0 without an engine.
- A helicopter can't reach the drive screen yet: the garage switch comes in Stage 45 and flying in Stage 46.

## Stage 45: Choosing the body on the build screen
Goal: Kids can switch between car and helicopter and see it change.
- A two-way Car / Helicopter switch on the build screen, with a smooth swap animation. The helicopter is drawn from the design's flyer body, with a spinning rotor and skids.
- Switching keeps every part that fits. Wheels go back to the parts tray, and come back if you switch to the car again.
- It works on iPad and on iPhone 16 Pro Max without overlapping mount spots, and with the keyboard and a screen reader.

Success Criteria:
- E2E: switch to the helicopter, bolt on a cannon, play; switch back and the wheels return.
- Screenshots on iPad and iPhone.

Status: Complete

Notes:
- The helicopter reuses the car's mounts. The design's flyer body is drawn 1.3× bigger (`HELICOPTER_ART` in shared/mounts.ts) so each mount lands in the right place on it. The rotor sits on a mast above the tallest roof part, and in the garage it looks like it's spinning (not under Reduce Motion).
- The switch is a radio group in the bottom-left corner of the vehicle area, clear of the hint and the rotor on iPad and iPhone. Arrow keys move between Car and Helicopter, and the vehicle dips and springs back when it changes.
- Wheels and springs are put aside while you try the helicopter, and go back on when you return to the car. After a reload, Car puts on plain wheels. Start again keeps the body you chose.
- The start screen and the partner strip draw helicopters too, because they use the same picture.
- Until Stage 46 the Go button says "Helicopters can’t fly yet", so nobody drives a wheel-less car into a level. The "play" part of the E2E check moves to Stage 46.

## Stage 46: Flying
Goal: The helicopter flies, fights and lands, in every existing level.
- Physics: lift from the rotor that grows with engines and shrinks with weight; tilting with left and right pushes it along; skids to land on; a gentle sink when you let go. Bumping the ground or a roof hurts no more than a car hitting a bump.
- On ground levels it can fly at most about 4 m above the ground (see the proposal above). The rotor blur and a wind puff under it show it's flying.
- The cannon, booster, armour and drill work as on the car. Robots aim at it as at a car. Wrecks explode as cars do, and it plays in a game together.

Success Criteria:
- Unit: the starter helicopter climbs and lands; it can't go above the height limit on Green Hills; it finishes Green Hills when flown by the test bot; wrecks and respawns work.
- E2E: the Lift button shows only for the helicopter.

Status: Complete
Notes:
- The model lives in shared/sim/flight.ts (a `Rotor` on the chassis). Lift pushes up just hard enough to reach a target climb or sink speed, so it hovers when you let go and never shoots past the ceiling: the climb fades out over the last 1.5 m.
- Height is measured from an "eased" ground: over a gap or a cliff it falls at 1 m/s, so the helicopter doesn't dive into the pit after it. Slow enough to clear the Green Hills arch; above the ceiling it sinks at full speed.
- Snapjaw has a tall invisible wall (16 m) that only cars and helicopters touch, so you can't fly over the boss: you still have to fight it.
- Up arrow and W mean Lift for a helicopter. The Lift button is the biggest, in yellow, and the downdraught blows dust under a low helicopter.
- The booster has its own spot on a helicopter, under the tail boom (the car's spot left it floating behind the tail).
- A batched garage save is sent when the page closes (`pagehide`), so a quick close no longer loses the last change.
- Balance: a starter helicopter is easier than a car. Flown high and firing, the test bot gets through every level with no wrecks (a car takes 2–3). Left for Stage 49: the user chose anti-air.

## Stage 47: Cloud Islands (simulation)
Goal: The level's ground, gusts, chests and robots, playable by car and by helicopter.
- Floating islands with gaps. Falling into the cloud sea takes you back to the last flag (as a wreck, but without the explosion).
- Gusts: zones of wind that lift and carry a car across the gaps, shown as streaks. They help helicopters too.
- Sky chests: chests that float in the air, opened by touching them. One ground chest that a car can reach easily.
- About 55 robots in packs, flags at most 140 m apart, Snapjaw at the gate. It opens after Frozen Peak.

Success Criteria:
- Unit: the level rules (levels-built); the starter car and the starter helicopter both finish; every gap a car must cross has a gust; every sky chest can be reached by helicopter.

Status: Complete
- The prize is a new part, the turbo rotor (the user's choice): helicopters climb faster and fly 2 m higher. Cars can't fit it.
- A fall costs no wreck: straight back to the flag. Puffing gusts shift their timing after each fall, so nobody falls in step with one for ever.

## Stage 48: Cloud Islands on screen
Goal: It looks like the design's Clouds screen.
- A blue-to-pink sky with a low sun, soft clouds drifting behind, purple rock islands with bright grass tops, turning windmills, dashed wind streaks where the gusts blow, a thick cloud sea in front, and floating chests that glow.

Success Criteria:
- Screenshots on iPad and iPhone next to the design screen.

Status: Complete
- The level shows 13 m of height (others show 10), and on every level the camera looks down when a helicopter flies high, so its pilot always sees the ground.
- Browser tests can run in parallel parts: build once, then `E2E_PORT=8101 E2E_BUILT=1 playwright test <files>` for each part.

## Stage 49: Feel and balance
Goal: Fun in both bodies, and the existing levels still fair.
- Tune lift, the height limit and gust strength from play. The balance tests also run a helicopter on every level.
- Anti-air (the user's choice, 28 Dec 2026), so flying high is no longer safe:
  - Robots notice a helicopter at any height up to the ceiling (today only within 4 m up or down).
  - Buzzbolts climb to a helicopter's height and keep shooting (today they hover at 2.5 m).
  - Boingos leap high enough to reach a low helicopter.
  - Blockhead's rockets lock on to helicopters more tightly.
  - Zipbugs and Rumbleballs stay ground threats. No new robot art.
  - Target: the test bot wrecks a helicopter about as often as a car (2–3 times a level).

Success Criteria:
- Balance tests pass for car and helicopter on every level.

Status: Complete
- Measured with test pilots: a high helicopter used to finish three of four levels without a wreck. Now it takes 1 or 2 a level; a low one 1 or 2 (6 on Cloud Islands); the starter car 0 to 3.
- After play: the helicopter's cannon has its own aim (all the way round, nearest robot first, allowing for its own speed and the robot's). Hits went from 49-73% to 77-88%. To keep the fight fair, Buzzbolts climb faster and fire more often at anyone above 3 m.
- Two packs on Cloud Islands were thinned: they wrecked a returning helicopter over and over.
- A helicopter pressed against a wall with Lift held now climbs over it, even past the ceiling (it could wedge under Frozen Peak's icicle roof).

---

# Milestone 12: Dino Volcano and the walking robot

Level 11, from the design's Volcano screen (`reference/levels/11-volcano.png`) and `LEVELS.md`. Agreed 2026-12-29:
- **Walking robot:** a third body, won from this level's chest. Until a player finds it, their build screen offers Car and Helicopter as now. Parts bolt on as they do on the others. It steps over anything up to 1 m high.
- **Lava:** touching it puts you straight back at the last flag, with no wreck and no wait, and the lava drops back too. It slows down when it gets close to you.
- **The end:** Snapjaw guards the gate, as in the other long levels. Clankosaurus is the next stop on the map.
- **Map:** finishing Moon Base opens both Dino Volcano and Clankosaurus, so nothing the players can reach now gets locked.
- **As the other long levels:** about 1,100 m, a flag at least every 140 m, about 55 robots in packs, and it can be finished with starter parts, in a car or a helicopter, alone or together.

## Stage 50: Dino Volcano (simulation)
Goal: Level 11 is playable from start to gate.
- Rock plateaus and hills with lava valleys between them. Stone pillars cross the valleys.
- Some pillars crumble: they crack when you land, fall about 1.5 seconds later, and grow back a few seconds after that, so nobody is stranded.
- Lava rises in the valleys once you enter one. It is quick when far below you and slow when near. It never covers a flag.
- The chest is on the tallest pillar, reachable by a starter car.
- Together, a pillar crumbles for both players whoever lands on it. Each device decides whether its own vehicle touched the lava.

Success Criteria:
- Unit: the level rules pass. The starter car and helicopter both finish. The chest can be reached with starter parts. Lava never reaches a flag, slows near a player, and drops back after a catch. Pillars crack for at least a second before falling, and come back.
- Balance: the same tests as the other levels, plus the players' own two saved helicopters, since those found the holes in the boss fight.
- Unit: finishing Moon Base opens both next stops.

Status: Complete

Notes:
- Two kinds of lava place: valleys crossed on stones (`stoneCrossing`), and hollows with solid ground that the lava comes up through (`hollow`), so the lava also presses on a fight.
- The tallest pillar has a flag on it as well as the chest: it is the one place in a valley the lava can never reach.
- Stones above the lava's reach stand wider apart than a car is long. With narrower gaps a car that fell short wedged between two stones, where no lava could fetch it.
- Until Stage 53 the chest holds a spare cannon.
- The players' own two helicopters, flown low, are wrecked 8 to 11 times here, the same as on Cloud Islands; flown high, 3 or 4.

## Stage 51: Dino Volcano on screen
Goal: It looks like the design's Volcano screen, not another level in new colours.
- The dark red sky, the smoking volcano spouting lava, purple rock with rounded tops, glowing lava with moving streaks, pillars with orange cracks, and drifting embers.
- The level card says "11 Dino Volcano: The lava is rising. Keep moving!", and the prize card shows the walking robot.
- A warning when the lava starts to rise. Embers and streaks hold still under Reduce Motion.

Success Criteria:
- Screenshots at iPad and iPhone sizes, next to the design screen.
- E2e: the level opens on the map after Moon Base, and Clankosaurus stays open.

Status: Complete

Notes:
- Everything is taken from the Volcano screen: its exact colours, the volcano with lava down its sides and dashed spouts, and embers floating up (`snowfall.ts`, risen the other way). There is one volcano, so far off that it stays in sight nearly the whole way.
- A pillar with orange cracks is one that crumbles, so a player can tell before landing.
- The lava starts high enough in a valley to be seen from the road, on an iPad at least; on a phone it rises into view.

## Stage 52: Lava bombs
Goal: The volcano's own danger.
- Bombs arc out of the volcano. A glowing mark shows where each will land for more than a second first. They reuse the meteors' rules, with their own look.

Success Criteria:
- Unit: every bomb is marked for at least a second, and none lands near a flag.
- Screenshots of a mark and a landing.

Status: Complete

Notes:
- A lava bomb is a Moon Base meteor with `lavaBomb` set: the same warning, damage and rest, but it comes over the top of an arc and its mark glows and fills up. None land in a valley, where a shove would mean a dip in the lava.

## Stage 53: The walking robot (rules, saves and build screen)
Goal: A player who has found it can choose it and build on it.
- `walker` joins car and helicopter as a body. It has no axles or mast, so wheels, springs and the turbo rotor come off and go back on, as when switching today. Its legs come with it.
- The prize is the body itself: the server refuses the walking robot from a player who hasn't found it.
- The Car / Helicopter switch gains a third choice, drawn from the design's art, without overlapping mount spots on a phone.
- Until Stage 54 it can't leave the garage, as with the helicopter.

Success Criteria:
- Unit: old saves are unchanged; wheels are refused; the server refuses a walker that hasn't been found.
- E2e: find it, choose it, bolt on a cannon, switch back, and the wheels return.
- Screenshots on iPad and iPhone.

Status: Complete

Notes:
- Built together with Stage 54, so the "can't leave the garage yet" step was never needed.
- A chest can now hold a part or a body (`PrizeId` in `shared/parts.ts`). A build with a walker in it from someone who hasn't found one becomes a car with the same parts.
- The chest has a new id, `walker-chest`: anyone who opened it while it held a stand-in cannon can still win the walker.
- "Try it now" on the found card switches to the walker straight away. Like the helicopter, it needs an engine to leave and has its own cockpit.
- On a phone the switch names only the chosen body, and on the smallest phones none, so it doesn't cover the vehicle's feet.

## Stage 54: Walking
Goal: It walks, fights and explodes in every level, on both screens.
- Two legs that step with the ground. It climbs steps up to 1 m that stop a car, and isn't slowed by sand or ice. In return it is slower than a car on the flat.
- Cannon, booster, armour and drill work as on the car. Robots, Snapjaw and Clankosaurus all treat it fairly.
- The other player sees its legs move.

Success Criteria:
- Unit: it climbs a 1 m step and not a taller one; it finishes every long level and can beat Clankosaurus.
- Balance: on every level, no easier than the car.
- Playwright: both screens show it. Screenshots of it walking and climbing.

Status: Complete

Notes:
- The legs aren't physics bodies (`shared/sim/legs.ts`): they look for the ground and act as a spring under the hull, so a foot can never catch or tangle.
- Its middle rides as high as a car's, so robots, lava, pillars and chests needed no changes for it. Its legs are shorter than in the design for that reason.
- If it just misses the far side of a gap it catches the edge, by the same 1 m rule. Without that it couldn't cross the booster gaps.
- No level has a bare 1 m step on the main road, so climbing one is checked by unit tests, not by a screenshot.

## Stage 55: Feel and balance
Goal: Fair and fun with all three bodies.
- Tune the lava, pillars, bombs and packs against all three bodies, alone and in pairs.
- Update `.claude/DEVELOPER_LOGS.md`.

Success Criteria:
- Balance tests pass on every level for all three bodies. The full unit and browser suites pass.

Status: Complete

Notes:
- Measured with the same pilot: the walker takes at least 0.9 times the car's damage on every level but Dusty Dunes, where not being slowed by sand makes it easier.
- Lava rises at 0.6 times the speed for a walker. At full speed a walker could not get through the deep hollow at all.
- Pillars, bombs and packs needed no change. Pairs (walker with a car, walker with a helicopter) finish every long level.

## Stage 56: Clankosaurus, twice as hard
Goal: Hanging back and shooting no longer works (asked for 2026-12-29).
- It heals part of what it lost whenever its shield is up again.
- Its scrap follows you, aims where you're going, and comes in volleys.
- It paces between attacks, and leaps at anyone who keeps their distance.

Success Criteria:
- Player 1's own car (two cannons, a shield) has about twice as hard a time as before (it won in about 2 minutes with 2 wrecks), from any distance.
- Every attack still warns first and can be dodged; every body can still win. Works on two devices.

Status: Complete (2026-12-29). Measured with practice pilots:
| Vehicle | Hanging back, before | Hanging back, now | Careful, now |
|---|---|---|---|
| Player 1's car | 130 s, 4 wrecks | 214 s, 11 wrecks | 268 s, 8 wrecks |
| Two-cannon helicopter | 205 s, 11 wrecks | 226 s, 14 wrecks | 204 s, 6 wrecks |
| Starter car | 452 s, 12 wrecks | not beaten in 15 min | 559 s, 11 wrecks |

## Stage 57: Chests that open empty
Goal: A chest never just opens with nothing in it (reported 2026-12-29 on Dino Volcano).
- Cause: the game on the computer had been running since before the level was built, so it had never heard of its chest. Nothing was lost.
- Now the chest shuts again and says to stop the game on the computer and start it again.

Status: Complete

# Milestone 13: Living backgrounds

The user's animated designs (2026-12-29, the design canvas's level screens). The same drawings, painted by the same code, in a level a kilometre long. They replace the flat backdrops, and the eruption drawn for Dino Volcano earlier the same day.

How: still layers are painted once with the design's own code, made to repeat without a seam, and slid along by the graphics chip. Only what moves is redrawn. Redrawing whole screens, as the design's page does, would be too slow on an iPad with a game in front.

## Stage 58: The paint box, and Dino Volcano
Goal: The volcano screen as designed: painted mountains, smoke, lightning, lava streams, rocks, lava with crust and bubbles, embers.
Success Criteria: Matches the design side by side on iPad and iPhone; no seams along the level; still under Reduce Motion; no slower than before.
Status: Complete. Code in client/src/render/living.

## Stage 59: The other six
Goal: Green Hills, Dusty Dunes, Frozen Peak, Cloud Islands, Moon Base and the arena.
Status: Complete. One file each in client/src/render/living/scenes.

## Stage 60: The ground
Goal: Layered soil with stones, and thick grass, sand, snow, moon dust or rock along the top, as designed, in every level.
Status: Complete, in client/src/render/ground. The volcano's pillars are made of the same ground, its lava follows the design, and the trees on the road are the painted ones, leaning in the breeze. Still to check by hand: frame rate on a real iPad.

---

# Milestone 14: Whispering Woods and the saw blade

Level 2, from the design's animated Woods screen (`LevelForest`, fetched again 2026-12-29: an earlier saved copy was the old flat one) and `LEVELS.md`. Agreed 2026-12-29.
- **Driving:** log bridges sag and sway under weight. Heavier vehicles make them dip more.
- **Danger:** logs roll downhill. Shoot them to bits, hop them, or saw them.
- **Water:** falling in puts you back at the last flag, with no wreck.
- **Prize:** the saw blade, past the second bridge, beside the treehouse. It goes on the nose, cuts logs and vines, and hurts what it touches.
- **As the other long levels:** about 1,100 m, a flag at least every 140 m, about 55 robots in packs, Snapjaw at the gate. Can be finished with starter parts, alone or together, in a car, helicopter or walking robot. Chompbeetle is not part of this milestone.
- **Map:** opens after Green Hills. Everything already open stays open.
- **How hard:** a bit harder than Green Hills, easier than Dusty Dunes.
- **The saw and robots:** grinds them for as long as you push into them, hurting them more than the drill does. Only the drill breaks rocks.
- **Bridges** sag and sway. They never break.

## Stage 61: Bridges
Goal: Rope-and-log bridges that hold, sag and sway.
- Success Criteria: Unit: a heavy build dips a bridge more than a light one; every body crosses, from a standstill too; two vehicles at once never fall through; a bridge settles again afterwards. Each device moves its own bridges, from where it sees both players.
- Status: Complete (shared/sim/bridges.ts, tests/unit/bridges.test.ts)

## Stage 62: Rolling logs
Goal: Logs that rumble, then roll down the slopes.
- Success Criteria: Unit: there is a warning first; a shell breaks one; a hop clears one; one hit hurts but doesn't wreck. The starter car has an answer to every log.
- Status: Complete (in shared/sim/hazards.ts, tests/unit/logs.test.ts)

## Stage 63: The level (simulation)
Goal: Whispering Woods can be played from start to gate, with the water, the packs, the flags and the chest.
- Success Criteria: Unit: the level rules pass; starter car and helicopter finish; the chest can be reached with starter parts; water returns you to the last flag. Balance: the same tests as the other levels, plus the players' own two saved builds.
- Status: Complete

## Stage 64: The Woods on screen
Goal: It looks and moves like the design's Woods screen.
- Three depths of trunks and leaves, sunbeams, birds, falling leaves, fireflies, ferns in front, the waterfall and flowing water, the treehouse with its rope ladder, mushrooms, and grass with white, purple and yellow flowers.
- Success Criteria: Screenshots at iPad and iPhone sizes next to the design; still under Reduce Motion; frame cost no higher than Dino Volcano's.
- Status: Complete

## Stage 65: The saw blade
Goal: A new nose part, won from the chest: rules, saves, build screen, a spinning blade on the car, cutting logs and hanging vines.
- Vines curtain off small extras only. Nobody needs the saw to finish.
- Success Criteria: Unit: won once per player and kept; cuts logs and vines; works on every body with a nose. E2e: win it, fit it, see it.
- Status: Complete

## Stage 66: Feel and balance
Goal: Checked end to end, alone and together.
- Success Criteria: Full unit and browser suites pass. The difficulty matches what was agreed, measured with the players' own builds.
- Status: Complete

# Milestone 15: Drive, stop, fight, go on (agreed 2026-12-29)

Playtest feedback: ordinary robots are too easy, can be outrun, and hurt too little, so a level can be finished by driving fast and being wrecked once or twice. The new measure of success: **you can't get past a pack without beating it.**

Measured before starting (a player who holds right, fire and boost, never stops, in the players' saved cars, on six levels):
- Mostly finishes a level in about 2.5 to 3.5 minutes, leaving 10 to 36 of its 52 to 60 robots unbeaten.
- Is wrecked 3 to 10 times and it hardly matters: beaten robots stay beaten, hurt ones stay hurt, and every flag heals fully.
- Why robots are outrun: only Snapjaw blocks the road; Zipbugs and Buzzbolts move at 6 m/s, Blockheads at 1.5; all give up at 40 m.

Agreed answers:
- **What stops you:** a barrier across the road, held up by the pack in front of it. It drops when the pack is beaten.
- **After a wreck:** beaten robots stay beaten, but the survivors of that fight are back to full health.
- **How hard they hit:** about 1.5 times as hard, so 3 to 4 big hits wreck a car without armour.
- **How many fights:** 6 to 8 a level, then Snapjaw. Open road, jumps and hazards between them.

## Stage 67: Fights that hold the road (Green Hills only)
Goal: Green Hills' packs become 6 to 8 fights, each with a barrier.
- The barrier is worked out from which robots are beaten, so both players' devices agree with nothing new to send. It stops cars, walkers and helicopters at any height.
- Pushing against a barrier is not being "stuck". A car with nothing to fight with is told to fit a cannon.
- Success Criteria: Unit: no body passes a closed barrier, boosting or flying; it opens on the last robot; nobody can be shut in or left with an unreachable robot; two players; a reload mid-fight. The rusher gets past no fight.
- Status: Complete (2026-12-29). Eight fights, 3 to 6 robots each.

## Stage 68: Robots you can't outrun
Goal: A pack that has seen you stays on you until one side is beaten.
- Zipbugs and Buzzbolts faster than a car; Boingos and Rumbleballs keep pace; Blockheads stay slow and guard the barrier. No giving up inside a fight.
- Success Criteria: Unit: driving off at full speed, forwards or back, doesn't shake them. No flag is a trap: 5 s of standing still there stays safe.
- Status: Complete (2026-12-29).

## Stage 69: Hits that matter
Goal: More damage, wrecks that cost something, and hits you can feel.
- Damage up; survivors heal after a wreck. A red flash at the screen edge and a low-health warning, brought forward from Stage 35 (the flash is gentler under Reduce Motion).
- All the difficulty numbers in one place, so they can be turned after a play session.
- Success Criteria: Balance tests with the players' current saved cars: standing and fighting beats rushing on wrecks. Fighting: 1 to 3 wrecks a level. Every attack still warns first.
- Status: Complete (2026-12-29), except that the wreck target needs the players. Robots take turns, or a pack wrecked everyone. Test pilots, who never dodge: the players' own vehicles finish in about 5 minutes with 4 or 5 wrecks alone, above the 1 to 3 hoped for; a plain one-cannon build takes 10 to 15 minutes. Rushing does not reach the gate in ten minutes of trying. After four lost fights at one fence the survivors stop healing, so nobody is held there for ever. Every number is in `shared/sim/robots/fighting.ts`.

## Stage 70: Playtest, then tune
Goal: The players try Green Hills before the other levels change.
- The server keeps a small local record of each fight (level, fight, seconds, wrecks, damage taken), so tuning uses what happened and not only memory. It never leaves this computer.
- Success Criteria: A play session, then the numbers agreed.
- Status: Complete (2026-12-29). Player 1 beat all eight fences in one go: 3 to 72 seconds each, eight wrecks in all, four of them on the big hill. Hard but fair, so the numbers stay. The user then asked for fences in every level.

## Stage 71: The other six levels
Goal: Whispering Woods, Dusty Dunes, Frozen Peak, Cloud Islands, Moon Base and Dino Volcano get the same shape. Clankosaurus is unchanged.
- The rules for a fair fence are one test over every long level (`tests/unit/fences.test.ts`), written first. Then three agents take two levels each.
- Success Criteria: The same tests on every level, in car, helicopter and walker, alone and together. No fight on a bridge, a leap or rising lava.
- Status: Complete (2026-12-29). Seven or eight fences in each. A plain car that never dodges is wrecked about 3 times in Whispering Woods and Dusty Dunes, 6 to 8 in Frozen Peak, Cloud Islands and Dino Volcano, 10 on Moon Base; the players' own builds 1 to 5. Levels grew by up to a tenth, for clear road to fight on. Blockheads went from about five a level to two or three, because a Blockhead in a big pack wrecked plain cars 25 times and more. Fences are 60 m tall now: on the Moon, a sprung car could leap the old 24.

## Stage 72: Feel and balance
Goal: Checked end to end.
- Success Criteria: Full unit and browser suites pass; frame cost no higher than now.
- Status: Complete (2026-12-29), except that nobody has tried it on a real iPad. Player notes from every level land in `data/fights.jsonl`.

# Milestone 16: Giant's Playroom and the bouncy wheels (agreed 2026-12-29)

Level 7, from the design's animated Playroom screen (`LevelPlayroom`, read 2026-12-29) and `LEVELS.md`. It has energy fences from the start, on Green Hills' settings.

Agreed:
- **Driving:** you are toy-sized. Pencils are ramps, stacks of books are cliffs, alphabet blocks are steps, and the orange marble run crosses the room overhead.
- **Danger:** marbles as big as a car roll down the track at you. They warn first. Hop one or get out of the way; a shell sends one back; one hit hurts and shoves but never wrecks a healthy car.
- **Marbles and robots:** a marble flattens robots too, so a fight can be won with one.
- **Switches:** shoot or bump a switch on the marble run to choose where the next marble goes. Never needed to finish.
- **Fights:** built with energy fences from the start, 6 to 8 of them, on Green Hills' numbers (`fighting.ts`).
- **Gate:** Snapjaw. Jack Springer, the design's own boss, is a milestone of its own.
- **Prize:** bouncy wheels, in a chest beside the alphabet blocks. They go on the axles and bounce higher the further you fall.
- **As the other long levels:** about 1,100 m, a flag at least every 140 m, finished with starter parts, alone or together, in a car, helicopter or walking robot.
- **How hard:** between Frozen Peak and Cloud Islands, its neighbours on the map.
- **Map:** opens after Frozen Peak, which goes on opening Cloud Islands too, so nothing already open is locked.

How it is shared out: Stage 73 fixes the data shapes first. Stages 74, 75 and 76 touch different files, so three agents build them side by side, each running only its own tests. Stage 77 joins them, and the full suites run once, there.

## Stage 73: The shapes everyone builds on
Goal: Level data for marbles, switches and the new scenery; the new part's name and place in the rules. No behaviour yet.
- Success Criteria: Everything compiles; every existing test passes; older saves still load.
- Status: Complete

## Stage 74: Marbles, switches and the level (simulation)
Goal: The Playroom can be played from start to gate without pictures.
- Each player has marbles of their own, as with logs and snowballs; what a marble does to a robot is shared, as a shell's hit is.
- Success Criteria: Unit: a marble warns first, can be hopped by a starter car, never wrecks a healthy car, flattens a robot; a switch changes the next marble's way; no marble is left stuck; the level rules pass; the chest can be reached with starter parts. Test pilots finish in all three bodies, alone and together. Rushing doesn't.
- Status: Complete (2026-12-29). About 1,100 m, 16 flags, seven fences, six marble runs. A plain car is wrecked about 6 times, the walker 5, the helicopter 4; the players' own builds 1 to 3.

## Stage 75: The Playroom on screen
Goal: It looks and moves like the design's screen.
- Striped starry wallpaper, window with curtains and clouds, shelf and teddy, planet mobile, paper plane, floorboards, sunbeams and dust; books, pencils, blocks, bouncing beach ball, marble run and marbles.
- Success Criteria: Screenshots at iPad and iPhone sizes next to the design; the road is always easy to tell from the background; still under Reduce Motion; frame cost no higher than Dino Volcano's.
- Status: Complete (2026-12-29).

## Stage 76: Bouncy wheels
Goal: A new axle part, won from the chest: rules, saves, build screen, and the bounce.
- Success Criteria: Unit: a longer fall gives a higher bounce, up to a limit; bounces die away on flat ground, so the car can still be driven and aimed; never flips a level car; won once per player and kept.
- Status: Complete (2026-12-29).

## Stage 77: Put together, feel and balance
Goal: Checked end to end, alone and together.
- Success Criteria: Full unit and browser suites pass, with a new one for winning and fitting the wheels. Difficulty measured with the players' own builds.
- Status: Complete (2026-12-29). The browser test also caught the bouncy wheel’s name spilling out of its garage tile, now fixed. Not yet tried on a real iPad.

# Milestone 17: The last three levels (agreed 2026-12-29)

Train Yard (5), Deep Sea (6) and Skyscraper Site (8), from the design canvas (`LevelTrains`, `LevelSea`, `LevelCity`) and `LEVELS.md`. After this every stop on the map is built.

Agreed for all three: energy fences on the usual settings, Snapjaw at the gate, starter parts enough, car, helicopter and walker, alone and together. The design's own bosses (Iron Express, Octobolt, Wreckmaster) come later, as Jack Springer does. Moving things are worked out from a clock both devices share, so nothing new is sent. Whatever moves never crushes a vehicle through the floor (the Clankosaurus lesson): that is a test from the start.

- **Train Yard:** stations with fights, and between them rides on moving trains, wagon to wagon and train to train. Low signals and tunnels flash well before they arrive. Falling between trains puts you back at the last flag. The magnet's chest is on a goods wagon on the high bridge.
- **Deep Sea:** slow and floaty, gentle falls (gravity 4, slowdown 60). Bubble jets lift you, currents push back, jellyfish zap. About half the usual length, because everyone is half as fast. The propeller's chest is in the sunken ship.
- **Skyscraper Site:** goes up, not along: floor by floor, left then right, by lifts, swinging girders and cranes. Wrecking balls swing at a steady beat. Falling lands you a floor or two down, or back at the last flag. The grabber's chest is on the top right girder.
- **Magnet (nose):** pulls in health and small robots, holds bigger ones still for a moment, and grips trains so you don't slide off.
- **Propeller (top):** hold to float down slowly; under water, hold to swim up.
- **Grabber (nose):** picks up rocks and small robots and throws them. Towing the other player is left out for now.
- **Map:** Frozen Peak opens Train Yard, Train Yard opens Deep Sea, Giant's Playroom opens Skyscraper Site. Nothing already open is locked.

## Stage 78: Shared shapes
Goal: Moving platforms and the shared clock, water, the three parts' names, mounts and buttons, level data. No levels yet.
- Success Criteria: A car, walker and helicopter ride a moving platform without sliding, falling through or being crushed, on two devices too. All existing tests pass; older saves load.
- Status: Complete

## Stage 79: Train Yard and the magnet
Goal: Playable from start to gate, and looks like the design.
- Success Criteria: Fair-fence and balance tests pass; no wagon ever traps a vehicle; every signal is announced in time to act; screenshots match the design.
- Status: Complete

## Stage 80: Deep Sea and the propeller
Goal: As above.
- Success Criteria: As above; every body can cross with starter parts; takes 3 to 6 minutes.
- Status: Complete

## Stage 81: Skyscraper Site and the grabber
Goal: As above.
- Success Criteria: As above; a fall never leaves anyone stuck; robots and fences work on stacked floors.
- Status: Complete

## Stage 82: Put together
Goal: Checked end to end, alone and together.
- Success Criteria: Full unit and browser suites; frame cost no higher than Cloud Islands'; the kids' own builds measured on each level.
- Status: Complete

How it is shared out: Stage 78 first. Then 79, 80 and 81 side by side, one agent each. Stage 82 joins them.

---

# Milestone 18: The paint shop (asked for 2026-12-29)

Pick colours from a palette in the garage and repaint your vehicle. Built overnight on sensible defaults, for the family to check in the morning.

- **Where:** a Paint button by "Start again" turns the parts tray into a paint tray, and back.
- **What:** twelve colours, and two places to put them: the body (car, helicopter or walker, with its cabin) and the parts (wheels, cannon, engine, wing and so on). One paint job goes with you to every body.
- **Unpainted** means your own colour, so every save made so far looks exactly as it did.
- **Orange and blue stay the players' colours** for names, health and the arrow (decision 1). Paint is only for vehicles.
- Paint is part of the build, so saving, Undo and the other player's screen come with it. "Start again" takes the parts off but keeps the paint.

## Stage 83: Paint in the rules and the save
Goal: `shared/paint.ts`, carried by the build, cleaned by the server.
Success Criteria: Old saves load unchanged; only palette colours get through; paint survives fitting, swapping body and Start again.
Status: Complete

## Stage 84: The paint tray, and painted vehicles everywhere
Goal: The garage's Paint button and tray; paint in the level, on the win screen, and on the other player's device.
Success Criteria: Works by touch, keyboard and screen reader on iPad and the smallest phone; no stutter for a player whose friend is painting; picture memory stays bounded.
Status: Complete

## Stage 85: Checked end to end
Goal: Full unit and browser suites, and pictures looked at.
Success Criteria: All pass; paint is still there after closing Safari.
Status: Complete

---

# Milestone 19: Sound (agreed 2026-12-30)

Every sound is made in code, so there is nothing to download and nothing to licence. A recording dropped into `sounds/` with the right name (`explosion.m4a`) is used instead. Claude can measure a sound but can't hear it, so a listening page (`/?gallery=sounds`) lets the family judge them.

- **Silent until the first tap**, as iPads require. Silent mode is respected.
- **Where it happens matters:** sounds fade and move left or right with distance. The other player's cannon and wreck are quieter than your own.
- **The mute button** is remembered on each device.

## Stage 86: The sound maker, and fighting sounds
Goal: Cannons, blasters, rockets, hits, explosions, robots destroyed, fences; the mute button; swapping in recordings; the listening page.
Success Criteria: Every sound is measured (starts at once, ends in silence, never clips, can be heard on an iPad's small speaker); a busy fight can't pile up; mute is remembered; a recording is trimmed, matched in volume, and falls back to the made sound if it can't be read.
Status: Complete (whether they sound good is for the family to say)

## Stage 87: Driving sounds
Goal: Engine that rises with speed, helicopter, walker, boost, drill, saw, springs, landings, rocks.
Success Criteria: Loops start and stop without clicks; silent while paused, wrecked or out of the level.
Status: Not Started

## Stage 88: Everything else
Goal: Chests, flags, garage, paint, buttons, winning, and Clankosaurus's own voice.
Success Criteria: Every action in the game has a sound (spec section 7).
Status: Not Started

## Stage 89: Each level's background sound
Goal: Wind, bubbles, volcano rumble and so on, one for each level.
Success Criteria: Quiet enough to fight over; loops without a seam. Music is decided later.
Status: Not Started

---

# Milestone 20: Five lives (asked for 2026-12-30)

## Stage 90: Five explosions and the level starts again
Goal: Each player has five lives in a level, shown as hearts. When either player's fifth goes, everyone goes back to the first flag; alone, just you.
Success Criteria: Falling in water, lava or clouds costs no life; garage trips and reloads win none back; the other player is told why, even from the garage; parts and chests are kept; a level already won stays won.
Status: Complete

---

## Decisions (agreed 2026-12-27)

1. **Profiles.** Exactly two household profiles, Player 1 (orange) and Player 2 (blue), pickable from any device. A room refuses the same profile twice.
2. **Climbing.** Engines are made clearly more powerful (per-engine torque raised above the spec's 150 N·m, tuned in Stage 3). Tests: a light no-engine car still climbs 25° (spec); every legal build with at least one engine climbs 25°. If a car stalls on a hill, show a picture hint to add an engine.
3. **Boss entry.** The gate leads to the arena as its own scene; the fight starts when the first player enters; the second can drive in at any time.
4. **Boss hint wording.** The boss's steel shutter is called a "shield" in all player-facing text (kept in `shared/names.ts`).
5. **Fonts.** Lilita One downloaded once and bundled.
6. **Git.** github.com/burningpaper/buildandfight, pushed over SSH. Commit after each verified stage.
7. **Robots (2026-12-28).** Three sizes of robot along the level before the boss: they fight back more as they grow; only the large one blocks the road; when together the robots are shared (host runs them); destroyed robots burst into bolts and sometimes drop a health pickup.
8. **Robot guide (2026-12-28).** The design canvas (claude.ai artifact 76c39424…) brings nine robots. Green Hills uses Zipbug, Buzzbolt, Boingo, Rumbleball and Blockhead, with Snapjaw guarding the gate. They replace the Scrapper, Bolter and Crusher. Build order: robots, then the level map and unlocking, then the levels from `LEVELS.md`, one at a time with their bosses.
9. **Long levels (2026-12-28).** Each level is about 1,100 m (five times the first versions). Use the existing obstacles in new mixes, about three times the robots, the same chests spread out, and a flag about every 120 m.
10. **Dangerous robots (2026-12-28).** Robots chase you after you pass and the cannon aims all round. About 8–10 hits wreck a car, with no self-heal; health comes back from pickups and new flags. Weapons: rapid-fire blasters, homing rockets, lasers. Destroyed robots stay destroyed after a wreck.
11. **New levels (2026-12-28).** A break from the robot stages to build Frozen Peak and Moon Base next. Robots as hard as the existing levels (about 55 in packs), real working prize parts (spiked wheels, hover pads), about 1,100 m each.
12. **Cloud Islands first (2026-12-28).** A helicopter body you can swap in on the build screen from the start; a Lift button; Cloud Islands is built before Moon Base.
13. **Shared robots (2026-12-29).** With two players, robots are tougher (about 1.6 times the health) rather than more numerous. One player's wreck doesn't stop the other's fight. "Start the level again" restarts for both. A health pickup heals both.
14. **Dino Volcano (2026-12-29).** The walking robot is a third body, won from the chest; it steps over anything up to 1 m. Touching lava puts you back at the last flag, with no wreck. The level ends with Snapjaw. Finishing Moon Base opens both Dino Volcano and Clankosaurus.
15. **Whispering Woods (2026-12-29).** A bit harder than Green Hills, easier than Dusty Dunes. Bridges sag and sway but never break; falling in the water puts you back at the last flag. The saw blade grinds robots harder than the drill, and only the drill breaks rocks. Green Hills opens both the Woods and Dusty Dunes. Snapjaw guards the gate; Chompbeetle comes later.
16. **Drive, stop, fight, go on (2026-12-29).** A pack holds the road with a glowing energy fence, which dies when its last robot falls. After a wreck, beaten robots stay beaten and the survivors of that fight are whole again. Robots hit about 1.5 times as hard. 6 to 8 fights a level, then Snapjaw. Green Hills first; the other six levels wait for the players' verdict. Clankosaurus is unchanged.
17. **Paint (2026-12-29).** Twelve colours, on two coats: the body and the parts. Paint belongs to the build and follows the player to every body. Orange and blue stay the players' own colours for names, health and the arrow, even on a repainted car. Two players may pick the same paint.
18. **Sound (2026-12-30).** Made in code first, with any sound replaceable by a recording in `sounds/`. Fighting sounds come first, then driving, then everything else, then each level's background. No music for now.
19. **Five lives (2026-12-30).** A player's fifth explosion in a level sends both players back to its start, with robots back and five lives each. Each player has their own five. Only explosions count. Clankosaurus's arena follows the same rule, so he is whole again too.
