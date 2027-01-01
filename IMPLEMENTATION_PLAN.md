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
Status: Complete

## Stage 95: Tests and documents
Goal: `npm run test:quick` for everyday work, with `npm test` still running everything; test helpers shared; a README; SPEC.md corrected where the game has moved on; finished milestones moved to an archive.
Success Criteria: Quick tests under a minute; no test lost; a new developer can start from the README.
Status: Complete

---

# Milestone 22: Sound button and new game (agreed 2026-12-30)

## Stage 96: A sound button on every screen
Goal: The on/off button that's in a level today is also on the start, together, garage and map screens. One setting for the device, remembered as now.
Success Criteria: Browser test: off in the garage is still off in a level and after a reload. It covers no other button at the six screen sizes.
Status: Complete

## Stage 97: Start the whole game again
Goal: "Start the whole game again" on the start screen. It puts a player back to a new save: starter parts, every chest shut, only Green Hills open, no flags or lives carried over. Names stay. Not possible by accident: it says what will be lost, and has to be held down for three seconds. The server first keeps a dated copy of the save, so a grown-up can undo it.
Success Criteria: Server tests on a scratch data folder: everything found is gone, the copy is there, and a failed copy means no reset. A device that was offline can't put the old build or parts back. Works while the others are in a level.
Status: Complete

# Milestone 23: Three players (agreed 2026-12-30)

The server and the simulation already keep players in a list. The screens assume one friend.

## Stage 98: A third player on the server and in the simulation
Goal: Player 3 has a save, a name and a colour. A room holds three. One device runs the robots for the other two, and hands over if it goes. Everyone's lives, restarts and win cards follow today's rules. Robots and the boss are tougher again with three.
Success Criteria: Simulated three-player rooms: join, drop out, come back, runner leaves, lives gone. One and two players give the same results as before. Existing saves untouched.
Status: Complete

## Stage 99: Three on every screen
Goal: Three player cards at the start; two friends in the together screen, garage and map; two friends' vehicles, arrows and health in a level; notices that name who; "waiting for" both.
Success Criteria: Browser tests with three devices. Nothing overlaps on the smallest iPhone. Frame time measured with three vehicles. Pictures checked.
Status: Complete

## Stage 100: Hard enough for three
Goal: Fights stay a struggle with three, and three can still get through.
Success Criteria: Balance tests with three bots on all 12 levels, and against Clankosaurus. One- and two-player balance unchanged.
Status: Complete

# Milestone 24: Weapons you build from pieces (agreed 2026-12-30)

## Stage 101: Pieces, and the workbench
Goal: A new kind of thing to find: a piece of a weapon. Pieces are in caches that look different from chests, and each player finds their own. The garage has a workbench with an outline of each weapon, filled in piece by piece. With the last one the player taps "Build it", and owns the part.
Success Criteria: Tests: a piece counts once for each player; a full set makes the part, exactly once; Stage 97's reset clears them; old saves load.
Status: Complete

## Stage 102: The laser cannon
Goal: A top-mounted weapon that fires a straight beam. It hits at once, goes through a line of robots, then recharges. Good against fast and flying robots. Seen and heard on every device.
Success Criteria: Works on car, helicopter and walker. Balance tests: better than a cannon at its own job, but no level can be won by holding Fire and driving.
Status: Complete, but for one thing the family has to decide: a full set of lasers or of launchers can't rush a level, but some mixes of three guns still can, in just under three minutes. Three ordinary cannons already could on four levels. Leave it, or limit the guns on one vehicle?

## Stage 103: The rocket launcher
Goal: A top-mounted weapon that fires slow homing rockets with a wide blast. Good against packs and big robots, poor up close.
Success Criteria: As Stage 102. A blast never hurts a player.
Status: Complete

## Stage 104: Hide the caches
Goal: Nine caches, one in each of the first nine or so levels, off the easy road. The map shows how many of a level's are found.
Success Criteria: Every cache reached and opened in a test, by each body or with parts the player must already have by then. Existing chests, robots and level ends stay where they are.
Status: Complete

# Milestone 25: What the players say (from 2026-12-30)

## Stage 105: Clankosaurus stays hurt
Goal: Nobody has finished the arena. When a player's fifth life goes, everyone still goes back with five new lives, but Clankosaurus keeps the damage he has taken. His shield is up again. He's whole again if you beat him, choose to start again, or leave.
Success Criteria: Tests: alone, together, and when someone leaves with no lives left. Simulated players who can't win on five lives do win after a few goes.
Status: Complete

## Stage 106: The helicopter stays where you leave it
Goal: Let go of Lift and the helicopter holds its height, so a thumb needn't stay on the button. A Down button lowers it, at the speed it used to sink. It climbs just enough to clear rising ground, then goes back to the height it was left at. Landed, it stays landed until Lift.
Success Criteria: Tests: holds height still and moving, over hills, gaps, wind and jets; lands; never above the level's ceiling. The fights and levels balanced for helicopters give the same results. Both buttons fit on every screen, with every other button.
Status: Complete

## Stage 107: Release notes
Goal: A page at /releases saying what's new in each version, starting with the last three. A version's number is Git's count of commits up to it.
Success Criteria: Tests: the address works with and without its last slash; every number and commit on the page matches Git; the page scrolls and reads well on a phone either way up and on an iPad.
Status: Complete

