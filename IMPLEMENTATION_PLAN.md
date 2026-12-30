# Build and Fight: the plan

What's left to build, and the decisions behind what's there. Finished stages are in `docs/PLAN_ARCHIVE.md`. How it felt to build them is in `.claude/DEVELOPER_LOGS.md`. `SPEC.md` is the first version's spec, with a note on what has changed since.

---

## Architecture in one page

```
client/   screens and buttons (HTML), drawing (Pixi), game loop, input, sound, network
shared/   parts, build rules, paint, levels, the whole simulation, tuning, messages
server/   static files, two-player rooms, saved profiles, fight notes
art/      SVGs and mounts.json, unpacked from the design by tools/
sounds/   recordings that replace the sounds made in code
tests/    unit (Vitest) and e2e (Playwright, in Safari's engine)
data/     the players' real saves (never in git)
```

Four ideas carry the whole build:

1. **The simulation lives in `shared/` and knows nothing about screens.** Tests drive real cars through real levels with no browser. It reports what happened as events; the client turns those into pictures, words and sounds.
2. **Each device runs its own car.** With two players, one device also runs the robots and the boss, and tells the other. The server picks which, and changes it if that device goes quiet.
3. **What moves by itself depends only on the time.** Trains and lifts need no messages, because both devices read the same clock.
4. **The server owns the saves.** Each is written to a temporary file and then renamed. The browser only keeps a copy for a quick start.

---

# Waiting for the family

Level bosses for the other levels, one at a time (Iron Express, Octobolt, Wreckmaster, Jack Springer, Chompbeetle), and a jump button, whose design is undecided. Nothing here has been tried by hand on a real iPad by Claude.

## Stage 21: Polish and hand-test pass
Goal: v1 ready for the family.
- Full iPhone pass, accessibility pass (contrast, labels, focus order), sound pass.
- Story-style `README.md`, `.claude/DEVELOPER_LOGS.md` up to date.
- The spec's 10-minute hand test with the child, notes captured.
Success Criteria:
- Full test suite and Playwright suite green.
- Every spec "done when" item ticked.
Status: Not Started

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

---

# Milestone 19: Sound (agreed 2026-12-30)

Every sound is made in code, so there is nothing to download and nothing to licence. A recording dropped into `sounds/` with the right name (`explosion.m4a`) is used instead. Claude can measure a sound but can't hear it, so a listening page (`/?gallery=sounds`) lets the family judge them.

- **Silent until the first tap**, as iPads require. Silent mode is respected.
- **Where it happens matters:** sounds fade and move left or right with distance. The other player's cannon and wreck are quieter than your own.
- **The mute button** is remembered on each device.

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

# Milestone 21: Tidy up and speed up (agreed 2026-12-30)

The whole codebase was read by four reviewers and the running game measured. It is mostly healthy: a frame takes about 2 to 3 of its 16.7 ms on the Mac, the simulation at most 0.14 ms, and nothing but a few drawing buffers leaks. So bugs come first, speed second, neatness third. No change to how the game looks, or how hard it is, beyond the bugs listed.

**Rules for this milestone:** a speed change stays only if measured before and after. A simulation tidy-up must give identical results (same events and positions on all 12 levels). Moving code and changing what it does are separate commits.

## Stage 91: Bugs players can meet
Goal: One explosion costs exactly one life and never skips the wreck; boost doesn't carry over a respawn; platform clock doesn't drift after a lost connection; overlapping screen changes can't leave a hidden drive running; the map works after the room has gone; garage changes made offline survive reconnecting; a second finger can't strand a dragged part; the screen fits after a resize; a friend restarting doesn't pull you off your win card.
Success Criteria: Each has a test that fails before the fix. Balance tests still pass.
Status: Complete

## Stage 92: A server that doesn't fall over
Goal: A missing file can't crash the game (reproduced); "Port is busy" is shown, before anything is rebuilt; a vanished iPad is noticed (heartbeat); saves are backed up at each start and never overwritten if damaged; messages have a size limit; pages from other websites can't connect; double "New game" leaves no room behind.
Success Criteria: Tests against a real server on a scratch data folder; real saves untouched.
Status: Complete

## Stage 93: Speed and battery
Goal: Simulation work per robot shared (prototype: 8 to 37% less on the long levels, identical results); robots off screen not redrawn; health panel written only when it changes; drawing stops in the garage and map; buffers and old paint jobs freed; sounds made without holding up the page; files sent compressed (1.1 MB to about 0.3 MB).
Success Criteria: Before and after figures for every change. Any that shows no gain is dropped. (Already dropped: separate drawing groups for the scenery, measured at no gain. Left out: putting far-off platforms to sleep, because it changes how Train Yard plays.)
Status: Complete. Dropped after measuring: jet bubbles, volcano cracks, crane lamps, backdrop specks (0 to 0.2 ms at best).

## Stage 94: Tidy the code
Goal: `driveScreen.ts` (962 lines) split into tips, scenery, cards and buttons; `main.ts` screen flow into its own testable module; `vehicle.ts` split; helpers copied between files (`swarm` x10, on-screen test x8, drawing scale x11) shared; dead code removed.
Success Criteria: Level data and simulation identical before and after; pictures of every level match.
Status: In Progress

## Stage 95: Tests and documents
Goal: `npm run test:quick` for everyday work, with `npm test` still running everything; test helpers shared; a README; SPEC.md corrected where the game has moved on; finished milestones moved to an archive.
Success Criteria: Quick tests under a minute; no test lost; a new developer can start from the README.
Status: Not Started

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