## Stage 108: Every tap fires
Goal: Each tap of Fire is a shot that very moment, like any shooter. Holding Fire still pulses as before. A shot is as strong as its gun has recharged: full after a rest, small when mashed, and seen and heard to be small on every screen. With two guns, taps take turns.
Success Criteria: Tests: every tap fires in the same step, even one shorter than a frame; a faster thumb gains little; no gun, tapped, rushes more than two of the eleven levels in three minutes, or beats Clankosaurus in under a minute and a half; friends' screens get the size of each shot.
Status: Complete

# Milestone 26: Big Grudge, the monster truck (planned 2026-12-30)

From the design canvas, "4. Second boss: Big Grudge" (project/BossTruck.dc.html). Agreed: a stop of his own halfway along the map; charges, jumps, throws dirt, snaps his jaw, and burns helicopters with his exhausts; a little easier than Clankosaurus; stays hurt when lives run out; the prize is monster wheels.

## Stage 109: Room for two bosses
Goal: The game stops assuming the only boss is Clankosaurus: the fight, its messages, the health bar, the win card and the map ask which boss it is. What every boss shares (health, mending, staying hurt, following another device) is in one place.
Success Criteria: Nothing changes to play. Every Clankosaurus test passes as it is, and his fights last as long as before.
Status: Complete

## Stage 110: The stadium
Goal: A dirt arena with the design's crowd, stands, floodlights, adverts, stacked tyres and squashed cars. Its own stop on the map, beside the road, without a number, so no other level changes its number. Finishing Deep Sea or Giant's Playroom opens it, for anyone who already has as well.
Success Criteria: Looks like the design on every screen size. Runs as smoothly as the other levels. Everything open today stays open. The squashed cars can be driven over by every body and nobody gets stuck.
Status: Complete

## Stage 111: Big Grudge himself
Goal: The truck from the design, moving: turning wheels, tyres that go flat, snapping jaw, flaming exhausts, a red engine that glows when it can be hurt, and a big finish when he's beaten.
Success Criteria: Matches the design side by side. Each attack's warning can be told from the others. Reduce Motion is respected.
Status: Complete

## Stage 112: The fight
Goal: Pop a tyre, with a gun or much faster with a drill or saw, and he slumps: the red engine can be hurt until he pumps it up again. Five attacks, each with a warning: a charge that stuns him if he hits the wall, a jump, thrown dirt, a snapping jaw close up, and exhaust fire at anyone above him. The last works on helicopters only.
Success Criteria: Tests for every attack and how to dodge it, alone and with two and three players, and for a reload. Every body can win with starter parts. Standing still, hanging back or hovering doesn't win. Skilled simulated players take less time, or fewer goes, than against Clankosaurus; clumsy ones still win in the end.
Status: Complete

## Stage 113: Monster wheels
Goal: Everyone in the fight wins them when he falls, and they're saved to each player. Bigger than any other wheel: they roll over rocks, logs and gaps that stop a normal car, and squash Zipbugs. Heavier and slower to get going.
Success Criteria: Winning gives them once, and the garage has them. Every level can still be finished with them, no level can be rushed with them, and nothing gets stuck. Starting over takes them away.
Status: Complete

## Stage 114: All together
Goal: Join it up, set how hard he is, and check it on every screen.
Success Criteria: All unit and browser tests pass. Every vehicle, the tallest included, fits through every low place in every level. A release note says what's new.
Status: Complete

---

# Milestone 27: Named players (approved 2026-12-30)

Saves belong to a person, not to a slot. Today "Player 1" on any device is the same save, so children share what they find without meaning to. A game still holds three at most: any three. Starts once Milestone 26 is finished.

## Stage 115: A save for each person
Goal: The server keeps any number of players, one small file each, with an id of its own that never changes when the name does. Today's three saves become the first three players, with everything they've found. Create, rename, start again and delete; deleting keeps a copy.
Success Criteria: The three real saves (tried on copies) come through with nothing lost, and running it twice changes nothing. Every save is backed up before it is first changed. Ids and names from a device are checked, and no id can reach a file outside the saves folder. There's a limit on how many players can be made.
Status: Complete

## Stage 116: Seats in a game
Goal: Joining gives you one of three seats. Colour comes from the player's favourite; if it's taken, whoever joined second gets a spare one for that game. A player who is already playing on another device can't be picked, and the screen says so; reloading or losing Wi-Fi on the same device still gets you straight back in.
Success Criteria: Any three of many players can play together, and every test for two and three players passes. Two devices can't use one save at once. Nobody is locked out by a device that went to sleep.
Status: Complete

## Stage 117: Who's playing?
Goal: The start screen has a drop-down list of names, with "New player" last: type a name, pick a favourite colour, go. Each device remembers who played last. Rename, delete and "Start the whole game again" work from the list, for one player or everybody.
Success Criteria: Works by touch, keyboard and screen reader on every screen size, with one player or twenty. Deleting asks first. Two players can't have the same name.
Status: Complete

## Stage 118: All together
Goal: Move the family's saves over, and check it all on several devices at once.
Success Criteria: All unit and browser tests pass. A release note says what's new and what to do first.
Status: Complete

---

# Milestone 28: No safe places (approved 2026-12-31)

Two safe places the kids have found: hovering over Rumbleballs and Zipbugs, which can't reach up, and standing behind a flag, which a pack never goes past (`Packs.roomFor`).

## Stage 119: Rumbleballs and Zipbugs jump
Goal: Both leap at a vehicle in the air above them, helicopter or flying car, each with a warning first. Boingo's leap reaches as high as you can fly too.
Success Criteria: Hovering still over either one gets you hit, at any height you can fly. Moving away during the warning dodges it. They can be shot in the air, and a Rumbleball that misses is dizzy for a moment. They still take turns to attack. A car on the ground meets nothing new.
Status: Complete

## Stage 120: Flags don't stop robots
Goal: A pack chases you back past its flag, as far as the ground lets it. If you shoot from somewhere it can't reach, it backs off out of range.
Success Criteria: No spot behind a flag, in any long level, lets you beat a pack unhurt. Coming back at a flag is still safe: the pack goes home first. No robot is left somewhere nobody can reach, which would keep its fence shut for ever.
Status: Complete

## Stage 121: All together
Goal: Set how hard it is with the kids' own vehicles, and check it with two and three players.
Success Criteria: Every fence can still be won by those vehicles. All unit and browser tests pass. A release note says what's new.
Status: Complete

## Stage 126: Every vehicle keeps its own parts
Goal: Fix two bugs the players found. Parts put on one vehicle went on all of them, and came off all of them. And parts were sometimes gone after leaving the garage.
Success Criteria: The car, helicopter and walker each keep their own parts, springs and paint. Old saves start each one from the parts they shared, so nothing is lost. A vehicle is as it was left whichever way you leave the garage, quickly or not, and after the Wi-Fi drops. The page counts a build as saved only when the server says it's on disk.
Status: Complete

---

# Milestone 29: Easy, Medium, Hard (approved 2026-12-31)

Hard is the game as it is in Version 113. Medium is one step easier and Easy is two. Prizes, chests and levels are the same on all three.

More players always means a harder game, for each of them. The nine steps, hardest first (the family's order):

1. Hard: three players, two, alone
2. Medium: three players, two, alone
3. Easy: three players, two, alone

So even Medium with three is easier than Hard alone. "Hard alone" is Version 113.

## Stage 122: Three strengths
Goal: One table holds every difference: how many robots, how hard they hit, how often they attack, how much health they have, and the same for both bosses. Starting numbers: Medium has about a quarter fewer robots, hitting about a quarter less hard. Easy has about half as many, hitting about half as hard, with longer between attacks. Every fence keeps at least two robots, and Snapjaw stays at the gate.
Success Criteria: Hard plays exactly as before, step for step. Fewer robots means the same ones are missing on every device. Every fence still opens, and no robot belongs to a fence it isn't at.
Status: Complete

## Stage 123: Choosing it
Goal: Each player picks theirs, and it's saved with their name. It shows at the start and on the map, and can be changed between levels at any time without losing anything. Today's players stay on Hard; new ones start on Medium.
Success Criteria: Works by touch, keyboard and screen reader on every screen size. Old saves load. A change counts from the next level started, never in the middle of a fight.
Status: Complete

## Stage 124: Together
Goal: A shared game is played at the easiest level among its players, and says so. Someone joining or leaving changes it from the next level started.
Success Criteria: The nine steps come out in that order when measured, in wrecks for each player (five of them send everyone back to the start, so that is what a player feels). Every device in a level has the same robots, including after a reconnect or when another device takes over running them.
Status: Complete

## Stage 125: All together
Goal: Tune Medium and Easy with test drivers in the starter car and the kids' own vehicles. Fight notes record the difficulty.
Success Criteria: Wrecks and damage drop clearly from Hard to Medium to Easy, in every level and for both bosses. Even on Easy, nobody finishes a level by rushing past the fences. All unit and browser tests pass. A release note says what's new.
Status: Complete

---

# Milestone 30: Five new robots (approved 2026-12-31)

The names and looks come from the design canvas's "New robots" page (`NewRobots.dc.html`, robots 10 to 14). The cards' rules were written without knowing the game, so how each one fights is our own (Decision 32). One for each of levels 7 to 11.

They take the place of some robots in the packs that are there now, so a level gets more interesting and not more crowded. Starter parts are always enough. Every attack warns first, and every robot has a moment when it's weak. All five work with one to three players, on Easy, Medium and Hard, and against cars, helicopters and walkers.

## Stage 127: Room for new robots
Goal: Everything that lists the robots (health, messages between devices, drawing, tips, sounds, gallery, thinning for Easy and Medium) takes a new kind in one place each. The five drawings come in from the design, moving as they do there.
Success Criteria: All five stand in the gallery (`/?gallery=robots`) and match the design. No level has changed.
Status: Complete

## Stage 128: Chatterbox and Rivetron
Goal: Chatterbox (Giant's Playroom) winds up, clatters after you biting, and jumps at helicopters; when it runs down it's helpless. Rivetron (Skyscraper Site) keeps its distance and fires three aimed rivets, then reloads.
Success Criteria: Each can be dodged and beaten by a car, helicopter and walker. Nobody is safe hovering over a Chatterbox. Rivets don't go through floors.
Status: Complete

## Stage 129: Stormpuff and Saucerer
Goal: Stormpuff (Cloud Islands) hangs over you and strikes straight down where the ground glows. Its cloud soaks up half of every hit until somebody rushes past and blows it away. Saucerer (Moon Base) lifts you in its beam and slams you down; hits from anyone, or wiggling, break the beam.
Success Criteria: A vehicle with no booster can still beat a Stormpuff, more slowly. A friend can free someone from a beam. Nobody is lifted into a ceiling.
Status: Complete

## Stage 130: Moltworm
Goal: Moltworm (Dino Volcano) tunnels after you as a glowing bump that nothing can hit, bursts up beneath you in an arc, then lies there out of breath.
Success Criteria: Moving off while the ground bubbles saves you. It reaches helicopters. It never needs lava, so a fence whose pack has one can always be opened.
Status: Complete

## Stage 131: Into the levels
Goal: Each goes into its own level: one alone first, where there's room to learn it, then in packs with the others. A tip the first time you meet each one.
Success Criteria: Levels 7 to 11 are about as hard as before, by wrecks, and the nine steps of difficulty stay in order. Just driving still never gets there. Every device sees the same robots.
Status: Complete

## Stage 132: All together
Goal: Sounds, all tests, a look at every screen size, and a release note.
Success Criteria: All unit and browser tests pass.
Status: Complete

---

# Milestone 31: Silly weapons (approved 2026-12-31)

Ten new weapons from the design canvas (Weapons page), all built from parts. With the cannon, laser cannon and rocket launcher that makes thirteen. A vehicle carries two kinds at most, and each kind is strong against some robots and weak against others, so what you bring matters. Released all together: refilling chests need the new parts to give.

Robot groups: flyers (Buzzbolt, Stormpuff, Saucerer), armoured (Blockhead, Snapjaw, Rivetron), chargers (Zipbug, Rumbleball, Chatterbox), jumpers and diggers (Boingo, Moltworm). Strong is about 1.5 times the damage, weak about half, never nothing.

| Weapon | Fits | Does | Strong | Weak | Its four parts |
|---|---|---|---|---|---|
| Cannon | top | as now | - | - | (starter) |
| Laser cannon | top | as now | flyers | armoured | as now |
| Rocket launcher | top | as now | armoured | chargers | as now, five |
| Banana Boomerang | top | hits going out and coming back | flyers | armoured | Fork, Elastic, Banana bunch, Base |
| Pie Thrower | top | cream in the eyes: shots go wide | armoured | jumpers | Spring arm, Pie tin, Cream, Cherry |
| Snowman Maker | top | frozen as a snowman until it melts | jumpers | chargers | Snow tank, Fan, Top hat, Carrot |
| Plunger Launcher | top | sticks, and drags the robot to you | armoured | jumpers | Rubber cup, Tube, Rope, Wheel |
| Bubble Blaster | top | floats small robots away; slows big ones | chargers | jumpers | Soap tank, Horn, Bubble wand, Pump |
| Big Punch | nose | knocks robots flying | jumpers | flyers | Glove, Big spring, Punch box, Trigger |
| Slime Squirter | nose | slow and sticky | chargers | flyers | Flask, Goo, Nozzle, Cork |
| Boom Box | top | everything near dances instead of fighting | jumpers | chargers | Left speaker, Right speaker, Handle, Mixtape |
| Quack Mines | back | drops ducks that go bang behind you | chargers | flyers | Rubber duck, Fuse, Duck pond, Ramp |
| Popcorn Popper | top | a wide spray, best close up | flyers | armoured | Corn, Popping pot, Striped tub, Chute |

## Stage 133: Chests that refill
Goal: Three purple chests in each of the 11 long levels. They refill for a player who reaches the gate, and only then. A chest gives a missing part: about half the time for the weapon the player picked at the workbench, otherwise for any other unfinished one. With every part found they repair the vehicle.
Success Criteria: Every chest reached and opened in a test. Never a part already owned. Restarting, running out of lives or leaving doesn't refill. The real saves keep every piece and weapon (tested on copies). Each player in a shared level gets their own.
Status: Complete

## Stage 134: Two kinds, strong and weak
Goal: A vehicle takes two kinds of weapon at most, with a friendly message for a third. The three weapons we have follow the table. The garage shows what each is good against, the map shows each level's robots, and strong and weak hits look different.
Success Criteria: The server refuses a third kind too. A saved vehicle that breaks the rule loses nothing from the collection. No robot is immune to anything. Not told by colour alone.
Status: Complete

## Stage 135: Room for ten more
Goal: Shared shapes for the new weapons: parts, pieces, art from the canvas, the workbench with twelve weapons, and robots that can be blinded, frozen, dragged, bubbled, slowed, thrown or set dancing. An effect wears off, and the robot then shrugs it off for a while, so nothing is held for ever. Bosses take the damage but not the effects.
Success Criteria: Effects work the same for one, two and three players. A robot never ends up in a wall, off the level, or behind its own fence where it can't be beaten.
Status: Complete

## Stage 136: Banana, pie and popcorn
Goal: Banana Boomerang, Pie Thrower, Popcorn Popper, with sounds.
Success Criteria: Each works on all three bodies and beats every kind of robot in a test, slowly if weak.
Status: Complete

## Stage 137: Snowman, plunger and bubble
Goal: Snowman Maker, Plunger Launcher, Bubble Blaster, with sounds.
Success Criteria: As 136.
Status: Complete

## Stage 138: Punch, slime, music and ducks
Goal: Big Punch and Slime Squirter on the nose, Quack Mines on the back, Boom Box on top, with sounds. Ducks hop up at flyers and the punch reaches up, so neither can leave a player stuck at a fence.
Success Criteria: As 136, with each the only weapon on the vehicle.
Status: Complete

## Stage 139: All together
Goal: Balance all thirteen on the nine difficulty steps, all tests, every screen size, a release note.
Success Criteria: The difficulty steps stay in order and about where they are. No weapon is best everywhere. The right pair clears a level clearly better than the wrong pair, and the wrong pair can still finish. All unit and browser tests pass.
Status: Complete

---

# Milestone 32: World 2 (approved 2027-01-01)

Ten new levels from the design canvas (World 2 page), numbers 12 to 21, each with its own animated backdrop, its own twist on driving, and a new working part in its chest. They follow every rule the first eleven have: 1,100 to 1,300 m, a flag every 120 to 140 m, 6 to 8 energy fences, Snapjaw at the gate, three purple chests, starter parts always enough for a car, a helicopter or a walker.

World 2 has a map screen of its own. Finishing Dino Volcano opens it; beating Clankosaurus isn't needed. Clankosaurus keeps his star and loses his hidden number 12.

Each level has a main group of robots, which makes up about half its robots. What's in a purple chest keeps its rule (half the time the player's pick), but the other half now leans towards two weapons that are strong in the *next* level. Level 21 mixes all four groups.

| # | Level | The twist | Main robots | Chests lean to | Prize, and what it does |
|---|---|---|---|---|---|
| 12 | Sugar Rush | Jelly bounces you over chocolate rivers; toffee is sticky | Jumpers: Boingo, Moltworm | Banana, Popcorn | Toffee tyres: cling to the steepest hills, and toffee can't slow them |
| 13 | Spooky Manor | Dark: you see what your headlights, the pumpkins and the moon light up | Flyers: Stormpuff, Buzzbolt | Bubble, Slime | Ghost engine: after a hit you go see-through, and nothing hurts you for a moment |
| 14 | Lost Temple | Outrun a giant boulder; hop the spike pits | Chargers: Rumbleball, Chatterbox | Launcher, Pie | Tank tracks: slow, but nothing shoves you about |
| 15 | Pirate Cove | Decks tilt with the waves; cannons fire from the ships | Armoured: Rivetron, Blockhead | Snowman, Punch | Boat hull: floats across water |
| 16 | Crystal Caverns | Ride runaway mine carts | Jumpers: Moltworm, Boingo | Plunger, Launcher | Crystal lamp: lights the dark, and its flash dazzles robots |
| 17 | Robot Factory | Conveyor belts push you along or back; presses come down in time | Armoured: Rivetron, Blockhead, with Zipbugs off the belt | Quack, Slime | Helper bot: flies beside you and zaps robots |
| 18 | Funfair Frenzy | Loop the loop | Chargers: Chatterbox, Rumbleball | Laser, Banana | Turbo booster: a longer, harder push |
| 19 | Pixel Planet | Block platforms, and power-up boxes to bump | Flyers: Saucerer, Buzzbolt | Pie, Plunger | Rewind button: once per flag, a wreck winds back three seconds instead |
| 20 | Castle Siege | Drawbridges, and catapults throwing fireballs | Armoured: Blockhead, Rivetron | Laser, Popcorn | Battering ram: hit robots at speed and they come off worse |
| 21 | The Mothership | Gravity pads: drive on the ceiling | All of them, Saucerers most | Boom Box, Quack | Gravity flipper: everything goes light for two seconds, for huge floaty jumps |

Kindness rules: a loop too slow to finish rolls you back to try again, with a road round it. Presses and the boulder warn first, and a squash is a hit, not a wreck. Falls into chocolate, sea, moat or spikes put you back at the last flag. On the ceiling, left and right still mean left and right on the screen.

## Stage 140: Room for World 2
Goal: The second map and the way between the two; ten levels and ten prizes in the lists; the chests' lean; shared shapes so levels can be built side by side.
Success Criteria: Real saves load with nothing lost (on copies). Nothing open gets locked. A level not built yet says "Coming soon". The map works on the smallest iPhone.
Status: Complete

## Stage 141: New ways to drive
Goal: The physics of the twists on test tracks first: jelly, toffee, tilting decks, conveyor belts, presses, the loop, and upside-down gravity. These are the risky part.
Success Criteria: A car, a helicopter and a walker get through each in tests, with starter parts and with monster wheels. Nobody is ever stuck. Two devices agree where everything that moves is.
Status: Complete

## Stage 142: Sugar Rush, Spooky Manor, Lost Temple
Goal: Three levels with backdrops, twists and prizes. Release.
Success Criteria: Every body finishes. Can't be rushed without fighting. Every chest reached. Side-by-side pictures match the design. The prize does what it says in tests.
Status: Complete

## Stage 143: Pirate Cove, Crystal Caverns, Robot Factory
Goal and Success Criteria: As 142. Release.
Status: Complete

## Stage 144: Funfair Frenzy, Pixel Planet
Goal and Success Criteria: As 142. Release.
Status: Complete

## Stage 145: Castle Siege, The Mothership
Goal and Success Criteria: As 142. Release.
Status: Complete

## Stage 146: All together
Goal: World 2 on the nine difficulty steps, starting at about Dino Volcano's level and climbing gently; the new prizes tried in the old levels; speed of the busiest backdrops.
Success Criteria: The steps stay in order. No new prize lets an old level be rushed or a boss be beaten easily. All unit and browser tests pass.
Status: Complete, but for the speed of the backdrops on a real iPad, which only the players can tell us

---

# Milestone 33: Ammunition, and weapons that wear out (agreed 2027-01-01; starts after World 2)

Why: once every weapon is built there's nothing left to build towards, and we can't add weapons for ever.

The family's rules:
1. Purple chests hold weapon pieces while there's still a weapon to build. With every weapon built, they hold ammunition parts too.
2. Blue ammo caches in every level hold ammunition parts, and only for weapons the player has built.
3. The workbench gets an ammunition page: make a charge from its two parts, then press Reload there to load it. There's no reloading out in a level.
4. A charge lasts about half a level. An empty weapon can't be used until it's reloaded. A weapon taken off remembers what it has left.
5. A weapon takes 5 reloads. When the ammunition from the 5th runs out it breaks at once: "Weapon Ruined". It's unbuilt, and its pieces turn up in purple chests again.

What we add (the boss rule was agreed by name):
- A weapon comes loaded when it's built, so it has six charges in all. Weapons the players have now start loaded, with all 5 reloads to go.
- Running dry is a pit stop: the garage already brings you back to your last flag.
- The cannon never runs out and never breaks. With every weapon aboard empty or ruined, a small pop-gun comes up that never runs out, so nobody is stuck at a fence.
- Two of the same weapon share one tank, and empty it twice as fast.
- The garage and the drive screen show how much is left, and the last charge before it's ruined glows red.
- With no weapon built yet, a blue cache mends the vehicle.
- A pit stop in a boss fight doesn't mend the boss. (Until now, leaving did.)
- Six blue caches a level. Two weapons fired all the time need about 7 parts a level (10 reloads over 3 levels).
- Purple chests stay at three a level. The plan said five, on the guess that three could never keep up with weapons being ruined. Playing 60 careers of 80 levels through the real rules says otherwise (`tests/unit/economy.test.ts`): it's ammunition that limits how fast weapons wear out, so about one is ruined every three levels, and three chests replace it with room to spare. A new player has all twelve after about 25 levels, once through both worlds. With five it would be 13, and the fun of collecting would be over by half way.

The two parts of each charge:

| Weapon | First part | Second part |
|---|---|---|
| Laser cannon | Red ruby | Jar of sparks |
| Rocket launcher | Rocket fuel | Fireworks |
| Banana Boomerang | Ripe bananas | Bouncy string |
| Pie Thrower | Pie crust | Custard |
| Snowman Maker | Snowballs | Coal buttons |
| Plunger Launcher | Wooden stick | Sticky glue |
| Bubble Blaster | Bar of soap | Rainbow water |
| Big Punch | Boxing tape | Bounce powder |
| Slime Squirter | Water | Green crystals |
| Boom Box | Disco ball | Drumsticks |
| Quack Mines | Duck eggs | Fizzy powder |
| Popcorn Popper | Corn cobs | Butter |

(Names from the first list that were also weapon pieces, such as Battery and Rubber duck, were changed: two different things with one name would muddle a child.)

## Stage 147: The rules
Goal: Ammunition parts, charges, reloads and ruin, in the rules, the saves and the server.
Success Criteria: Real saves load on copies with nothing lost. Every weapon starts loaded. The server decides, so a reload or a shot can't be counted twice, and a lost connection doesn't give ammunition back or take it.
Status: Complete

## Stage 148: Running out
Goal: Shots use ammunition; gauges on the drive screen; the pop-gun; "Weapon Ruined".
Success Criteria: A charge lasts about half a level with each weapon, measured. Nobody is ever stuck at a fence. Works for three players.
Status: Complete

## Stage 149: The ammunition page
Goal: A page on the workbench to make charges and reload, with 24 drawn parts.
Success Criteria: A six-year-old can see what's missing. Fits the smallest iPhone. Works by keyboard.
Status: Complete

## Stage 150: Blue caches
Goal: Six blue caches in every long level, and a boss who stays hurt through a pit stop.
Success Criteria: Every cache reached by a car, a helicopter and a walker. Blue looks nothing like purple.
Status: Complete

## Stage 151: All together
Goal: Balance over twenty levels in a row: weapons built, used, ruined and rebuilt. Release.
Success Criteria: A new player still finishes the collection. Nobody runs out of things to fire for a whole level. The nine difficulty steps stay in order. All unit and browser tests pass.
Status: Complete

---

# Milestone 34: The game goes online (agreed 2027-01-01, except for where)

Today the game lives on the Mac, and only works for devices on the same Wi-Fi while `npm run play` is running. After this it has an address of its own that works anywhere, all day, with a passcode at the door.

**Where.** One small computer, always on, with a disk for the saves. We agreed on Fly.io in Johannesburg, and then found that Fly.io closes Johannesburg by the end of March 2027 and offers it to nobody new. Measured from home, there and back: a server in South Africa 20 to 50 ms, London about 190, Frankfurt about 200. So there are two choices, and Stage 154 is where we find out:

- **Fly.io in London** (preferred if it plays well). Fly.io looks after the computer. Your own car never waits for the server, so playing alone hardly changes. A friend's car is seen about a fifth of a second later than at home.
- **A plain server in Johannesburg** (Vultr has them, at about $6 a month). Quick, but its updates, its certificate and its safety are ours to look after, for ever.

One, and not several: a game in progress lives in the server's memory, and the saves are files, so a second copy would be a second world. Vercel can't do it, because it ends live connections after a time limit.

**What it costs.** About $5 to $7 a month in London, at Fly.io's prices on 2027-01-01:

| | A month |
|---|---|
| The computer: shared-cpu-1x with 512 MB, in London ($3.69 × 1.135) | about $4.20 |
| A 1 GB disk, and its daily copies (the first 10 GB of copies are free) | $0.15 |
| Data sent: three players use 0.36 GB an hour (measured), at $0.02 a GB in Europe; at most $0.12 if Africa's price applies | $0.25 to $1.30 for 30 hours |

The game needs 98 MB of memory with three players in a level (measured), so 512 MB is plenty.

**What only a grown-up can do.** Open the Fly.io account, put in the card, sign in once on the Mac, and choose the passcode. I never see the card or the account's password.

## Decided

1. **One passcode for everybody.** Agreed: one for family and the friends you trust with it. Anybody who has it sees the list of players, and could play as any of them or delete one. Deleted saves are always kept, so that can be put right.
2. **Once it's online, that's the only real game.** Agreed, at home as well. Two places to play would mean two sets of saves that drift apart. `npm run play` stays, for trying out new versions on a practice copy. The price of this: no internet at home, no game with the real saves.
3. **What is it called?** Chosen: `buildandfight.fly.dev`, if Fly.io still has it free, and if Stage 154 settles on Fly.io. Anybody can see the name, so the address says what the door page doesn't: that there's a game here. It names no child, and the door is what keeps people out. An address of our own can be added later, and costs whatever the name does.

## Stage 152: A lock on the door
Goal: Nobody gets to the game, the players' names or the live connection without the passcode.
How: A small page in the game's own style asks for it. A device that gets it right is remembered for about a year, with a signed cookie that the page's own code can't read. Changing the passcode asks every device again. Wrong guesses are limited: 10 in a quarter of an hour from one address and 100 an hour altogether. A device that's already in is never held up by somebody else's guessing. Guesses at a game code are limited too. The passcode lives in Fly.io's secrets, and never in the code or in git. Search engines are asked to stay away.
Success Criteria: Without the cookie, every address but the door and the health check gives nothing away: tested one by one, the live connection too. Started for the internet with no passcode, or one that's easy to guess (fewer than three different words), the server refuses to run. At home with `npm run play`, nothing has changed. The door works on the smallest iPhone, by keyboard and with a screen reader. A security review finds nothing serious.
Reviewed 2027-01-01: nobody got past it. The four small gaps it found are closed.
Only if we choose the plain server: listen to this computer alone and not the whole internet (`HOST`), close every port but the web's, and have whatever stands in front overwrite the header named in `ADDRESS_HEADER`, never `X-Forwarded-For`.
Status: Complete

## Stage 153: Saves that survive anything
Goal: A mistake, a fault or a lost disk costs a day at most.
How: Three nets. The server keeps a dated copy of every save each day for 30 days, on its own disk. Fly.io copies the whole disk daily, kept for 30 days and not the usual 5. And `npm run fetch-saves` (made in Stage 155, once we know where) brings a copy to the Mac, for the day the account itself is the trouble. When it's told to stop, the server finishes what it's writing first.
Success Criteria: Each of the three is used to bring saves back, for real, on a practice copy. Stopping the server in the middle of saving never loses or damages one. A full disk is reported and damages nothing.
Status: In Progress

## Stage 154: Playing from far away
Goal: Three players in three houses have as good a time as three on one sofa.
How: The game was tuned for home Wi-Fi: a friend's car is drawn a tenth of a second late, to hide small hiccups. We play it with the delays and lost moments of home fibre and of a phone's connection, and let that tenth stretch by itself when a connection is bad.
Success Criteria: With 50 ms and 200 ms there and back, wandering as real ones do, friends' cars glide, shared robots die once, fences open for everybody, and carts, lifts and presses stay in step. It settles London or Johannesburg. Coming back after ten seconds without a connection works. Measured, and watched.
Outcome: **London is good enough for three children in three houses on home internet.** Played by real pages and by pretend players over a pretend road to London (190 ms there and back, with a quarter of a second lost every ten). Everything shared comes out the same on every screen: robots die once, fences open for everybody, bosses are beaten once. A friend's car is seen 0.46 s late (0.1 s at home, 0.12 s from Johannesburg) but glides. Somebody who isn't running the robots sees their hit count after 0.4 s. A phone connection to London works, but friends' cars stop for up to 0.7 s, 8 to 15 times a minute. After ten seconds without a connection everybody is back in the same game with the same robots, though one that was destroyed during the gap can have to be destroyed again. What pretend players can't say is how it feels: that's for the first evening with a practice copy.
Status: Complete

## Stage 155: The first journey out
Goal: A practice copy online, with pretend players and no real saves.
How: A recipe for the server (`Dockerfile`, `fly.toml`) that leaves out `data/`, the design folder and the tests. `npm run release` puts a new version up: it refuses with unsaved work, with failing tests, or while somebody is playing, because a new version takes the game away for a few seconds and ends any game in progress. The recipe itself says `ONLINE=1`, so a forgotten passcode means no game and not an open one. If the game crashes, Fly.io starts it again. If it only hangs, Fly.io notices but does nothing, so it needs a small watchdog of its own that ends it, to be started again. `npm run set-passcode` asks for the passcode without showing it, and hands it to Fly.io. Bringing back a save needs the game stopped and its disk still in reach: the computer is told to run `sleep` for an hour instead of the game, `npm run bring-back` is run on it, and the next release puts the game back. To be tried on the practice copy.
Needs: The Fly.io account, and your go-ahead before anything goes up.
Success Criteria: Eleven wrong passcodes, each with a made-up `Fly-Client-IP`, are still counted as one guesser. The address works on an iPad at home and on a phone that isn't on the Wi-Fi. It's still there after a day, and after being restarted. Two releases in a row work, and so does going back to the one before. What it uses matches the sums above.
Status: In Progress

## Stage 156: Moving house
Goal: The players' real progress is online, and they play there.
How: With the game on the Mac stopped, a copy of `data/` goes up. The originals stay on the Mac, untouched. Everything is compared, player by player. Only then is the new address given out.
Needs: Your go-ahead on the day, with nobody playing.
Success Criteria: Every player has exactly the weapons, parts, ammunition, levels, builds and paint they had. `npm run play` says where the real game is, and uses practice saves. There's a page for grown-ups on how to release, go back, bring back a save, change the passcode and switch it all off. Release note for the players.
Status: Not Started

**What could go wrong, and what then.** A fault where the server lives: the game is off until it's mended, or goes back to the Mac with the last fetched saves. The passcode gets out: change it, and every device asks again. A bigger bill than expected: the computer can't grow by itself, so only data could do it, and the sums say that takes a lot of playing.

**Not in this:** accounts and passwords for each player, friends finding each other without a code, and more than three in a game.

---

## Decisions (agreed 2026-12-27)

1. **Profiles.** Three household profiles, Player 1 (orange), Player 2 (blue) and, since Stage 98, Player 3 (green), pickable from any device. A room refuses the same profile twice.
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
19. **Five lives (2026-12-30).** A player's fifth explosion in a level sends both players back to its start, with robots back and five lives each. Each player has their own five. Only explosions count. Clankosaurus's arena follows the same rule, so he is whole again too. (Changed the same day: see 24.)
20. **Order of the next features (2026-12-30).** The sound button everywhere, then starting the whole game again, then a third player, then weapons built from pieces, so the weapons are balanced once, for one, two and three.
21. **Starting the whole game again (2026-12-30).** It asks each time whether to clear one player or everybody. The server keeps a copy of each save first.
22. **Player 3 (2026-12-30).** Green.
23. **Weapons built from pieces (2026-12-30).** The laser cannon needs four pieces (Green Hills to Frozen Peak) and the rocket launcher five (Train Yard to Cloud Islands), one in each level, in caches that look different from chests. Each player finds their own. Each weapon goes where a cannon would. The names can change if the players have better ones.
24. **Clankosaurus stays hurt (2026-12-30).** Nobody was finishing him. Running out of lives no longer mends him: the next five lives start from the damage already done. Starting again by choice, or leaving, still does.
25. **The helicopter stays where it's left (2026-12-30).** Lift takes it up, Down takes it down, and with neither it keeps its height, so nobody has to hold a button all level.
26. **Version numbers (2026-12-30).** A release's number is how many commits Git has up to it (`git rev-list --count`). Commit the release first, then add its note to `client/releases/index.html` in a commit of its own, so numbers skip.
27. **Every tap fires (2026-12-30).** Taps never wait for the gun. Full-strength taps would have let 8 to 10 levels of 11 be rushed and the rocket launcher beat Clankosaurus in 12 seconds, so a shot is as strong as its gun has recharged. The new guns gain the most from tapping (1.2 times holding).
28. **Big Grudge (2026-12-30).** A side stop without a number, opened by Deep Sea or Giant's Playroom. A little easier than Clankosaurus, and he stays hurt when lives run out. Everyone in the fight wins monster wheels, once. A car stood on its nose now turns back over by itself, in every level.
29. **Named players (2026-12-30).** Progress belongs to a named person, picked from a list, and three can play together. A player already playing on another device can't be picked. Each has a favourite colour; a clash gives the second to join a spare one for that game. No passwords. Saves stay as files on the Mac: a database only if the game goes on the internet. What is already mixed together in the old saves stays together.
30. **Easy, Medium, Hard (2026-12-31).** Nine steps, hardest first: Hard with three, two, alone; then Medium the same; then Easy. So more players is harder for each of them, which it wasn't before. Hard alone is Version 113. Saves from before are Hard, new players Medium. Together, a level is played at the easiest of their settings.
31. **One vehicle, one set of parts (2026-12-31).** The car, helicopter and walker don't share parts or paint any more: a change to one never touches the others. This replaces "paint follows the player to every body" in 17. A walker found after this starts with the parts everybody has.
32. **Five new robots (2026-12-31).** The canvas gives the names and looks; how they fight is ours, because the cards were written without knowing the game. Moltworm digs through any ground rather than swimming in lava, and Rivetron walks. One robot for each of levels 7 to 11, in place of some already there.
33. **Silly weapons (2026-12-31).** Two kinds of weapon to a vehicle; more than one of the same kind is fine. Drills, saws and grabbers don't count. Purple chests refill, and what's in them is partly the player's pick and partly luck. This replaces "found in level N" on the canvas, and one fixed piece to a chest in 23. The rocket launcher keeps its five parts.
34. **Ammunition and ruin (2027-01-01).** Every weapon but the cannon runs out. Two parts make a charge, and charges are loaded only at the workbench. When the fifth reload runs out the weapon is ruined, and its pieces go back into the purple chests. Blue caches hold ammunition only, and only for weapons the player has built. Purple chests stay at three a level. Leaving a boss fight no longer mends him, or you; this replaces the last line of 24.
