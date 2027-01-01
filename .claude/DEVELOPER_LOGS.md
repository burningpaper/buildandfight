# Developer logs

A running trail of what changed, why, and what we chose. Newest first.

---

## 2027-01-02 — Stage 155, the half at home: Packing for London

Everything the game needs to live on the internet, made and rehearsed here. Nothing has been sent anywhere yet.

**The suitcase is packed by name.** `.dockerignore` keeps out everything, and then lets eight things in. A list of what to leave out would only need one forgotten line to send the children's saves to somebody else's computer.

**Rehearsed without the stage.** There's no Docker on this Mac, so we built the same folders by hand, with the same Node, and started it. It fell over at once: the server reads `art/mounts.json`, and nobody had packed `art`. Better here than there.

**A dog that watches the clock.** Fly.io notices when a game hangs, and then does nothing: it only starts programs again that have ended. So a second thread looks for a heartbeat every five seconds, and after six looks without one it ends the game, to be started again. It counts looks and not seconds, so a computer that was only paused isn't punished for it.

**Is anybody playing?** A new version ends every game in progress, so `npm run release` asks first. The answer is how many children are online, which is nobody else's business, so the server only tells a program on its own computer. Anyone outside gets the door.

**The passcode never touches a file.** `npm run set-passcode` doesn't show it, checks it by the server's own rule, and passes it on where other programs can't read it.

---

## 2027-01-01 — Stage 154: Half a second to London

Fly.io is closing Johannesburg, so the game may have to live in London. Is that too far for three children in three houses? Nobody wanted to guess.

**A pretend road.** `tests/support/farAway.ts` sits between a page and the real server and holds everything up: a little for home, 190 ms there and back for London, and now and then it loses something, so that all goes quiet and then comes at once. It lives with the tests, and a test checks that nothing in the game imports it.

**What was already right.** Nearly everything. Each device drives its own car, one of them runs the robots, and the carts go by a shared clock. So from any distance, in all 21 levels, robots died once, fences opened for everybody and bosses were beaten once. We expected the clock to need mending, because it takes no notice of how long a message travels. It didn't: everybody is late by nearly the same amount, and from London, carts agree to within about 25 cm.

**What wasn't.** Friends' cars. They were drawn a tenth of a second late to hide hiccups, and London's hiccups are longer: 8 to 17 jumps a minute, some of 1.7 metres. Now the tenth stretches to what the last twelve seconds needed, up to 0.3 s, and a car that has fallen behind hurries instead of jumping. No jumps at all now, and at home nothing changed: still 104 ms. The price is that a friend in London is seen 0.46 s late instead of 0.26. Smooth and a bit late beats prompt and jerky, because cars never bump into each other here.

**The friend who floated behind the train.** A friend is drawn in the past and the train in the present, so from London they sat 2.3 metres from their place on the wagon. Now a move says what you're riding and where on it you are, and your friends draw you there on their own train. Shots wait for the car too, so they leave the gun and not the air in front of it.

**The question nobody answered, which somebody had.** Twice in a full run, a page from London sat for two minutes waiting for Player 2 to turn up in the list. Alone, the same test passed every time. We decided an answer had been lost on the way, hammered the connection two hundred times to catch it, and wrote that down as the reason. It wasn't. The test before it had renamed Player 2 to sixteen wide letters, to see whether they fit, and never changed it back. The clue was in the order, not in the network.

What we built while we were wrong is still worth having: if the server has nothing to say for eight seconds after a question it always answers, the page gives that connection up and makes another. On the internet a connection can die without either end being told.

**Left alone.** A hit on a robot takes 0.4 s to show from London, unless your device is the one running the robots. We could flash the robot at once, but then it would flash for hits that a shield stopped. And after ten seconds with no connection, a robot somebody destroyed while cut off can stand up again, once: the device running the robots knows better. That happened in 2 of 12 tries, from near and far.

---

## 2027-01-01 — Stage 152: A door, and somebody paid to kick it

At home the front door is the Wi-Fi password. On the internet there isn't one, and behind it are children's names. So the server now has a door: one page, one passcode, and a signed cookie that lets a device in again for about a year. At home there's no door, and none of it runs.

**No accounts, and no second secret.** The cookie's key is made from the passcode. Change the passcode and every old cookie stops working, with nothing else to remember or lose.

**Ten guesses, then a rest.** A hundred an hour for the whole world. Somebody determined could use those up and keep a new device waiting, but devices already in never notice.

**Then another agent tried to break it.** It couldn't get past, but it read the page's source, and there was our own comment: "the door of the game on the internet". The page that gives nothing away said what was behind it. The test had used a stand-in page, so it couldn't have noticed. Now it reads the real one.

**"password123" used to be good enough.** A hundred guesses an hour is 876,000 a year, and that's further down the list of favourite passwords than most people would like. Now it wants three different words.

**A passcode of three dinosaurs was no passcode at all.** Tidying up what's typed removes everything but letters and numbers, so an emoji passcode became an empty one, and an empty one meant "at home", with no door. Now what was really typed is looked at first.

---

## 2027-01-01 — Stage 153, the server's half: Yesterday, kept for a month

Every start used to replace the one spare copy, so a mistake noticed a day late was there for good. Now each day's saves get a folder of their own in `data/copies/`, for thirty days.

**It looks every hour, and doesn't wait for midnight.** A Mac is asleep at midnight. Looking often and doing nothing is simpler than being on time, and it means a copy that failed is tried again without any code for that.

**Thirty copies, and not thirty days.** If the game is off for a month, or the clock is wrong, counting days would throw away the only good copies there are. And nothing old goes until something new is safely there.

**Bringing one back is for a bad day.** So `npm run bring-back` won't work while the game runs (a running game would write its own saves over these), and it keeps what it replaces.

**Ctrl+C, once, arrives twice.** Under `npm start`, the terminal tells the server to stop and npm passes the same press on a millisecond later. "A second press stops at once" would have made every stop a rude one. Two within 150 ms are now one.

**`tsx` was an impatient middleman.** It passes the signal on, and if the server hasn't answered within about 60 ms it kills it outright. We tried it with a busy program, and it never got to run its goodbye. So `start` and `play` now run `node --import tsx`, with nobody in between. Whatever starts the server online should do the same.

**A disk filled to the last byte.** A real one, 4 MB, made for the purpose. The save stayed whole and the player was told, but until now a failed write left its half-written file behind, taking up the last of the room. Now it's cleared away.

---

## 2027-01-01 — Stages 147 to 151: The day the pies ran out

One of the players had built all twelve weapons, and then there was nothing left to build towards. More weapons would only put that off. So now they run out, and after five reloads they fall to bits, and the collecting starts again.

**How big is a charge?** "About half a level", the family said. The players' own fight notes answered it: 721 fights, 106 seconds of fighting in a typical level, and nearly everyone fits two of the same gun. So a charge is 80 seconds of firing with a pair.

**Nobody can be cheated, or cheat.** The page counts its own shots, as it always has. What it tells the server can only ever lower what's left, and only for the same load of the same weapon. So news can come late, twice or in the wrong order and do no harm. A reload carries the number of reloads before it, and a double tap loads one.

**The pop-gun.** An empty gun at a shut fence would be the end of the game. So when nothing aboard can fire, a red barrel with a cork in it springs up. It has half a cannon's punch and never runs out. A test opens the first fences of three levels with nothing else.

**The boss had to change his mind again.** Leaving his fight used to mend him, which would have made reloading pointless. Now he stays as hurt as you left him, and so do you: the garage isn't a free repair.

**We said five purple chests, and we were wrong.** The guess was that three could never keep up with weapons wearing out. Then we played sixty careers of eighty levels through the real rules. It's ammunition that limits how fast weapons wear out, and not firing. Three chests give a new player everything after about 25 levels, once through both worlds. Five would do it in 13, and half the game would have nothing left to find. That sum is now a test (`tests/unit/economy.test.ts`).

**Blue means go.** Purple chests are hidden; blue boxes stand on the road, just past a fence, when there's time to breathe. At a chest's reach a helicopter missed 114 of 120, so a blue box opens for whoever passes over it. For a player with no weapon there's no ammunition to find, so it mends a quarter of the vehicle. All of it, six times a level, would have been far too kind.

**Safari keeps the keys.** Click a button there and the keyboard goes nowhere, so Escape stopped closing the workbench. The dialog now holds the focus itself. It took a test that goes the whole way round to notice.

---

## 2027-01-01 — Stages 144 to 146: Loops, pixels, drawbridges and a ceiling to drive on

The last four of World 2's ten levels, each again in a folder of its own.

**Funfair Frenzy.** Five loops, and not one of them is solid: go in fast enough and you're carried round, go in slow and you roll back. Each miss asks for a little less next time. The camera holds still on the loop while you go round it. One robot decided how hard the whole level felt: with a Rivetron at the entrance, playing alone on Hard went from 3.6 wrecks to 5.3.

**Pixel Planet.** A game inside a game, with jumping in it and no jump button. Yellow spring blocks do the jumping, with the same sums that Sugar Rush's jelly uses. Bump a box from below and it's yours, though your friends still get their own go. The Rewind button remembers the last three seconds of where you've been, and looks for somewhere safe along it: not over a pit, nor in lava, nor beside a boss.

**Castle Siege.** Pirate Cove already knew how to throw a cannonball and mark where it lands, so the catapults share that code, and a red cross means the same thing in both levels. A rising drawbridge never squashes anybody. It tips you gently back to its hinge.

**The Mothership.** Turn a car upside down and its nose points the wrong way. So on the ceiling a vehicle is now the mirror image of itself: nose to the right, guns, flames and headlights to match. Robots learned to live up there too. Every hall ends with a pad that never goes dark, and anyone who runs out of ceiling floats down unharmed. The Gravity flipper only ever takes weight away, and stops helping six metres up, so it can't carry anybody over a fence.

**All ten together.** On Hard, three players are wrecked between 5.9 times (The Mothership) and 8.3 (Castle Siege), against 6 or 7 in Dino Volcano. The new prizes were tried on both bosses. The Helper bot does most, and Big Grudge still takes more than four minutes.

**Whoever flies never hides.** A test makes sure nobody can stand where robots can't get at them. Ground robots hide from such a place. Buzzbolts never had to, and now the same is said of Saucerers.

---

## 2027-01-01 — Stage 143: Tipping decks, runaway carts and a robot factory

Three levels where the ground won't keep still. They were built at the same time, each in a folder of its own, and each found something the others needed.

**Pirate Cove.** The ships' decks tip with the waves, and everything loose rolls downhill, you included. A deck that turns moves fast at its ends and hardly at all in its middle, so what's under a wheel now gives its speed *just there*. The cannons glow first, and a red cross marks where the ball will land. The prize is a boat hull, which floats.

**Crystal Caverns.** Eight mine carts over chasms, all on the shared clock, so three iPads see the same cart in the same place. A lamp goes green when one is in. The robots worked out how to jump aboard. Helicopters keep their height over a chasm, or they'd have dropped out of sight and flown under every fight. The prize is a lamp, and its flash dazzles whoever is in front.

**Robot Factory.** Belts carry you on, or back, and some change their minds; lamps blink first. Presses come down on a steady beat with 1.3 seconds of red lights and a growing shadow. Being squashed costs some health and makes you flat as a pancake for a moment. Presses squash robots too, and leading one under is the best trick in the level.

**A prize has to feel like one.** The Helper bot first did so little that swapping a gun for it nearly doubled your wrecks. Its zaps went from 5 to 7. At 9 it beat a real cannon, and a test said so.

On Hard, for three, two and one players: Pirate Cove 7.4, 4.4, 8.0 wrecks; Crystal Caverns 7.6, 4.8, 4.1; Robot Factory 8.0, 5.0, 7.1. Playing alone is the uneven one. It gets its own look when all of World 2 is balanced together.

---

## 2027-01-01 — Stages 140 to 142: World 2 opens

Ten new levels arrived from the design studio at once. Built one after another they'd have taken days, so most of this story is about building them side by side.

**Room first.** Before anyone drew a lollipop we made the places things go. A level's special trick is a *twist* (`shared/sim/twists/`); a prize that does something of its own is a *gadget* (`shared/sim/gadgets/`). Each is one file behind one small interface, and the run calls it at the same moments every step without knowing what it does. Every level got a file for its data, twist, view, backdrop, colours and words, all empty. An empty one says "Coming soon" on the map. Then each level could be somebody's whole job.

**The hard physics first, too.** A loop seen from the side crosses itself, and a car on the ceiling has every idea of "up" wrong. Both were tried on test tracks before any level needed them. The loop has nothing solid in it: go in fast enough and you're carried round like a roller coaster, or you roll back and the next try asks for a little less. Upside down, every vehicle has its own `down`, and everything that used to assume it now asks.

**Nobody stuck behind the dinosaur.** World 2 opens after Dino Volcano. Clankosaurus is the hardest fight there is, and a whole world shouldn't wait on him. He lost his number for it (Sugar Rush is 12) and got a star. With two maps, the map now opens on the world you were just in.

**Sugar Rush.** Jelly throws you higher the further you fall, towards the next landing. On jelly, a walker that let go of everything could bob there for ever; a balance test found it before a child did. The level came back once for being too kind. More robots didn't fix that, only who stood beside whom.

**Spooky Manor.** The dark is one layer with lights cut out of it (`client/src/render/darkness.ts`), and it's never pitch black. Everything that can hurt you carries a light of its own, so the dark is a mood and not a trick. The Ghost engine gives you a second and a half of being a ghost after a hit, then needs nine to recover.

**Lost Temple.** Three players, one boulder: whoever wakes it picks a speed the slowest friend can outrun, tells the others, and after that the shared clock rolls it. Being caught is a hit and a shove. It never gets you twice.

**What the last run caught.** A second map means one more button, and on a small iPhone a friend with a very long name pushed the sound button off the edge. Names wrap now. The test that counts the garage's prizes works the number out from the game, because every level adds one.

Purple chests in World 2 lean towards two weapons that are strong in the *next* level, when they aren't giving the one you picked.

One morning's false alarm: nine tests timed out at the same minute, each after seven minutes. The Mac had gone to sleep. Long runs are wrapped in `caffeinate` now.

---

## 2026-12-31 — Stages 134 to 139: Ten silly weapons, and two at a time

The design canvas had bananas, custard pies and rubber ducks on it. The rule from the family was sharper: two kinds of weapon on a vehicle, and each good against some robots and poor against others, so somebody has to *think* before they drive off.

So there's one small table (`shared/weaponStrengths.ts`). Robots come in four groups: flyers, armoured, chargers, jumpers. A weapon does half as much again to one group and half to another. Never nothing: a fence stays shut until its last robot falls, and a robot nobody can hurt would shut it for good. The cannon is the same against everybody, and so are bosses. The garage shows it, the map says who's waiting, and a good hit goes POW while a poor one goes tink.

Seven of the ten also play a **trick** (`robots/tricks.ts`): cream in the eyes, snowman, dragged on a rope, floating in a bubble, flung, slimed, dancing. One at a time, and then the robot shrugs them off for four seconds, or a Boom Box would hold a whole pack still for ever. The device that runs the robots runs the tricks, and they travel with the robot, so everybody sees the same snowman. Each weapon is one file in `shared/sim/silly/`: how it fires, and how its shot flies.

Then the balancing, which taught us three things.

**The third gun.** Ducks on the back let a car race through eight levels of eleven without stopping. We made them weaker, twice, and it hardly mattered. On their own they rushed nothing. The trouble was that the nose and back had never held a gun before, so ducks and two cannons made three. The laser already had the answer: every other gun aboard slows it down. Punch, slime and ducks do the same now (`slowerEach`).

**The dance.** Three seconds of dancing, four of rest: with the Boom Box nobody got hurt at all. It's 1.8 seconds now.

**What the level's made of.** Our levels are an even mix, so on most of them the right pair helps a little. Over all eleven it's wrecked a third less. Where one group rules, it's plain to see: Skyscraper Site takes 310 seconds and 3 wrecks with pies and plungers, 383 seconds and 6 wrecks with lasers and bananas. `balance-pairs.test.ts` holds that.

A few decisions to know about. Popcorn and the Boom Box can't beat Clankosaurus alone: they don't reach, and he mends faster than they hurt. Bring a cannon too. The tests fire each weapon from all three bodies, and send a car with nothing else on it against every robot. The ladder was measured again after the new chest ledges went in: 6.9, 5.3, 5.3 on Hard, 3.3, 1.9, 1.1 on Medium, 0.7, 0.2, 0.1 on Easy.

One false alarm worth remembering. A test car with a Big Punch "got stuck" for fifteen minutes on Skyscraper Site, and it looked as if a robot had been punched somewhere nobody could reach. Played back, the car was fine. It was the test driver, circling below a robot it couldn't see.

---

## 2026-12-31 — Stage 133: Chests that refill

Nine purple chests, nine pieces, two weapons: that added up when every chest had one piece's name on it. With twelve weapons there are 49 pieces and nowhere near 49 good hiding places. So the names came off. There are three chests in each long level now, 33 in all, and **the server decides what's inside at the moment one opens**: half the time a missing piece of the weapon you picked, otherwise a missing piece of any other. Never one you have. Find all 49 and a chest mends your vehicle instead.

They fill again for you, in that level, when you reach the gate. Not on a restart, not when your lives run out, and not when your sister gets there first. The save remembers which are open (`openedCaches`) and what you're working towards (`goal`). Old saves have neither, and lose nothing.

A chest with a surprise in it is harder to get right when the Wi-Fi drops. Ask twice and you mustn't get two pieces; lose the answer and you should still hear what it was. The page keeps a list of chests it has asked about. When it's back, any the server already has as open did arrive, so the pieces we hadn't heard of were theirs. The rest are asked for again.

Finding 24 new places took longer than the code. A robot pilot drives past each chest, turns round and comes back, in a car, on monster wheels, in a helicopter and on legs. In Deep Sea it threw out three: the current carried the helicopter clean over one, another couldn't be reached at all, and Snapjaw wrecked the car at the third.

The workbench is a list and one big picture now, instead of two cards side by side. The star marks what's next, by shape and not just colour.

---

## 2026-12-31 — Stages 127 to 132: Five new robots

The design canvas had a page of robots nobody had built: giant wind-up teeth, a rivet gun on legs, a thundercloud with one eye, a flying saucer in a wizard's hat and a worm made of lava rock. Each card came with rules. The family told us to ignore them, since the canvas has never seen the game, and to go with our gut.

Good thing too. The card says Moltworm swims in lava. But our lava rises, and falls, and isn't there at all for half the level, and a pack with a worm in it holds a fence shut. No pool, no worm, no way through. So **Moltworm digs**. It follows as a glowing bump that nothing can hit, bubbles, and bursts up under whoever stayed put.

The others got the same question: what does the player *do* about it? **Chatterbox** can't turn on the spot, so you make it miss until its spring runs out. **Rivetron** is the first robot that wants to be far away, so you chase it while it reloads. **Stormpuff** strikes where the ground glows, and its cloud soaks up half of every hit until somebody boosts past. **Saucerer** lifts one player, which makes the others the rescue party. None of them spares a helicopter: we test each at 3 and 9 metres up.

No new fields travel between devices. All five are told in the numbers robots already had, so the messages didn't change. The one new word is `Prey.rushing`, worked out on each device from whether a car is boosting.

They took the place of robots already in levels 7 to 11, so the packs are no bigger. Then the ladder was measured again. Rivetron was the trouble: three rivets, times the pack's bonus, made Skyscraper Site the worst evening of the week. Its rivets went from 13 to 8. The nine steps now read 7.0, 5.2, 4.9 on Hard, 3.3, 1.9, 1.2 on Medium and 0.8, 0.2, 0.1 on Easy: within half a wreck of where they were.

Three bugs caught along the way. A Rivetron leaning on a wall poked its barrel through and shot out of the far side. Two Saucerers could have fought over the same car. And the best one: a worm with no room to land beyond its fence turned round and leapt the *other* way, so leaning on the fence was perfectly safe. The test driver who never fires found that, by surviving. Now it comes down short instead.

Volcano's balance turned on where the worms stand, not how strong they are: nine mixes of health and bite changed almost nothing, and giving one hill its Rumbleball back fixed it.

The drawings are in `client/src/render/laterRobots/`, one file each, and stand in the gallery under "Later five".

---

## 2026-12-31 — Stages 122 to 125: Easy, Medium, Hard

The family asked for three difficulties, and then gave us the exact order: nine steps, from Hard with three players down to Easy alone. More players should be *harder*. We measured the game as it stood, and it was the wrong way round. Robots take turns to attack, so three friends shared out the hits one child would have taken, and brought three times the guns.

So one table now holds all nine steps (`shared/sim/strength.ts`): how hard robots hit, how long they wait between turns, how much health they have, and how hard a boss hits. Hard alone is all ones, which is the game as it was, step for step. On top of that, some robots stay at home on Medium and half of them do on Easy (`shared/level/thinned.ts`). They're picked by a rule and never by chance, so every iPad agrees who's missing.

**What to measure** was the real question. We began with damage, and tuned until it rose with every player. Then the test cars in teams were being wrecked twice as often as alone: the damage came in bursts. Five wrecks send everybody back to the start, so wrecks are what a child feels. By that count, for each player and level, the steps are 6.9, 5.3, 4.4 on Hard, 3.7, 2.0, 0.9 on Medium, and 0.8, 0.2, 0.1 on Easy. `difficulty-ladder.test.ts` plays two levels nine times over to keep them in order.

Bosses got the same treatment by hitting harder, never by resting less: the design says at least 2.5 seconds. Big Grudge needed more health for a team than Clankosaurus.

**Together**, a level is as hard as the easiest player's setting, and the map says whose. The server fixes it when the level opens and again when it restarts, never in between. A device that guessed wrong starts its level again from the same flag.

The price: the team tests used to allow 6 wrecks each, from when friends made it easier. They now allow 24, for starter vehicles on Hard. That's a rough evening for three new players, and the reason new players start on Medium.

---

## 2026-12-31 — Stage 126: The parts that walked off

Two reports came in, minutes apart. Fit a drill to the car, and the helicopter grows one. And: "leaving the garage doesn't fully save the state of the vehicle. Parts seem to disappear when you return."

**The first was how it was built.** There was one vehicle in the save, and the Car, Helicopter and Walker buttons only changed its body. Now the save holds three (`Profile.builds`), and `Profile.build` is still the one in use, so nothing that drives, draws or shares a vehicle had to change. An old save starts all three from the parts they shared. That happens when the save is read, not at the first switch, or the car's next new part would have leaked across one last time.

**The second had three causes**, and we made each happen in a browser before touching anything.

The garage kept the car's wheels and springs, and the helicopter's turbo rotor, in its own pocket while you tried another body. Leave the garage and the pocket was emptied: monster wheels came back as plain ones. Separate vehicles cure that by themselves.

Then the Wi-Fi. A build changed while it was off waited to be sent, but only for as long as that player stayed chosen. Go back to the start screen, or close the page, and the server's older copy won.

The third was the sly one. A build counted as saved once it was *sent*. An iPad that has dozed off has a connection that looks fine and leads nowhere. The parts went into it, the iPad reconnected, and the server said "here's your car", without them.

So the server now answers `buildSaved` when a build is on disk. Until then the page keeps it, in the browser too, and sends it again. One trap there: an unsent change from Monday must not flatten what was built on another device on Tuesday. So the page also notes what the server had *before* the change, and one left from an earlier visit only counts if that is still what the server has.

Leaving the garage normally, quickly or slowly, by the map, a level, the start screen, a reload or closing the page, was never broken. `tests/e2e/garage-leaving.spec.ts` leaves by all of them, with all three vehicles.

---

## 2026-12-31 — Stages 119 to 121: No safe places

The kids had found two. Park a helicopter over a Rumbleball, and it sat there fuming while you emptied your cannons into it. Or stand just behind a flag, where no robot would come.

**Overhead.** Zipbugs and Rumbleballs now crouch, glow, and leap (`robots/leap.ts`). They aim at where you are when the crouch ends, not where you'll be, and that's the whole game: hang still and you're hit, fly on and you're not. A Rumbleball that misses lands dizzy. A leap with nowhere to land drops back where it started. A Boingo's leap used to stop at 5 m; now nobody can fly over it.

**Behind the flag.** That was our own rule, from the day a Boingo hopped onto an arch nobody could reach and kept its fence shut for ever. The rule was right about the arch and wrong about the flag. So each pack now works out its road (`robots/road.ts`): back from the fence for as long as every step could be driven both ways, ending at a cliff, a ledge or lava. Shoot from beyond that and they don't stand there and take it. They back off out of range and wait (`robots/hiding.ts`).

There was a third place nobody had told us about. A Rumbleball stopped 12 m short of a car on a slope and never charged, for ever. It comes closer now.

A fourth we made ourselves, and caught in time. Buzzbolts were free to follow you up a ledge, but kept flying at the old height, inside the rock. Nobody could hit them, so the fence stayed shut for good. Beside you, they now fly over whatever you're over.

The first joined-up version was too much for the starter car: 20 wrecks where 16 is the limit. The trouble was that every wreck healed the pack, four times over, so whoever was losing kept starting again. We tried letting it heal once. The starter car was happy, and two laser cars began winning levels at full speed without stopping, which is the very thing the fences are for. So: twice, a hair longer between attacks (4.35 s), and a longer dizzy spell for a Rumbleball that misses.

Hovering over a pack now costs about 190 damage a fight, up from 87. Over all eleven levels, with test pilots who never dodge, Player 2's helicopter went from 17 wrecks to 31, Player 1's car from 23 to 22, and the starter car from 82 to 94. Every fence can still be won.

One more trap, and it was ours: a test walker fell in front of the same train for ten minutes, because its falls and the trains had the same rhythm. Children look before they step. The test pilot now waits a bit longer after each few falls.

---

## 2026-12-30 — Stages 115 to 118: Everybody gets a name

"Player 1" was a slot, and slots don't care who's sitting in them. A child on the iPad and a child on the phone could both be Player 1, and each kept finding the other's drill in their garage. So a save now belongs to a person.

The ids stayed. `p1`, `p2` and `p3` are still those files, untouched, and everyone new gets `p` and ten random letters. An id becomes a file's name, so only small letters and digits get through. The list of players is simply the list of files: there's no index to fall out of step. Before the first change, every save is copied into `before-named-players/`. That folder doubles as the note saying the move is done, so it only gets its name once the copies are inside.

Two devices can't be the same person any more. The hard part was not locking anybody out. An iPad that comes back from sleep opens a new connection before we've noticed the old one die, so a device never blocks itself. A player is taken when you press Play, not when you look at their name in the list, and let go when you're back at the start.

Colour used to come with the slot. Now it's a favourite, and three friends may all like green. The first to join keeps it. The others get a spare for that game, and nothing in their save changes.

---

## 2026-12-30 — Stage 114: Mind your head

"There are tunnels the walker can't get through. You may want to check that." We did, and it was worse than it sounded. Four low roads, three in Green Hills and one in Frozen Peak, stopped every walking robot dead. On paper there was half a metre to spare. But a robot bobs as it walks and a helicopter dips its nose to go, and nobody had measured them moving. The arches are now 3.4 m high instead of 2.7.

That led down into the cave. Its step had been catching slow cars by the tail for days. Rounding the corner off seemed obvious and made it worse, because it gave the car more to rest on. A shorter drop onto a slope worked: 10 hang in 468 tries, not 82. Then a heavy car with no engine couldn't get back out, because the slope had eaten its run-up. So the pit grew too. Frozen Peak had the same trap where a car rolls off the tunnel's roof, and its hidden box moved 7 m along.

`headroom.test.ts` now drives the seven tallest vehicles through every low place, both ways.

---

## 2026-12-30 — Stage 113: Wheels you have to win

Monster wheels are half as big again as anything else in the garage. They crunch logs, climb kerbs and flatten Zipbugs. They also take three seconds to get going, so they're a different car, not just a better one.

One of them was a problem. A car with a monster wheel at one end could rush Whispering Woods 6 times in 10. Slowing it down didn't help, and left it stuck at the Skyscraper's swinging girders. Taking away the extra pull unless both wheels match brought it down to 1 in 5, the same as any other odd pair.

The server gives the prize in the same save as the win, so a flat battery can't lose it.

---

## 2026-12-30 — Stages 109 and 112: A second boss

Clankosaurus was written as *the* boss. Now a boss is a page of numbers (`BossSpec`): how much he can take, which attacks he picks near and far, and how long he warns you. Big Grudge is the second page.

Pop a tyre and he slumps on his engine, and that's when he can be hurt. Leave him and he pumps it up again. He charges, jumps, throws dirt and snaps. Hover over him and he drives underneath to breathe fire. That last one took some doing: at first nobody ever saw it, because he never bothered to go and stand below.

The strangest find wasn't his fault. A car knocked onto its nose could stay balanced there for nineteen seconds, with no button that helped. The game only rescued cars that were properly upside down. Now anything tipped past 60 degrees and still for two seconds gets put back, in every level.

---

## 2026-12-30 — Stage 111: Big Grudge himself

The drawing arrived whole: one purple truck, one svg. A puppet needs joints. So it was cut into sixteen groups, and a second drawing made for what the design never shows: a tyre with no air in it, and what's behind that jaw.

The first question was where his code should live. Clankosaurus's rig, view and last moments were all written as if there would only ever be one boss. Adding "if it's the truck" to each would have worked, and nobody would have dared touch it again. Now a boss has a *look* (`bossLook.ts`): its puppet, its dust, its bangs, and the few things only it draws. The view, the marks and the flying bits are shared, and read their sizes from the boss's data sheet. Clankosaurus's gallery came out the same to the pixel, before and after.

When a tyre pops he slumps, and the red core has to end up exactly where shells hit it. Tipping him round his back wheel slid it nearly 40 cm forwards. So he tips round the core itself, and it comes straight down. A test holds the drawing to the numbers, both ways round.

Every warning has a pose and a mark of its own: arrows, a ring, a splash, a row of teeth, a column in the air. Reduce Motion stops the shaking and flashing and keeps all of those. One new sound, a pump, because the nearest one we had was already his engine revving.

---

## 2026-12-30 — Stage 110: A night at the stadium

The stadium could already be driven round, but it was wearing Green Hills. Now it's night. Two floodlights, eight rows of fans jumping up in five waves, a wall shouting CRUNCH! and TURBO TYRES, and his own angry eyes on the big screen.

The design puts the floor low on the screen. The game doesn't: the ground sits higher, and rises again as the camera pulls back in a fight, so the wall of adverts would have been buried. Everything moved up, and three rows of fans went. The design's jets of flame went too. In this fight, fire is something to run from, so it can't also be decoration.

Five waves of fans would have meant five full-screen pictures. A painted layer can now cover just a strip of the screen, so they cost about as much as two.

The squashed cars have no shape of their own. They take the ground's line over the hump, so what you see is always what you drive on.

On the map, there was no room between the rows on the smallest phone: 41 px, for a stop that needs 44 before its name. So Big Grudge went past the bend instead, on a spur. Drawing it turned up an old slip. The road was measured while the stops were still popping in, so it sat about 18 px low until something redrew it. It now goes through their middles from the start.

---

## 2026-12-30 — Stage 108: Trigger finger

Until now the Fire button was a tap you left running. Hold it and the cannon pulsed; mash it and, most of the time, nothing happened, because the gun was still counting to 0.6. Every shooter teaches you the opposite: press, bang.

The obvious fix took a minute and broke the game. With every tap a full shot, Player 1's car could be driven flat out through eight of eleven levels, and ten with a laser. The rocket launcher beat Clankosaurus in twelve seconds. All that work on making children stop and fight, undone by a thumb.

So every tap fires, but a shot is only as strong as the gun has recharged. Rest, and it's the full thing. Mash, and it's a rattle of little ones: smaller on screen, higher and quieter, with a smaller blast. The first try gave each quick shot a fixed least size, which paid whoever had the fastest thumbs, or two of them. Going by the charge doesn't.

Tuning was touchier than expected. Letting tapped cannons do just 10% more than held ones took the rushed levels from two to six. So cannons do the same either way, and it's the feel that changes. The laser and the launcher do 20% more tapped, which suits guns somebody spent nine levels building.

A tap can also be shorter than a frame, and a second thumb can land before the first lifts. Either would vanish if the game only looked at whether the button was down, so presses are counted instead.

---

## 2026-12-30 — Stage 107: Which one have we got?

"I don't see up and down buttons, do I need a hard refresh?" The buttons weren't in the game yet, and there was no way to tell from the sofa. Now there is: `/releases` lists each version and what changed, newest first. The page is built along with the game, so the version at the top is the one this Mac is serving.

The numbers come from Git, which was already counting. Version 104 is the 104th commit. A note can't know the number of the commit it's part of, so a release is committed first and its note straight after. That's why the numbers skip. A test asks Git whether every number on the page is true.

It's plain HTML with no script. The game locks its page so it can't scroll or zoom, and a page for reading needs both, so the colours and fonts moved into `tokens.css`, which the two share, and the locking stayed behind. The server also learned that `/releases` means `/releases/`.

---

## 2026-12-30 — Stage 99: Room for one more

The game had a word for the other player: "the partner". One word, one person, written into every screen. With three playing, the third child would have been in the room, in the level and in the fight, and on nobody's screen. Worse, if the first friend's Wi-Fi blinked, a device decided there was no one left to talk to and stopped telling the third anything.

So "the partner" became a list, and everything that asked for one now asks for everyone. The garage waits for all of them and says who's slow. The map shows them both. The code used to disappear once two had met; now it sits in the garage in an empty place, "One more can join", because the third child always turns up late.

The hard part was a phone 220 pixels tall. Two friends' health had to fit where one's did, so theirs are smaller and stacked. Then a test went looking for anything covering anything else, and found the trouble was older than the third player: in the arena the boss's panel lay over the sound button, and "Waiting for Player 2" lay over the boss. Those are fixed for everyone.

With two friends driving close together, each has a name overhead. The first version made the names part of the page, like the arrows. Measured, the names cost more than the third car did: about 20% more work with them, 8% without. Drawn with the world instead, the third player costs about 10%.

---

## 2026-12-30 — Stage 106: Thumbs off

To fly the helicopter you held Lift. Not to climb: just to not come down. A level takes about two minutes, and that's a long time to press a thumb against an iPad.

Now it stays where you leave it. Lift takes it up, a new Down button takes it down, and with neither it holds its height.

"Holds its height" turned out to need an opinion. Its height above what? Above the ground, and it would dive into every gap between the Cloud Islands. Above nothing in particular, and it would fly into the first hill. So it remembers a height in the sky, climbs just enough to clear rising ground, looking half a second ahead, and settles back afterwards. Wind and bubble jets can carry it higher, and it stays where they leave it. Once landed, it stays landed.

Down sinks at exactly the speed it used to sink when you let go. That was deliberate. All the fights and levels were balanced by practice pilots who flew by letting go of Lift. They press Down now, they fly the same as ever, and everything we'd worked out about how hard the game is still holds.

The proof we liked best: press Lift once, then only ever hold right. With the robots away, it gets to the end of all ten levels we tried without a wreck.

---

## 2026-12-30 — Stage 105: He remembers

We'd made Clankosaurus twice as hard because the children were beating him with ease. Then we gave everyone five lives. Each was a fair idea, and nobody checked what they did to each other. The word from the sofa: nobody can finish the level.

They were right, and it was worse than hard. We sent sixteen simulated players in with five lives each, good drivers and bad ones, in the children's own vehicles and the starter car. None of them won. Even the one that reads every warning and dodges every attack ran out of lives with a little of him still to go, and then the arena made a brand new dinosaur.

So now he stays hurt. Lose your fifth life and you all go back to the start with five more, but the health bar is where you left it. His shield is up, and he doesn't mend while you're gone. The same good driver now wins on the second or third go, and a clumsy one in either child's own vehicle takes five to nine.

It's one number, the share of his health still to go, and it rides along with the message that sends everyone back. The device whose player ran out sends it, the server passes it on, and each new arena starts from there. If somebody taps the garage button with no lives left, the number goes too, so the friend still fighting doesn't lose everybody's work.

Choosing "Start again" still makes him whole, and now the question says so.

---

## 2026-12-30 — Stages 101 to 104: Some assembly required

Until today everything in the game came whole. You drove into a chest and out came a drill. The laser cannon and the rocket launcher don't work like that: they're scattered over nine levels in nine purple boxes, a battery here, a set of fins there, and nobody hands you anything until you've got the lot.

A box is never on the easy road. One is down a hollow under Green Hills. Most are up on ledges, and you have to drive past, turn round and come back. A practice car, helicopter and walker each had to open all nine before we believed it could be done. Each player finds their own, because nothing starts a fight in a family like one lens between three.

The workbench in the garage shows an outline of each weapon, filled in as the pieces arrive, with the name of the level where each missing one is hiding. Find the last piece and the card in the level says "Build it now", and takes you straight to the bench. Pressing the button is the child's job. We could have built it for them. It would have been much less fun.

The two weapons are meant to be different, not better. The laser hits the instant you fire, goes through a whole line of robots, then has to recharge. It's lovely against things that fly and poor against a Blockhead. The rocket is slow, turns to follow, and goes off with a bang that hurts everything near it except your friends. It's lovely against a crowd, and no use at your own front bumper: it doesn't arm until it's gone four metres.

We tested whether they'd broken the game by holding Fire and driving. Mostly, that loses. A few builds with three guns can still rush some levels in just under three minutes, but three ordinary cannons could already do that on four of them. Whether that needs a limit is a question for the children. So is the rocket on a helicopter, which is a bit feeble.

One small thing about friends: when somebody finds a part, the others hear only that they "found something". A built weapon would have said the same, so it says "built a weapon!" now, and still keeps the secret of which.

---

## 2026-12-30 — Stages 98 to 100: Room for one more

The server had always kept its players in a list, as if it knew. The screens hadn't. All over the game was a function called `partner()`, and it gave you *the* friend, because there was only ever going to be one. It's `partners()` now, and every place that said "Sam" has had to learn to say "Sam and Robin".

Some of it was manners. Two players still set off when the second arrives, and nobody waits for a third who's having a bath; they can join whenever they like, and the garage shows the code until they do. In a level each friend has a name over their car, because three vehicles parked in the same spot look like one very complicated vehicle. With one friend there are no names, and the game looks as it did.

Some of it was space. Three health panels, four buttons and a boss don't fit along the top of a small phone unless somebody shrinks. While making room we found the boss's panel had been sitting on the sound button.

And some of it was arithmetic. Robots have 1.6 times their health with two players, and 2.6 with three; Clankosaurus has 2.6 and 4.2, with a shield two and three times as strong. Three practice drivers finish all eleven long levels and beat him. One- and two-player games give exactly the results they gave before.

Player 3 is green, the same lime that was already in the paint shop, so no car changed colour overnight. Drawing three vehicles costs about a tenth more than two on the Mac. An iPad hasn't been measured.

---

## 2026-12-30 — Stages 96 and 97: Quiet, please, and start again

The speaker button used to live only in the levels, which is no help to a grown-up on a phone call while three garages clank. Now it's on every screen. The only place it didn't fit was the garage on a phone, where it squeezed the back button to half its width. The test now checks for that too.

Then the big red button. "Start the whole game again" is one line of code if nobody else is playing: write an empty save. The trouble is everybody else. An iPad that was asleep wakes up with a chest it opened an hour ago and a car with a drill on it, tells the server so, and half the old game crawls back.

So each game now has a birthday. The save remembers when it began (`startedAt`), and every build, chest and finished level says which game it belongs to. News from an older game is ignored. A device that finds its game's birthday has changed drops what it was holding, forgets its flags and lost lives, and goes back to the start screen, where it says why. That works the same for the iPad in the middle of a level and the one that was asleep.

It's hard to do by accident: pick who, read what goes, hold the button for three seconds. And it can be undone. Every old save is copied before any is cleared, with the time in its name, and if one copy fails nobody loses anything.

---

## 2026-12-30 — Stages 94 and 95: Same game, fewer copies

Tidying is dangerous in a way that building isn't. When you add a thing you can see whether it's there. When you tidy, the best you can hope for is that nothing happens, and "nothing" is hard to check by eye.

So we made nothing measurable. The level data had to come out the same to the byte, and did. The simulation played all twelve levels and 460,800 random steps, and matched. For the drawing we stopped the clock: a page whose time moves only when told, photographed twice in every level, old code against new. Twenty-four pictures, not one pixel different.

With that to lean on, we went at the copies. Nine levels each had their own `swarm`. Eight views each decided for themselves what was on the screen. The armour and shield numbers were written twice, and the tests were checking the copy the game didn't use. They all have one home now: `render/space.ts`, `sim/angles.ts`, `rules/damage.ts`.

The two files everybody dreaded came apart as well. `main.ts` had quietly become the whole story of the game; it's 61 lines now, and the story is in `game/journey.ts`, where it can be tested. `driveScreen.ts` gave up its tips, its cards, its buttons and the seven special level views, and went from 968 lines to 680. It could be shorter, but what's left is one line for each thing that can happen, and that's worth reading in one place.

There's a README at last, a plan you can read in a sitting, and `npm run test:quick` for the times you only want to know if you've broken something obvious. Two browser tests used to fail if they ran after certain others, because they all share a save. They now start by putting the car back as they need it.

---

## 2026-12-30 — Stage 93: Fifty robots nobody could see

We had a list of eight things that might make the game lighter, and a rule: measure first. Before rewriting a drawing, we switched it off altogether to see the most it could ever save. Deep Sea's bubbles? Nothing you could measure. The cracks in the volcano's pillars, the blinking crane lamps? Nothing. Off the list, unwritten.

Then we switched off the robots that weren't on the screen, and the cost of a frame nearly halved.

A level has about fifty robots, each a dozen pictures with blinking eyes, and every one was being drawn sixty times a second, a kilometre away, for nobody. Now only those within five metres of the screen's edge are. A frame went from about 2.1 ms to 1.2 ms on the Mac, and from about 60 drawing commands to 15. This will matter more on an iPad, which has less to spare, but that hasn't been measured.

Three smaller finds. Every visit to a level left a few buffers behind in graphics memory, because Pixi frees a shape but keeps its numbers unless you say otherwise: `destroy(true)`. Every colour you painted a car stayed in graphics memory for good; six colours held 69 pictures, and now it settles back to 28. And the explosion takes so long to work out that making the sounds could swallow a tap, so a worker makes them now, off the page. The samples came out identical.

---

## 2026-12-30 — Stages 91 and 92: The things nobody had reported

After three weeks of adding, we stopped to read everything. Four of us took a part of the game each and looked for trouble, and the trouble was nearly all in the gaps: the moment between two screens, the second after a crash, the iPad that has been asleep on the sofa.

**One crash, two lives.** Blow up over a pit and the game could take a heart for the explosion and another for the fall. A wrecked car now stops there. Seven kinds of falling have a test each.

**Two games at once.** Tap quickly on a slow iPad, and the level you'd left could finish loading behind the garage and carry on, unseen, with its robots and its sounds. Each screen now gets a turn number, and one that has been overtaken is never built.

**The iPad that nods off.** This was the deep one. A sleeping iPad's connection still looks fine from both ends, so the server now asks "are you there?" every ten seconds and lets go after two silences. The iPad, for its part, opens a new connection if it slept for more than twenty seconds, and only shuts the old one once it's back in the room, so a friend never sees a false "left". Then the order of things: whatever you did offline used to be sent *before* you were back in the room, where the server ignored it. Now a smashed rock waits its turn, a build changed in the garage survives, and "start the level again" is never sent late, because by then your friend may be somewhere good.

**A server that stands its ground.** A file that couldn't be read used to stop the whole game. It answers with an error now. Every start copies the good saves to `p1.json.bak`; a damaged save is never written over. `npm run play` checks the port *before* it rebuilds, so a second start can't swap the files under a game being played. Other websites can't open a connection to it. The page is also sent squeezed: 320 KB, not 1.1 MB.

**One change you might notice.** If you've won and your friend starts the level again, your "You did it!" card no longer vanishes into a fresh level. You go to the map, win safely banked.

---

## 2026-12-30 — Stage 90: Five lives

A wreck used to cost three seconds. You blew up, you came back at the last flag, and the robots you'd beaten stayed beaten, so enough wrecks would get anybody through anything. Now an explosion costs a heart. Lose five and the level starts again, for both of you.

Most of it was already built: "Start the level again" knew how to bring back the robots and take two iPads to the first flag together. The new part is mostly about not being able to dodge it. The count lives outside the level, so a trip to the garage doesn't refill it. Leave during the last explosion and your friend is still sent back. Sit in the garage while your friend loses their last heart, and you find out why when you drive out. The one exception is a player already looking at the "You did it!" card. That's won, and they go to the map.

The simulation asks to start again and keeps asking every three seconds, so one lost message can't leave a child looking at an empty road.

The two-player pictures also caught something from the stage before. The new mute button had widened the row along the top, and the friend's health panel was sitting on the garage button. It had only been looked at with one player. There's a test for it now, on six sizes of screen.

---

## 2026-12-30 — Stage 86: The first noise

For three days this game was a silent film. Robots the size of vans blew up without a whisper. Then came the question: do you need me to find some sound files?

No. A cannon is a note that falls off a cliff with a puff of hiss on top, and that is arithmetic. `sketch.ts` lays tones, noise, struck metal and falling debris over a stretch of silence, and `recipes.ts` has eighteen sounds made that way. It is plain maths with no browser in it, which matters for an awkward reason: the one writing it can't hear. So the tests measure instead. Does it start at once? Does it die away before it ends? Is there anything left once a tiny speaker has thrown away the bass? An iPad can't play a deep boom, so every boom here has a crack and a crunch on top.

Loudness was the other trap. Two sounds with the same peak can be nothing like as loud as each other. Every sound is now set to the same loudness as a small speaker would play it, and one number says how loud it should be in the game.

That paid off twice. A Voice Memo gets the same treatment: silence trimmed, volume matched. So a child can roar into a phone, name the file `chomp.m4a`, drop it in `sounds/`, and be a robot. If the file can't be read, the made sound stays and the listening page says so.

The simulation still knows nothing about sound. It says a rocket went off, and `cues.ts` says what that's like. Bullets are heard as they appear and not from the robot's "I attacked" message, because a burst is four shots and one message. On the other player's iPad, the robots' shots arrive as bullets too, so it works there for nothing.

An iPad allows no sound before the first tap, so that's when the sounds are made, one at a time, about a quarter of a second in all on the Mac. Clankosaurus borrows the robots' noises for now, played deeper. His own voice is Stage 88.

What we can't tell from here is whether any of it sounds good. That's what `/?gallery=sounds` is for.

---

## 2026-12-29 — Stages 83-85: The paint shop

Every car in this game has been orange or blue since the first day, because that's what the players are. Then came the request any garage gets in the end: can we paint it?

The artwork had been ready all along. Each picture says "the player's colour goes here", so painting is only a matter of answering differently. The question was where to keep the answer. We put it in the build, next to the parts. The server already saves a build, checks it, and sends it to the other iPad, so paint got all of that for nothing. A vehicle nobody has painted says nothing about paint and wears its player's colour, so no old save changed.

There are two coats, body and parts, because a purple car with lime wheels is a great deal more fun than a purple car. Paint is saved by name, never as a colour code. Only a name on the palette gets through, so nothing odd can find its way into a picture.

Two traps. The first was memory: twelve colours on two coats is 144 paint jobs, and each is a set of large pictures. We keep the last three and let the browser clear up the rest. The second was the other player. Their car was redrawn in your game at every change they made, which was fine when a change was a wheel now and then. A child trying out every colour in the box would have made their brother or sister's drive stutter. Now your game waits until they drive back out, and draws the car once.

On the way we found that the garage's stage could scroll. Its floor runs on for nearly a thousand hidden pixels, and in one test picture something had nudged the vehicle halfway out of sight. It is properly clipped now.

Names, health bars and the arrow stay orange and blue. Two white cars are still two different people.

---

## 2026-12-29 — Stages 78-82: The map is full

Three stops on the map still said "Coming soon": a train yard, the bottom of the sea, and a skyscraper with no walls. They had one thing in common. In each of them, the ground is not where you left it.

So first came one small commit about ground that moves. A platform's place depends on the time and nothing else, and both iPads read the same clock, so two children can stand on one wagon without a word about it crossing the network. Platforms hold you up from above and let you through from below. After what Clankosaurus did to people, nothing that moves is allowed to press anybody into the floor.

Then three agents took a level each.

**Train Yard** taught us that a parked car is not parked if its parking place leaves. Wagons slide under you, signals flash before their arms drop, and the magnet's chest rides a goods train along the high bridge. The magnet itself pulls in health and small robots, and holds on to trains.

**Deep Sea** was too easy, for a sly reason. Robots don't go back past a flag, so you could stand behind yours and shoot in perfect safety. Now each fight starts at the foot of a ledge, with nowhere to hide. More robots only made it longer; fewer in better places made it harder. Then somebody asked how a car drives under water at all, and suggested a bubble. Of course. Every car and walker now has one, and it pops when you're wrecked.

**Skyscraper Site** goes up. Right along one floor, left along the next. And there our tests nearly fooled us: the test driver who holds everything down had been told not to boost in the tower, "or it would only ever fall off". That was not a reason to stop testing. It was the bug. Vehicles always face right, so Boost always pushed right, and on every leftward floor it threw you off backwards. In the tower Boost now pushes the way you steer, and everywhere else it is exactly as it was. The lesson: when a test needs an excuse, read the excuse twice.

Floors hold up a whole car or none of it. Judged wheel by wheel, a car that just missed an edge hung there by its nose, and nothing a child could press would free it.

All three were first tuned on the starter vehicles, and the kids don't drive those. Measured with their own builds, two of the levels were a stroll, and went back for tougher packs.

The magnet, the propeller and the grabber work on every level. The design's own bosses for these places are still to come. So is the best test there is, on a real iPad with a real child holding it.

---

## 2026-12-29 — Fix: the boss who stood on people

"Vehicles are being trapped underground," came the report from the arena, and hours of simulated fights couldn't make it happen. The trouble was how we'd looked: our test drivers were healed every step, so none was ever wrecked, and none ever came back.

Coming back was the whole bug. Since Clankosaurus learned to pace the arena, he sometimes stands on the flag. A wrecked car reappeared there, inside a solid dinosaur, and the physics pushed it out the quickest way: down, through a floor that's only a line. Alone he was sent home at once, but his body stayed one moment longer, and one moment was enough. With a friend still fighting he wasn't sent home at all.

Now he's never solid at the instant somebody comes back, and he turns soft if anyone is inside him. If a vehicle ever does get under that floor again, it's lifted straight back up. The lesson for the test drivers: let them lose.

---

## 2026-12-29 — Stages 70-72: The fences spread

"The laser walls need to be added to all levels." The verdict on Green Hills was in, and so were the numbers: Player 1 had beaten all eight fences there, wrecked eight times, four of them on one hill. Hard, but beaten. So we left every dial alone and took the fences on tour.

First came one test, over every long level, that says what a fair fence is: six to eight to a level, a flag close by, and solid ground from the flag to the fence. No fighting on a bridge, over lava or in a gust, because a fight means backing away, and backing away into a river isn't a fight. Then three agents took two levels each.

They found things. On the Moon, a car on springs could boost off a crater's rim and sail over a fence with 15 metres to spare, so fences are now 60 metres tall. A Boingo leaping up a hill after a helicopter could land inside the hill, unhurt and unreachable, holding its fence shut; it now looks for the ground from the sky. And a Blockhead in a big pack is a wall behind a wall: plain cars were wrecked 25 times and more. Each level keeps two or three, with small friends.

Levels are about a tenth longer, because you can't stop and fight on a road that's all jumps. Clankosaurus has no fences. He is one.

---

## 2026-12-29 — Stages 73-77: Giant's Playroom, where the toys are bigger than you

Somewhere there's a bedroom with starry wallpaper and a paper plane going round and round, and you are the smallest thing in it. The hills are stacks of books. The ramps are pencils. And overhead, on a bright orange track, something the size of your car is rolling closer.

Marbles are the Playroom's own trick. The mouth of the track glows and rattles, a ring appears on the floorboards, and down it drops. Hop it, or shoot it and it goes back the way it came, straight through whoever was behind it. Some tracks have a big round switch: shoot the red arrow, it flips to green, and the giant's marbles are on your side. You never need the switch to finish. It just feels wonderful.

We built this one differently. First, one small commit fixed the shapes everything would share: what a marble run is, what a toy is, what a bouncy wheel is called. Then three agents worked side by side, on the level, the pictures and the wheels, without touching each other's files. Joining them up took one correction: the warning glow measured the straight line to the mouth, and on an S-shaped track a marble passes close by the mouth long before it gets there. Tracks never climb, so the glow now goes by how far down the marble has come.

The prize is a pair of beach balls for wheels. Fall further, bounce higher, up to a limit, and each bounce is smaller than the last, so you can still aim. They're a joy everywhere except on Dino Volcano's stepping stones, where a bouncing car is a worried car.

The last fight was far harder than the six before it for a plain car, so its Boingo was sent home. Seven fences, on the same dials as Green Hills. The robot test drivers are wrecked about six times in a plain car and one to three times in the kids' own vehicles.

---

## 2026-12-29 — Stages 67-69: Fences, or how to stop a speeding car

The kids had worked out the best way to win: don't fight. Hold right, hold boost, and let the robots shout at your exhaust pipe. We built a robot player that did just that, and it was depressingly good at it. It finished levels in three minutes, leaving up to thirty-six robots behind it, unbeaten and presumably embarrassed.

So now the robots hold the road. Eight times in Green Hills, a glowing red fence stands across it, taller than any helicopter can fly. Over it hangs a row of lamps, one for each robot powering it. Beat a robot and a lamp goes out. Beat the last and the fence flickers and dies. Nothing new travels between the two iPads for this: both already know which robots are standing, and a fence is only that question asked again.

The robots learned to run, too. Drive off at full speed and a Zipbug is now faster than you are. They hit half as hard again, the screen edge flashes red when they do, and it glows when you're nearly done for. After a wreck, whoever you hadn't finished off is fresh again.

Our first version wrecked everybody. Six robots attacking at once isn't a fight, it's a pile-on. So they take turns now, and that one number, the seconds between turns, matters more than all the others. Blockheads don't wait, because a Blockhead's shield only drops when it attacks, and a polite Blockhead would never lose. Later we tried holding its shield down longer, and two different settings gave exactly the same result. That was the clue: past a certain point the shield never came back up at all. We gave it less health instead.

Two traps are worth remembering. A Boingo that hopped onto an arch nobody could reach kept its fence shut for ever, so a pack now stays between its fence and the flag before it. And after four lost fights at one fence the survivors stop healing, so a small player with a small cannon always gets through in the end.

The tests had to grow up as well. The old test drivers never stopped, and never stopping is now exactly what fails. New ones back off, shoot, and don't get cornered. They don't dodge either, and they take four or five wrecks in the kids' own vehicles, more than we'd aimed for. Children do dodge, so we've left it there and will let them tell us. The computer running the game writes down how each fight went, in `data/fights.jsonl`, and nowhere else.

Every dial is in `shared/sim/robots/fighting.ts`. Only Green Hills has changed; the other levels play as before. None of this has been on a real iPad yet.

---

## 2026-12-29 — Stages 61-66: Whispering Woods

The Woods had one job the other levels didn't: the ground had to move. Its bridges sag under you, and a heavy car dips deeper than a light one.

A real rope of planks, every plank a loose body, is a famous way to make a physics engine sulk. So the planks don't obey the physics engine at all. We work out a rope on paper, weight and all, and move the planks to follow it. The car just feels a floor that gives. The first long bridge, thirty-four metres, tore itself to pieces because the sums took steps too big for a rope that long. Now longer ropes take smaller steps, and a test hangs a sixty-metre bridge to prove it. The bridges never break. Fall off and you make a splash, and you're back at the last flag with your car in one piece.

Then the logs. They rumble, wait, and come down the hill at you. Our first try couldn't be jumped: on a slope, a car in the air is still level with the ground ahead. A hop is now judged by how high you are above the ground under *you*, which is what a child would say was fair.

The prize is a saw blade, in a chest by the treehouse. It cuts logs, cuts the vines hanging over a snack, and chews through robots faster than the drill does. Only the drill breaks rocks, so the first prize the kids ever won still matters.

Difficulty was measured with the kids' own two saves, read and never written. The Woods land between Green Hills and Dusty Dunes. The helicopter and the walker first found them harder than the desert, so five robots were sent home, leaving fifty-two.

One small worry on the map. Dusty Dunes used to open after Green Hills, and slotting a level between them could have locked something already won. Green Hills now opens both.

The first picture of a bridge showed a picket fence of odd white teeth behind it: the forest had no floor, because until then no level had ever let you see that low. It has a mossy one now. A frame costs 1.4 ms on the Mac, a little under Dino Volcano. Chompbeetle, the Woods' own boss, is still waiting; Snapjaw is minding the gate. None of this has been on a real iPad yet.

---

## 2026-12-29 — Stages 58-60: The backgrounds come alive

The new designs arrived moving. Lightning over the volcano, northern lights, the Earth turning behind the moon. Each one was a single screen that redrew itself, whole, over and over. We needed a kilometre of each, at sixty frames a second, with a fight going on in front.

So we split every scene in two. What stands still (mountains, dunes, the nebula) is painted once, as the level opens, with the design's own recipe, and the graphics chip slides it along. What moves (lava streams, snow, windmill sails, butterflies) is drawn fresh each frame. Painting takes about fifty thousandths of a second on the Mac.

The catch was the join. A painted mountain range is 1,680 pixels wide, and then it starts again. The design's mountains come from random bumps that never repeat, so the far end met the near end at a cliff. We bent the randomness into a circle: it now arrives back exactly where it began, and there's a test that walks across the join.

With that behind it, the old ground looked like a brown wall. So the ground got the same care: soil that darkens as it goes down, stones, and a thick edge of grass, sand, snow or moon dust. The edge is one long strip following the road. Our worry was grass on a thin arch dangling into the cave below, so each strip first asks how deep the earth is under it, and stops there.

One trap we stepped round without being able to see it. A tablet's chip rounds off big numbers, and a texture that counts all the way up a long level can turn to mush at the far end while looking perfect on a Mac. So the strips count from near zero over and over, and the shaders ask for full precision. We haven't yet watched it run on a real iPad.

Ice still doesn't get a thick edge. It stays a thin shiny line, because a player has to know, at a glance, that this bit is slippery. The old backdrop, snowfall, eruption, pterodactyls and stars are gone; so is this afternoon's volcano, which lasted about four hours.

---

## 2026-12-29 — Clankosaurus, third round, and the empty chest

The kids found the safe spot. Park at the far end of the arena, hold down Fire, and wait. The dinosaur stood there and took it.

It doesn't stand there any more. It paces, and if you keep your distance it crouches, a red ring appears round your car, and four tonnes of robot lands on it. Its scrap used to fall where you were when its jaw opened, so anyone who was moving was already safe. Now it aims at where you'll be, twice in a row, and stops following you 0.7 seconds before it lets go. That last gap is the whole game. We tried 0.4 and even our careful pilot died, because nobody could get out in time.

It mends, too: a quarter of whatever the last opening cost it, in green sparks, once its shield is back up. Never more than that. A fight that can go backwards for ever isn't hard, it's broken.

For a while our careful pilot did no better than the one that ignores every warning, which looked like an unfair boss. It was a silly pilot: it dodged the first volley by stopping under the second. Taught to look for the clear patch between the marks, it now does best, and hanging back does worst.

Then the volcano's chest opened with nothing inside. The computer had been running the game since before that level existed. The iPads were given the new level, the computer had never heard of its chest, and it kept quiet about it. Now it speaks up, and the chest shuts and says what to do. The mistake was ours twice over: we had built the new level into the folder a running game was serving.

---

## 2026-12-29 — Stages 50-55: Dino Volcano, and the robot that walks

The floor is lava. It is also rising.

Rising lava sounds cruel, and the design asked for it to be kind. So it climbs fast while it's far below you and creeps once it's close, and touching it costs you nothing but the walk back from the last flag. Each iPad runs its own, so a friend who stops to look at the view can't flood the valley under you. The stones across are less forgiving. The cracked ones hold for a second and a half after someone lands, then go. Then they grow back, because nobody should ever be stranded.

Our first valley was nine metres deep and the lava was perfectly hidden at the bottom of it. We made the valleys shallower. A danger you can't see is only a trick.

At the top of the tallest pillar is the prize, and it isn't a part. It's a body: two legs, a glass dome, and room for everything you'd bolt to a car. The legs could have been real physics legs, with joints and motors and a talent for falling over. Instead they feel for the ground and hold the hull up like a spring, and the feet you see are drawn wherever a foot would sensibly be. It can't trip. A child can mash both buttons and it just turns round.

We made it ride exactly as high as a car. That one number meant every robot, rocket and chest in the game already knew how to treat it.

Then we sent it across every level, and it died in the same three places. Two were booster gaps, where it landed with its nose against the far side and its feet in the air. A robot that climbs a metre-high step ought to climb a metre-high edge, so now it does. The third was a hollow where the lava simply outran it. Its lava is slower now.

Is it too good? We gave the same pilot a car and a walker and added up the damage. The walker gets hurt about as much, or more, everywhere but the desert. There the sand doesn't slow it down, and that's rather the point of legs.

---

## 2026-12-29 — Clankosaurus, second round

The kids met Clankosaurus. Clankosaurus lost, badly.

Our test pilots had sworn it was hard. They'd only ever brought a starter car with one cannon. The kids brought helicopters, one with a shield on its nose and one with two cannons, so we borrowed their vehicles from the save files and fought it their way. The first hovered at the ceiling and was never touched: everything passed under it except scrap, and the shield ate the scrap. The second won in 66 seconds, because twice the shells opened the shield twice as fast and then hit the core twice as hard.

So scrap is now too heavy for a shield to stop. Anything overhead gets spat at, and never charged, since a charge that can't hit only stuns the boss for free. And the shield slams shut once the core has lost an eighth of its health, so better cannons still help, but can't end it in one rush. Everything hits harder too. The first version of that was cruel: five lumps thrown at a helicopter arrive one behind the other, and four of them hit. High flyers get three.

Their two vehicles are test cases now. Balance tests are only as clever as the pilots in them, and children are cleverer.

---

## 2026-12-29 — Stages 19a-20c: Clankosaurus

At the far end of the map, past everything, something 4.8 metres tall is waiting.

We built the fight before we built the monster. Clankosaurus began as numbers in a test, a thing with a shield, a core and five ways to ruin your day, and small robot pilots fought it over and over before it had a face on screen. The first lesson was embarrassing: a pilot that dodged got hurt just as often as one that sat still. The scrap it spits was aimed as it left the mouth, so dodging the warning did nothing. Now it aims the moment its jaw opens. See the glow, move, live. The second: a drill held to its leg won in 74 seconds. So it got a lot more health, and shells barely scratch the shield.

Every attack tells you first. A foot lifts, a jaw glows, a back turns, a foot paws the ground. Marks on the floor show what's about to be hit, and the first time each one comes, a few words say what to do about it. The dip in the middle of the arena isn't scenery. It's where you hide when it charges, and when it meets the wall behind you, its shield falls off.

Then there were two of them. Each iPad had its own boss, so two players side by side were in different fights. It now travels the road the robots built: one device runs it, the server remembers it, and each device decides whether its own car was hit. The first plan had special messages for the boss. We never needed them, and they're gone. What we did need was more health against two: with the robots' 1.6 times, a pair won in under two minutes. At 2.6 times it takes about three, with a wreck or three each.

And the end. Bangs run along its back, it flies apart, the robots it called drop with it, and "You did it!" comes up under fireworks with everyone who fought.

The last browser test found an old bug by pressing Enter on "Play again". Nothing happened. Enter is also a key for Fire, and the driving controls had been swallowing it on every card in the game. Fingers never noticed. Keyboards can press buttons again.

---

## 2026-12-29 — Stages 40-43: Moon Base

On the moon, everything falls slowly. That one sentence turned out to be most of a level.

Gravity used to be one number for the whole game. Now a level can bring its own, and Moon Base brings 3.5 instead of 10. The first test drive was glorious and hopeless: cars soared, tipped over and landed on their noses, because a long jump gives you plenty of time to lean too far. So on the moon a car may only lean 12 degrees, and it comes down on its wheels.

Then we measured before we dug. Flat out, off a 16 degree rim, a car flies about 31 m without a booster. Steeper rims made it worse, since the kink robs you of your run-up. So most craters are 25 m or less. The giant one is 36 m, and it only works because you jump off high ground. Miss any of them and you're not stuck: you land among the robots at the bottom, and the sides are gentle enough to climb out.

The prize across the giant crater is hover pads. They fit where wheels go, glide over sand and ice, and hold their height across a gap for a few seconds before giving up.

The scenery comes from the design's own shapes, down to the dimple in the meteor. One thing the design couldn't warn us about: a boosted jump goes so high that the ground left the screen, and you were flying blind. The camera now pulls back until you can see where you'll land.

Last came the meteors. Like every danger here, they play fair. A shadow grows on the ground for more than a second, inside a ring that shows how far the blast reaches, and only then does the rock streak in. At full speed you arrive just as it does. Brake, or boost.

A surprise from the test pilots: a helicopter allowed 6 m up on this level barely got scratched, so the ceiling is 4 m, the same as on the ground levels.

---

## 2026-12-29 — Stages 18b-18d: One robot, two screens

The robots could count to two. Now the two iPads had to agree on where they were.

Only one of them can be in charge, so the server picks one device per level: the runner. Its robots are the real ones. Ten times a second it says what changed, and the other iPad's robots glide along behind. When the follower shoots a Zipbug, it doesn't get to decide what happened; it sends the hit over and waits to be told. What it does decide is whether its own car was hit. Bullets fly on both screens, a blink apart, and nothing feels meaner than being wrecked by a shot you watched yourself dodge.

Then the interesting question: what if the runner vanishes? Children close iPads. The server keeps a full copy of the robots, and after two quiet seconds it hands them, and the job, to the other device. The fight carries on with the same dents.

One trap was nearly invisible. The server sends that copy the instant you enter a level, while the drive screen is still loading its pictures. Nobody was listening yet, so robots your sister had destroyed would have been waiting for you, good as new. The room client now listens from the start and hands over what it heard.

Another was the restart. Old news can arrive just after a level starts again, and it says Snapjaw is dead. So a follower lets the runner bring robots back; a runner never does.

Test pilots now play all four levels in pairs. We tried making the robots tougher than 1.6 times and it barely mattered. The one sore spot: on Dusty Dunes a fast helicopter abandons its friend, who then meets robots built for two, alone.

And a small one, spotted in a screenshot: on an iPad the second health bar slid under the home button. It doesn't any more.

---

## 2026-12-29 — Stage 18a: Robots learn to count to two

Until now, two children in the same level fought two private wars. Each iPad had its own robots, and a Zipbug you had just flattened was still buzzing happily on the other screen. Sharing them starts here, with the robots themselves: they used to know "the car", and now they know "the players".

A robot goes for the nearest one, and there lies an old trap: stand two cars at about the same distance and it dithers between them for ever. So it only changes its mind when the other player is 4 m closer, and never halfway through an attack. If Snapjaw grabs your brother, his car hangs in its claws while yours is free to shoot him loose.

With two players, every robot has 1.6 times the health. Join halfway through a fight and a half-beaten Blockhead stays half beaten; leave, and it shrinks back.

Wrecks needed the most care. Alone, a wreck sends every robot home, so you never come back into the pack that beat you. Do that with two, and one child's wreck would switch off the other's fight. So now only two kinds go home: robots nobody is near, and robots too close to your flag.

Someone playing alone should notice nothing at all, and that was the test: every robot and balance test from before passes with its expectations unchanged.

---

## 2026-12-28 — The helicopter learns to shoot down

"The cannons don't seem to aim at the enemies on the helicopter the way they do on the cars." Quite right. The turret was a car's turret, bolted to something that flies.

A car's barrel stops 35 degrees below level, because there is only road down there. For a helicopter, down is where everything is. A robot straight below could not be hit at all. And there was a quieter fault: shells carry the speed of whatever fires them. Fire level from a car and you never notice; fire down from a helicopter at full speed and every shell lands ahead of its robot.

So the helicopter has its own aim. The turret turns all the way round, takes the nearest robot wherever it is, and allows for both its own speed and the robot's. Test pilots went from hitting with 49-73% of their shots to 77-88%, which is better than the car. The car's aim is untouched.

Better guns made the sky safe again, so the robots got an answer: Buzzbolts climb faster, and fire more often at anyone hiding above 3 m. Low flyers hardly notice. The last pack on Cloud Islands swapped a second Blockhead for a Rumbleball; the pair had been wrecking the same low pilot at the same spot over and over.

---

## 2026-12-28 — Stage 49: The robots look up

For a day the helicopter was the best way to not play the game. Fly high, hold Fire, and the robots stood on the grass below like people waiting for a bus. A test pilot finished three of the four levels that way without a single wreck.

Now they look up. Robots notice a helicopter however high it is. Buzzbolts climb until they hover over it and fire down. Boingos leap higher at a low one, aim for where it will be, and swat it on the way past. Blockhead's rockets turn tighter, because a helicopter can't hop out of the way. Zipbugs and Rumbleballs stay on the ground, so there is still a reason to fly. Cars meet none of it: every new number sits together in `ANTI_AIR`, and only applies to something flying.

The first numbers were too fierce. Buzzbolts that keep up with a helicopter at 9 m/s wrecked a low pilot 17 times on Cloud Islands. At 8 m/s most of that went, but two spots still wrecked the same pilot at the same place again and again. Those were not hard fights, they were traps: a pack that met you all at once each time you came back. Thinning the two packs fixed what no global number could.

One more find along the way: a helicopter could wedge its nose under the end of Frozen Peak's icicle roof, held down by the 4 m ceiling just short of the top. Now, if you push against something and hold Lift, the ceiling gives way until you are over.

---

## 2026-12-28 — Stages 47 and 48: Cloud Islands

Drive off the edge of the first island and nothing catches you, until something does. The wind takes the car, carries it up over the pink, and sets it down on the next island as if it had been planned all along.

Each gust is a path through the air. A car that strays near it is lifted and pushed along it. Some blow all the time; others puff and rest, so you wait for your moment. Miss, and you drop into the cloud and come back at the last flag, with no explosion and no wreck. The first test driver found a nasty trap there: it returned, drove off at exactly the same point in the puff's rhythm, and fell again, for ever. Now every fall nudges the rhythm along.

Chests hang in the sky with a glow round them. One holds the turbo rotor, a gold three-blade rotor only a helicopter can wear: it climbs faster and flies two metres higher on every level.

The look comes from the design's Clouds screen: blue sky fading to pink, purple rock under bright grass, turning windmills, dashed streaks that swell and fade with each puff. Filming a helicopter's flight showed what the unit tests couldn't: at full height the ground had left the screen, and the pilot was shooting at things nobody could see. So the camera now looks down as you climb, on every level. This level also shows 13 m of world instead of 10, and a far bank of cloud always lies along the bottom, so a gap never looks like empty paper.

The browser tests used to run one after another for over five minutes. They can now run in parts, each with its own port and its own saves.

---

## 2026-12-28 — Stage 46: The helicopter flies

Hold Lift and the rotor bites: dust blows out from under the skids, the helicopter rises, and lets go of the ground. Let go and it hangs there, sinking only slowly, like a kid treading water. Lean on right and it tips its nose and goes.

The trick was not to simulate a real rotor. A real rotor gives a force and the craft does what it does; kids want it to do what they mean. So the rotor asks a simpler question every frame: how fast *should* I be climbing? While Lift is held, quickly; once you let go, a gentle sink. Then it pushes just hard enough to get there. More engines push harder, more weight makes it slower, and nothing ever spins out of control.

Ground levels have a 4 m ceiling, and that was where the surprises were. Height is measured to the ground below, so flying off a cliff suddenly put the helicopter "too high", and it dived into the pit after the ground. Now it remembers the ground it was over and lets that memory sink at 1 m/s. Just slow enough to hop the Green Hills arch. And once above the ceiling, it sinks at full speed rather than drifting, so a long downhill can't lift it out of reach.

The first test pilot found the cheat at once: fly over everything. It finished every level without firing a shot, sailing over Snapjaw. Snapjaw now has a tall wall only vehicles can feel. You still have to fight the boss.

Even so, a helicopter is easier than a car: flown high with the cannon going, the test pilot never wrecks. That's a question for the next balance pass.

Two late finds. The booster floated in mid-air behind the tail: it used the car's spot, behind the boot, and the helicopter's tail sweeps up there. It now has its own spot, tucked under the tail boom. And a garage change made in the last quarter-second before Safari closed never reached the server, because quick taps are batched. Now the waiting save goes out as the page closes. That fix showed up a test that had been leaving Player 1 with a bare car all along, without anyone noticing: the lost save had been covering for it.

---

## 2026-12-28 — Stage 45: Car or Helicopter on the build screen

The garage has a new choice in the corner of the vehicle area: Car or Helicopter. Tap Helicopter and the car dips, springs back, and becomes the orange helicopter from the design, rotor spinning above, with every part still bolted where it was.

The design's helicopter body is smaller than the car's chassis. Drawn 1.3× bigger, the car's mount points land almost exactly where they belong on it: the deck and middle on its back, the bonnet over the cockpit, the booster at the tail. So the helicopter uses the same mounts, rules and tap-to-fit as the car, with no second layout to learn or keep in step. The rotor sits on a mast tall enough to clear a cannon on a cabin roof.

The first screenshots put the switch in the panel's title row. On iPad it squeezed the hint until it was cut off, and on iPhone it sat on top of the rotor. The floor of the stage, bottom left, was empty on both screens, so that's where it lives now.

Wheels aren't lost when you try the helicopter: they're put aside and go back on when you return to the car. After a reload, Car puts on plain wheels, so you're never stuck with a car that can't drive. The Go button says "Helicopters can't fly yet" until flying arrives in the next stage.

---

## 2026-12-28 — Stage 44: a build can be a helicopter

Cloud Islands is next, and the user wants helicopters for it, built in the garage like cars. The first step is invisible but it matters most: a build now has a body, either a car or a helicopter.

The one rule we couldn't break was that nobody loses their car. So `body` is simply left out for a car. Every save on disk, every message in flight and every test build already reads as a car, and nothing needed migrating.

A helicopter has skids where a car has axles, so wheels and springs won't fit, and switching to the helicopter takes them off. Every other part bolts on where it would on a car. Its body comes with a cockpit and driver (they're drawn into the design's helicopter), so it only needs an engine to turn the rotor; a cabin is optional. The rotor weighs 20 kg, and the speed bar rates a helicopter a bit below the same car, and at zero without an engine.

The server never trusts a build it is sent. The same `sanitiseBuild` that already cleaned up cheaty part lists now keeps only the word "helicopter" and treats anything else as a car.

---

## 2026-12-28 — Stage 39: the snowball and the icicles

Frozen Peak finally fights back. At the top of the long slide the ground starts to shake, a notice shouts "A giant snowball! Keep going!", and a second later a ball of snow taller than the car comes rolling after you. Keep your foot down and it never catches you. It bursts at the bottom, just short of the flag. Stop to fight a robot on the way down and it flattens you for a third of your health and shoves you down the hill.

The first screenshots had a problem the tests couldn't see: the ball was never on screen. The camera looks ahead of the car, so anything behind you is out of view. Starting the ball closer didn't help, because the car pulls away during the rumble. The answer was a badge: a snowball in a red ring, with an arrow pointing back, pinned to the left edge of the screen. It pulses, and it grows as the ball closes in.

Further on, past the ice bridge, the road runs through a new ice tunnel with six icicles hanging from its roof. Stop underneath one and it shivers for a full second, then drops and shatters. Drive straight through and they all fall behind you.

Choices: the hazards live in the shared simulation (shared/sim/hazards.ts) next to the robots, so they reset on respawn the same way and the tests can check them without a browser. Every danger warns before it strikes, and none can reach a flag; the tests check both. With Reduce Motion on there's no shaking or shivering, only a red glow.

---

## 2026-12-28 — Stage 38: Frozen Peak looks like a mountain

The user was right to complain: Frozen Peak was Green Hills with white edges. Now it wears the design's Ice screen. A pale blue sky fades down to white, a range of snow-capped mountains slides slowly behind, and every so often an overhang of icicles passes overhead. The ground is blue ice under a thick white blanket of snow, with pale streaks in the ice, and the pines are traced straight from the artboard.

Two new things move. Snow falls over the whole screen, drifting down, swaying, and sliding back as you drive, so you feel you're moving through it. With Reduce Motion on it stays still, like snow on the glass. And wheels on snow throw up white puffs, using the same dust the desert uses.

Each shape was copied from the artboard's own paths. The mountains needed one more valley so the range repeats without a seam.

---

## 2026-12-28 — Cars blow up

Asked for by the user: a wrecked car used to just vanish for three seconds. Now it explodes. There's a white flash, an orange fireball, a ring of air punching outwards and a spray of sparks. Then the car flies apart: every picture it's drawn from (chassis, cabin, engine, cannons, wheels, springs) is copied where it was and thrown up and away, spinning, to bounce once, cool to scorched grey and fade. Black smoke rolls up, and the screen shakes and settles.

It's all drawing (`client/src/render/explosionView.ts`), set off by the sim's `wrecked` event; the sim itself is unchanged. The car's view hands over its pieces with their exact positions, so the debris is always the car you built. Everything is gone before the car comes back at the flag. With Reduce Motion on, nothing flies and nothing shakes: the pieces flash and fade where they stand.

Not yet: the other player's car doesn't explode on your screen, because a wreck isn't part of what's sent between devices.

---

## 2026-12-28 — Stage 37: Frozen Peak

Level 4 is built: 1,200 m of mountain. You climb in snowy steps with icy terraces between, top out at the peak, then ride a 260 m icy slide down to the pine trees where the spiked wheels are hidden. After that come a frozen lake, two icy ledges, a crevasse to jump, and Snapjaw at the gate.

The trick that made it quick to build: the level's base ground is snow, which grips like ordinary ground. So Green Hills' climbs, descents and booster gap work here unchanged, and only the ice needed new sections. Their one rule is that icy ground never climbs steeper than 8°, because a car setting off on ice has almost no grip.

The balance took a few passes, and taught something. Only Snapjaw actually blocks the road, so a car that just drives is only stopped when damage piles up between two flags. Spread thinly, the robots never wrecked anyone. Bunched into three busy stretches, they wreck a driver 4 times, while a car firing on the move gets through with 3 wrecks.

An honest finding about the prize: spiked wheels only matter when you set off on ice. On an empty level they're barely quicker. With robots knocking you about, they're 11% quicker and save a wreck.

---

## 2026-12-28 — Stage 36: spiked wheels and ice

A break from robots: the kids get new levels, starting with Frozen Peak and Moon Base. Their artwork was there all along, in the design canvas, which has a screen for every level. Only the desert screen had been copied into the repo, and I'd wrongly said the others were missing. The Ice and Moon screens now sit in `design/` beside it.

The first piece is the ground Frozen Peak is made of, and its prize. Ice works the same way sand does: as a wheel touches the ground, the physics world swaps in that ground's grip. On ice that's 0.25 for a plain tyre, so wheels spin as you pull away and slither up slopes. A spiked wheel keeps the normal grip. With the starter car, a 10° icy slope is a crawl on tyres (7 m in 8 s) and a stroll on spikes (16 m, the same as dry ground).

One idea didn't survive testing: that plain wheels would slide on for ages after you let go. The car barely brakes on any ground, so it coasts the same distance on ice. Ice bites when you drive or climb, which is where it should.

---

## 2026-12-28 — Stage 33b: way harder

Before this stage, a car with a drill on its nose could hold right and finish Dusty Dunes without firing once. The drill knocked out 31 of 34 robots on first contact, and the whole level cost it 25 health. The robots were decoration.

Now the drill grinds. It wears a robot down while you push into it, and pushing into a Boingo or a Blockhead hurts your own car twice a second. Every robot has about twice the health it had, so no robot dies to one shell, not even a Zipbug. Hits land about a third harder. Each level has around 55 robots, mostly in mixed packs.

The first try tripled robot health, and no test driver could finish either level. Halving that was the turning point. Then the test drivers kept stalling in odd places, and each stall turned out to be a real bug. A Boingo jumping onto higher ground was landing *inside* the hill, where shells couldn't reach it. A Blockhead's rockets counted as urgent targets the moment they left the launcher, so the cannon spent the Blockhead's open moment shooting rockets instead of the Blockhead. Both are fixed. Three Blockheads that sat on steep climbs were taken back out.

Where it landed: holding right gets you wrecked over and over and never reaches the gate. Firing on the move gets through, with a wreck or a few. Parking next to a pack to shoot it gets you wrecked a dozen times. The new balance tests pin this down, along with one more: no flag drops you into a fight.

---

## 2026-12-28 — Stage 33: rockets that follow you

Blockhead's old bolt along the ground is gone. Now it lowers its shield, its roof launcher glows red, and it fires two rockets. They climb, then curve after the car, trailing smoke. A rocket bursts when it reaches you, hits the ground, or burns out after four seconds.

Getting the numbers right took two tries. The first rockets were too polite. From behind they barely gained on a moving car, and against a parked one they swung wide and crashed past it. Now they're faster than a car flat out but slower than a boost, and they turn tighter. Three things get you out of it: boost away until the rocket burns out, hop it at the last moment, or shoot it down.

Shooting rockets down caused a problem of its own. The cannon chased every rocket, and the Blockhead only drops its shield around a salvo, so the cannon spent each opening on rockets and a fight took nearly two minutes. Two changes fixed it. Rockets only jump the queue within 10 m, and the shield now drops while the launcher glows. That fits the guide's rule, "aim for anything that glows red", and a fight now takes about thirty seconds.

---

## 2026-12-28 — Stage 32: the Buzzbolt opens fire

A Buzzbolt used to let go of one slow bolt and hope. Now it glows, then fires four quick shots at the car, and it aims where the car is going to be, not where it was. Driving on doesn't dodge them. Facing it with a shield does, because the shield judges "front" by the way each bullet is travelling.

The bullets have their own small module, as the stages to come will need more things that shoot. Each one flies straight, hurts whatever car it passes through, and stops at the ground. That ground check grows with the bullet's speed, so a fast shot can't step clean through a thin slope in a single frame.

The first screenshots showed two problems. The tracers were pale yellow against a pale sky, which made them nearly invisible, so they're hot orange now. And they were nearly impossible to photograph: a bullet lives for about a fifth of a second. Separate page loads kept missing it, so a throwaway script took 30 frames through the fight and picked out the tracer frames by their colour.

Zipbugs also bite harder, and the swarms in the second half of each level have 4 or 5 bugs.

---

## 2026-12-28 — Stage 31: the robots fight back

The complaint was fair: you could drive straight past every robot and nothing happened. They gave up the moment you were by, they hit like pillows, and your health crept back while you weren't looking. So this stage took away every safety net at once.

Health no longer heals over time. A new flag fills it to full and pickups still give 25, which turns the flags into something to race for. Robots now chase you until you're 40 m clear: Buzzbolts lost their leash, Rumbleballs roll after you between rams, and Boingos hop after you, though never into a gap. They hit about twice as hard, so a starter car lasts roughly ten hits, and they're half as tough again.

A chasing robot is unfair if you can't shoot back, so the cannon now aims all round. It still prefers whatever is ahead, but otherwise it swings round to the nearest robot anywhere in range. The first screenshot caught a bug that no test had: a robot passing right under the car made the turret take the short way round, straight down through the car. Now the turret only travels along an arc over the top.

To stop a wreck turning into a spawn trap, every robot still standing walks home and falls asleep when you respawn, and keeps its damage. New balance tests prove the point on both levels: a car that only drives is wrecked again and again, and a car that fights reaches the gate.

---

## 2026-12-28: Five times longer (Stages 27–30)

**What happened.** Both levels were over in about 40 seconds. Now
Green Hills runs about 1,170 m and Dusty Dunes about 1,090 m: two to
three minutes of real driving each. Each has about 30 robots and a flag
at least every 136 m.

**First, a way to build long levels.** Each level used to be one function
with every hill at a fixed x, so moving one hill meant moving everything
after it. Now `LevelBuilder` lays sections end to end: a hill, a booster
gap, a cave, dunes, a sinking pit. Each starts wherever the road has got
to. Before making anything longer, both old levels were rebuilt this way
and compared point by point with a saved copy. Dusty Dunes came out
identical; Green Hills differed only at its end wall.

**Then the long roads, and what they exposed.** A short level is
forgiving because you always reach each obstacle at the same speed. A
long one isn't: you arrive at full tilt, or knocked back by a robot.
Driving test bots through the new levels found five real problems:

- A car with a drill reached the cave at 14 m/s, smashed the rocks while
  already climbing their mound, and flew over the 8 m hole. The hole is
  now 10 m.
- If the other player had already opened the hole, a fast car flew
  across it and bounced up the 1 m step without a spring. The step now
  stands 10 m past the hole, so the car meets it on its wheels.
- A car rolling slowly off the road over the cave fell straight down. It
  caught its tail on the step's corner and hung there with its wheels
  spinning in the air. This was the Rumbleball wedge from the tweaks list.
- A 6 m sinking pit is 23° steep at its sides. A car held to a crawl
  couldn't climb out, so it stopped in the middle and sank, over and over.
- Climbing a rock shelf straight out of a pit, the starter car sank every
  time. Now there's sand between them.

Each of these is now a rule the tests check. No pit is wider than 8 m or
steeper than 18°, pits are at least 18 m apart, and each cave keeps its
spacing.

**A wrong guess, kept honest.** Planck puts still bodies to sleep, and
holding "right" never changes the motor speed. So the first theory for a
stuck car was a sleeping car. A test showed it wasn't, and the test was
deleted rather than kept as a guard against something that doesn't
happen.

**Speed.** Both levels hold 60 fps in the test browser, so the ground is
still drawn in one piece. A real iPad has the final say.

---

## 2026-12-28: Dusty Dunes gets its desert (Stage 26)

**What happened.** Level 3 finally looks like where it is. A peach sky
with a pale sun, mesas and pyramids drifting slowly behind two rows of
dunes, sand that glows on top, and rock shelves that read as solid slabs.
Cacti stand by the road, a ribcage arches over the paddle-wheel chest,
and dust puffs up behind wheels that touch sand. As the drive starts, two
cards slide in: "3 Dusty Dunes: Deep sand slows you down" and the chest
prize. They leave on their own after four seconds.

**The pits had to look like trouble.** The first try drew sinking sand as
stacked rectangles, which looked like a staircase rather than a hole. Now
each darker band tapers to nothing at the pit's edges, so the pit reads as
a bowl. The car's picture sinks into it as the sand takes hold, beside a
"Sinking! Keep driving!" prompt.

**Themes, not special cases.** Each level now has a `LevelTheme` in
`client/src/render/themes.ts`: sky, sun, backdrop rows, ground colours and
stroke styles. Green Hills' old look became the first theme, unchanged. The
backdrop and level views read only from the theme, so a level's look lives
in one place.

**Small things that bit.** Pixi turns tiny circles into polygons when
they're drawn in metres, so dust and the skeleton's eye are drawn in
centimetres and scaled down. The cards also used `role="status"`, and
they stayed in the page after fading out, so a screen reader could still
find them. A browser test caught that, and the cards now remove
themselves when their slide-out ends. The screenshot tool learned to let
go of a key ("-ArrowRight"), so a shot can stop the car inside a pit.

---

## 2026-12-28: Dusty Dunes, the road (Stage 25)

**What happened.** Level 3 exists and can be played from start to gate,
though it still wears Green Hills' clothes until the next stage. Finishing
Green Hills now opens it, and the map says so: "Finish Green Hills".

**Building it.** The desert is one long road made of stretches: rock at the
start, flat sand with a Zipbug swarm, two dunes, a fast rock shelf, a
sinking pit, two more dunes under a pair of Buzzbolts, the rock floor
inside the dinosaur skeleton where the paddle wheels wait, a ridge with a
Rumbleball on top, a second pit, a Blockhead on rock, and Snapjaw at the
gate. Each stretch says what it's made of, and stretches of the same stuff
merge into one physics chain, so the wheels roll smoothly from one to the next.

**Sinking pits.** A pit is a shallow hollow of sinking sand. It holds every
car to a crawl of 3 m/s (6 m/s if you boost, or ride paddle wheels).
Sitting in one starts it swallowing you, and after 4 seconds you're gone.
There's no wreck and no penalty, just back to the last flag. Keep driving
and you're out long before that. We chose a timer over real sinking
physics because it's predictable. A child learns "don't stop in the dark
sand" in one go, and the screen can show the car going down in plenty of
time (that's the next stage).

**The tests.** The rules every level must keep are now written once and run
on every built level: slopes no steeper than 25°, flags in order, robots on
the ground and out of reach of every flag, Snapjaw last. A bot holding right
and Fire gets through the desert in about 39 seconds with no wreck. The
no-engine car drives the whole road too.

---

## 2026-12-28: Paddle wheels, and the first sand (Stage 24)

**What happened.** The Dusty Dunes prize exists before Dusty Dunes does.
Paddle wheels are a new chest part that goes on an axle in place of a wheel.
Springs fit on them, they count as wheels for leaving the garage, and they
roll with the design's gold paddles turning round.

**The sand had to come first.** A prize that beats sand means nothing
without sand to beat, so ground can now be marked as sand. On sand a plain
wheel grips less (0.8 instead of 1.2) and feels a drag of 45 × its speed,
the numbers from LEVELS.md. Paddle wheels ignore both. The grip is set each
time a wheel touches the ground (Planck's pre-solve), so the same patch of
sand can be slippery for one car and solid for the next.

**What it feels like.** On flat sand the difference is small: about 13 m/s
instead of 14. Sand hills are where it shows. A car with no engine climbs
about 10 m up a 20° sandy slope on wheels, and twice that on paddles. That
lines up with the plan for the level: rolling dunes, where the prize really
helps but starter parts still get you through.

**A catch.** The paddles make the wheel bigger, and a bigger wheel spinning
at the same rate goes faster. So a paddle wheel is geared: it spins slower
with more torque, and on ordinary ground it drives just like a wheel.

---

## 2026-12-28: A map to pick from (Stage 23)

**What happened.** Tapping Go in the garage used to drop you straight into
Green Hills, because there was nowhere else to go. Now Go opens the level
map: eleven stops along a winding road, the first six along the bottom and
five back along the top, just like the design. Green Hills glows. The rest
are dimmed, with a padlock and "Coming soon", because they aren't built yet.

**Small touches.** Tap a closed stop and it wiggles and tells you why,
instead of silently doing nothing. A small child will tap everything, and
every tap deserves an answer. A finished level gets a teal tick. The road's
dotted centre line marches slowly along (and stops under Reduce Motion).
Driving has a new map button next to the garage one, and "Level complete!"
now leads back to the map.

**Together.** Both players see the same open levels: a level open for
either of you is open for both. Whoever taps first takes everyone on the map
there, and the other screen says "Sam picked Green Hills!" for a second
before the drive starts. The server checks the level really is open before
it passes the pick on. Picks are numbered, so a second trip to the same
level still counts. Someone arriving at the map later knows to ignore the
pick from last time. If the other player is already out driving, a name tag
on their stop shows where they are.

**Choices.** The road isn't a fixed picture. It's drawn through the middles
of the stops after they're laid out, so it fits any screen, from an iPad to
a phone held sideways. One catch: a two-line name like "Whispering Woods"
pushed its disc up and broke the line. So the labels now hang below the
discs, outside the layout. The prize pictures are cut from the design's map
by `npm run extract-prizes`, the same way the parts and robots are.

---


## 2026-12-28: There's a way out of Green Hills now (Stage 22)

**What happened.** Until today, reaching the gate did nothing: you parked
next to it and that was it. Now it finishes the level. A gold star bursts
out, the card says what opened next, and the server writes the finish into
your save, the same way it saves a chest.

**One level became many.** The code said "Green Hills" in a dozen places:
the protocol called being out driving `hills`, the chest list was
hard-wired, and the level types lived inside the Green Hills file. Now:
- `levels.ts` lists all eleven levels from the map, built or not;
- `registry.ts` holds the ones that exist;
- each level's chests carry their own parts.

Adding Dusty Dunes will mean adding it to one list.

**The unlock rule has a twist.** Finishing a level opens the next *built*
one, not just the next number. So when Green Hills is beaten before
Whispering Woods exists, Dusty Dunes opens instead, and the map keeps its
final numbering. Playing together, a level counts as open if either player
has opened it. The server checks that before saving a finish, because a
finish for a locked level is either a bug or a curious child at the
console.

**Old saves.** A profile saved yesterday has no list of finished levels; it
loads with an empty one. A tab left mid-game with the old `hills` place
reads as Green Hills rather than throwing the player back to the start.

**The pit that bit.** To see the card for real, a browser test plays the
whole level like a child: hold right, hold fire, never boost. It got stuck.
In the simulation the story was clear:
- a car without a spring can't hop the Rumbleball on the exit ramp, so the ram stops it dead;
- it rolls back into the pit at 8 m/s;
- it comes to rest wedged between its booster on the wall and its armour on the floor, with both wheels in the air.

A wider pit, or a bevelled corner, didn't change the ending, because no
pit is wide enough for a car that arrives tilted. The game already has an
answer: "Stuck? Back to the flag". With it, the same driver finishes in 58
seconds. The level stays as it was, the browser test taps "Stuck?" like a
child would, and the wedge goes on the list of gameplay tweaks.

---

## 2026-12-28: The robots get their faces (Stage 13b)

**What happened.** The stand-in shapes are gone. Every robot on the road is
now the Robot guide's own drawing, cut into the pieces that move.

**Cutting, not redrawing.** The guide draws each robot as one SVG symbol. A
new tool, `npm run extract-robots`, splits each symbol by its top-level
elements:
- a body and one wheel for Zipbug;
- a rotor for Buzzbolt;
- a head, spring and foot for Boingo;
- spikes for Rumbleball;
- treads and a shield for Blockhead;
- a claw and tail for Snapjaw.

Every piece keeps the guide's coordinates, so putting a robot back together
is just placing sprites where the guide drew them. The tool refuses to run
if any element ends up in no piece, so a change to the guide can't quietly
lose an antenna. The SVG helpers it shares with the first design tool moved
into `tools/svgTools.ts`. Rerunning that tool rewrote `art/` byte for byte,
which proved the move changed nothing.

**One snag: the wheels.** The guide's wheels are perfect rings, and a
spinning ring looks exactly like a still one. The tool adds three faint
spoke marks. Wheels and spikes turn by the distance the robot actually
moved, so they never skid. That also means they keep turning under Reduce
Motion, because it's real movement, not decoration.

**What a child has to read.** A sleeping robot has its eyes shut and looks
greyer. A warning glows orange round the eyes, and each robot also *does*
something: Boingo crouches on its spring, Rumbleball revs its spikes and
shudders, Snapjaw raises its claw. An open weak spot glows red: Blockhead's
shield swings down like a drawbridge, uncovering its target. A dizzy robot
has stars. A hit flashes red and jolts.

**Snapjaw's reach.** In the guide its claw tip is 2.7 m out, but a grabbed
car can be held almost 4 m away. So while it holds a car, its arm stretches
out to meet it. Otherwise the grab would look like it happens at a distance.

**The gallery.** `/?gallery=robots` lines up all six robots with a button
for each state. It made checking the art take seconds instead of a drive to
each robot, and an e2e test now clicks through every state on iPad and
iPhone sizes and fails on any error.

---

## 2026-12-28: The Robot guide comes to Green Hills (Stage 13a)

**What happened.** A design canvas arrived with nine robots, a level map and
ten new levels. We start with the robots, as decided. Green Hills swaps the
placeholder Scrapper, Bolter and Crusher for the guide's robots:

- a swarm of Zipbugs (drive over them);
- a Buzzbolt dropping bolts from above (shoot it, or hop into it);
- a Blockhead behind its shield (shoot when it peeks, from above, or drill);
- a Boingo that leaps and squashes (drive under, hit it dizzy);
- a Rumbleball that rams (hop it into the pit wall);
- Snapjaw guarding the gate (wiggle free of its claws).

**The code split up.** One file had stopped making sense for six behaviours.
`shared/sim/robots/` now holds:

- `kinds.ts`, the numbers;
- `types.ts`, the shared types;
- `squad.ts`, what every robot shares: waking, giving up, damage, the drill, bolts and pickups;
- one small file per size of robot.

A robot's weak spot is a single `open` timer. The renderer glows red
whenever it's above zero, which is the guide's "aim for anything that glows red".

**The tests kept turning up design problems.**

- *Buzzbolt:* hovering 3 m ahead, it never hit anyone. Nearly overhead, it's a threat, and a hop reaches it.
- *The drill:* a car drives through a Blockhead in a third of a second, so the drill's steady grind did almost nothing. Now its first touch is a 100-point smash.
- *Rumbleball, too big to hop:* a hop lifts the car 1.76 m, and a 1.8 m ball can't be cleared. The guide's 1.8 m includes its spikes, so the hit circle is now the solid 1.4 m ball.
- *Rumbleball, clipping the back wheels:* a ram now only counts while the ball is still coming at you.
- *The bot run:* the first version reached the gate in 37 s barely scratched, because Blockhead and the Rumbleball never got a turn. With earlier first warnings and a better spot for the ball, it's now 40 s and health down to 63.
- *The pit:* one version rammed the car back into the narrow pit, where it wedged against the wall. A gentler shove fixed it. No child should need the Stuck button because of a robot.

**Holding a car.** Snapjaw's grab is the first time a robot controls the car.
While a robot holds it, the run ignores the driving controls and pulls the
car to the claw each step. Wiggling counts left-right swaps. It always lets
go after 4 s, so being grabbed is never a dead end.

---

## 2026-12-28: Robots wake up along the road (Stage 12)

**What happened.** Green Hills now has seven robots on it: four Scrappers that
roll at you and bump, two Bolters that glow orange for 0.8 s and then send a
bolt skimming along the ground, and a Crusher parked in front of the gate.
The Crusher lifts its foot for 1.5 s before it stomps. It is also a solid
block, so nothing gets to the gate until it falls. Destroyed robots
sometimes leave a green health pickup. The Crusher always does.

**Why they aren't physics bodies.** Robots follow the ground by looking down
for it (`groundBelow`) instead of being simulated. That makes them
predictable, which matters when a seven-year-old is learning their rhythm.
It is cheap, and it means the host can run them for both players later
without physics drifting apart. Only the Crusher has a body, a static box,
because it has to stop cars for real. The drill hurts robots by overlapping
them (`Vehicle.drillBox()`), not by contact.

**The squad never touches the car.** `RobotSquad.step` is handed a `Prey`
(where the car is, plus `hurt`, `heal` and `shove`). That keeps the robots
blind to who they are fighting, so the same squad can take two players
in Stage 18.

**The bot found a real flaw.** The headless test drives the starter build
through the whole level, holding right and Fire. The first run cleared every
robot, Crusher included, in 26 seconds, then got wrecked anyway. A Scrapper
it had driven past chased it 40 m to the end and bumped it from behind for
half a minute. The cannon only points forward, so there was no way to fight
back. The fix is a rule: a robot you have driven past gives up and goes back to sleep.

**Drops are steady, not random.** Whether a robot drops a pickup comes from
a hash of its id, so tests and (later) both players' screens agree.

**Small things.** Pixi draws a circle with a number of sides set by its radius in local units, and
ours are metres, so a Scrapper came out as a 12-sided shape. Robot circles
are now 32-point polygons. Tests about chests and checkpoints use
`QUIET_HILLS` (Green Hills with no robots), so a robot bumping the car can't make them flaky.

---

## 2026-12-28: The cannon fires, and cars can get hurt (Stage 11)

**Why fighting before levels.** Lots of levels need a reason to fight, so the
plan gained a Fighting milestone: three sizes of robot along the road, then
Clankosaurus. This first stage is the player's side: a cannon that fires and
a car that can be hurt.

**The cannon.** A Fire button appears when a cannon is fitted. Holding it
fires a shell the moment it's pressed, then one every 0.6 seconds for each
cannon. Two cannons take turns rather than firing in pairs, so the rhythm
stays even. Aiming with a thumb is no fun, so each shell picks the nearest
target within 35° of where the car points and allows for its own drop. With
no target it just fires straight ahead.

Shells are moving points, not physics bodies. Each step checks the whole path
from last position to new: a ray cast stops it at the ground or a rock, and a
segment-circle test finds a target. A fast shell can't skip through a small
robot between frames, and the shells never shove the world around. The
muzzle position comes from the cannon art itself (the barrel ends 34 of its
82 units down), so shells leave the barrel wherever the cannon is mounted.

**Health.** Every car has 100, shown in the dark pills at the top left from
the explore reference, with the other player's pill beside yours when
playing together (their device already sent its health with each move; now
it's the real number). After 5 seconds without a hit it tops up slowly.
Armour takes 40% off. The shield takes 25% off and stops bolts and scrap
outright when they hit the front, so facing a robot with a shield is a real
tactic. An empty bar wrecks the car, which already knew how to come back at
the last flag; now it comes back at full health. Robots call
`ExploreRun.hurt()` when they land a blow, from the next stage on.

**A bug only a second finger finds.** Each drive button captures its
pointer so a sliding thumb stays on it. If capture threw, which it does for a
pointer the browser doesn't know, the press was lost entirely. The press now
counts first and capture is a bonus.

**Checks:** 240 unit tests (18 new: damage sums, regen timing, the aim cone,
fire rate with one and two cannons, shells stopping at the ground, wrecking
and coming back), 21 WebKit tests (new: Fire only with a cannon, Drive and
Fire held by two fingers at once). Screenshots at iPad and two phone sizes.

---

## 2026-12-27: Playing together (Stages 14–16, minus the boss), and Start again

**Meeting up.** Two iPads need somewhere to find each other, so the server
now keeps rooms (`server/rooms.ts`). A room has a four-letter code from an
alphabet with no lookalikes (no O, I, L, S, B or Z, no digits), a host, the
two players' ready states and the rocks smashed so far. The same household
player can't be in one room twice, but the same *device* coming back is
always let in, because a reloaded Safari tab often opens its new connection
before the old one has closed.

One player taps New game and gets the code in big letter tiles, plus a QR
code of `/?join=CODE`. The other types it (one hidden input over four boxes,
so the keyboard, paste and VoiceOver all just work) or scans it and gets a
"Join game KQXF" button. Both screens move on by themselves when the second
player arrives: there's no lobby to tap through.

**The garage, together.** The strip from the design reference shows the other
player's car redrawing as they build, with one line about them ("Sam is
ready!", "They found the drill. You haven't yet."). Go now means "ready".
You leave together when both are ready, and there's nothing to wait for if
the other player is already exploring or has dropped out. The rule is one
pure function, `partnerLetsUsGo`, so it's tested without a browser.

**Driving together.** Each device sends its car's pose 20 times a second, and
only when someone is there to see it. The other car is drawn 100 ms in the
past and blended between the updates either side (`RemoteTrack`). The two
devices' clocks never agree, so each update is placed by the sender's own
spacing plus the smallest delay seen so far. A late packet then lands where
it belongs instead of making the car stutter. The car is only drawn, never
simulated, so it can't bump yours. When it's off screen, an arrow in their
colour with their name sits at the edge, on the line from the screen's
centre. A rock one player drills is gone for both, including for anyone who
joins later.

**When Wi-Fi blinks.** A dropped player keeps their place for 60 seconds
(`DROP_GRACE_SECONDS`, shared by both ends). If they were host, the other
player becomes host at once, ready for the boss. The other screen shows
"Waiting for Sam… 59" with "Carry on alone", which just puts the banner
away. Coming back gets a cheerful "Sam is back!". Safari reloads background
tabs, so while a player is in a game together the tab remembers the code,
the player, where they were and their checkpoint in `sessionStorage`. A
reload lands straight back in the garage or the hills.

**Start again.** A ↺ button next to the garage button asks "Start the level
again?" with Keep going focused, because a stray tap shouldn't wipe a run.
Yes rebuilds the drive from the first flag. Found parts and opened chests
are saved on the server, so they stay.

**A testing lesson.** Two-browser tests that leave their pages open slow every
later test to a crawl (a page load hung for a whole minute), so each test now
closes what it opens.

**Checks:** typecheck and lint clean, 222 unit tests (22 for rooms), 20 WebKit
tests including seven with two browsers. Screenshots checked at iPad,
iPhone 16 Pro Max in Safari, and small-phone sizes.

---

## 2026-12-27: Chests open (Stage 9), and the wheels sit right

**The moment a chest opens.** The server had known how to open a chest
since Stage 2. What was missing was the car *touching* one. `ExploreRun` now
fires `chestTouched` when the car's centre is within 2.4 m sideways and
between level with the chest's base and 2.5 m above it. "Level" does real
work: a car on the cave floor sits 0.4 m below the shelf chest, so it has to
hop up the step, and a car on the lower road can't grab the arch chest from
underneath. Each chest fires once, and chests already open never fire.

The screen opens the lid at once, with light pouring out, and asks the
server. When the server replies with a part, the found-a-part dialog shows
it spinning in a burst of rays, with "Keep driving" and "Fit it now". It's a
proper modal: focus starts on Keep driving, Escape means the same, Tab stays
inside. While it's up the car waits with no buttons held. Fit it now opens
the garage with the part picked, marked "New!", and scrolled into view. The
drive resumes from the last checkpoint, so fitting the spring found past the
gap doesn't send you back to the start.

**Black discs behind the wheels.** The design draws each wheel well as a
full dark circle (radius 72) behind the body. Our wheels are radius 57, so
the lower half of each well hung below the sill as a big black disc, and an
empty car showed two whole black circles. `tools/extract-design.ts` now
cuts each well off at the sill (y 262), leaving just the arch, as the
reference picture shows it.

Checks: 186 unit tests (7 new on chest touching), 12 WebKit e2e tests. The
new one drives into the hilltop chest in a real browser, fits the drill,
then confirms a brand-new browser still has it while Player 2's chest stays
closed.

---

## 2026-12-27: The garage gets room to breathe on iPhone

The first real-device report: on a phone the car was a postage stamp,
about 130 px tall, and its round "fit here" buttons sat on top of each other.
The height was going to the header, the panel's title row, its padding and
the tray. Now, on short screens only, the title row floats over the stage's
top corners (the car sits in the middle, so they're empty), the padding all
but goes and the tray slims to 64 px. The car comes out about three times
bigger, and the buttons stay at least 62 px apart even on an iPhone SE.
Shrinking the buttons instead was ruled out: the spec wants 48 px targets.

**Round two, after a real iPhone.** The first fix was tested at 390 px tall.
Real Safari, with its address bar, tab bar and home-indicator strip, leaves
about 320 px, and the spots overlapped again. Trimming padding couldn't win
that, so phones get their own layout. The car stage runs from the top of
the screen to the tray. The back button, player name, stats and Go button
stack in a 176 px column on the right; the vehicle panel is unwrapped with
`display: contents` so its stats can join that column. The dots shrink to
42 px but keep a 52 px invisible target. A new e2e test opens the garage at
838 by 319 and fails if any two spots overlap.

Also in git now: github.com/burningpaper/buildandfight. For now the game is
played locally with `npm run play`; Vercel can't hold the WebSocket server
or the save files.

---

## 2026-12-27: Green Hills becomes a real place (Stage 8)

**A side-on world has no forks.** A car always rides the top surface, so the
spec's "lower road" and "side path" had to be built in layers. The booster
gap lands on a rock *arch*; miss it and you fall onto a road that runs
underneath and out into the valley. The cave sits under the road, plugged
by a gentle mound of cracked rocks that anyone can drive over. Drill them
and the road opens up beneath you.

**The probes kept saying no.** The 14 m gap fell first: a downhill run-up
gets every car to full speed, and at full speed the starter car sailed
across without boosting. Measured properly, cars land 9–14 m out without
the booster and 20–25 m with it, so the gap is now 17 m. Next, a car at full
speed jumped clean over the 5 m cave hole, so it's 8 m. Then the 1 m step:
a hop has to carry *both* axles past the corner, so it's a running jump. At
the spec's 5 m/s it worked from one exact spot. A 6 m/s hop and a 0.5 m
bevel on the corner widened that to a 2.5 m stretch, and a car with no
spring still can't get up.

**Nobody gets trapped.** A driller who skipped the spring can drop into the
cave and then not get out. Rather than ruin the cave, `ExploreRun` notices
5 s of pushing without moving and the screen offers "Stuck? Back to the
flag". The cave's exit drops 2.3 m into a pit, so no one can sneak in the
back way to grab the shield without drilling.

**One rulebook for driving.** `shared/sim/exploreRun.ts` owns the car, the
level bodies, checkpoints (crossed within 6 m of the flag and no more than
2 m below it, so the lower road doesn't count as "over the gap"), wreck and
come back after 3 s, the stuck check, and the drill. The drill got a
slightly larger *sensor*: its box rarely pressed into a gentle rock pile, and
the spec says it works "on contact". The client's `DriveSession` is now a
thin pose-blending wrapper; `LevelView` draws earth, caves, grass, trees,
flags, chests, rocks (which burst into tumbling pieces) and the gate.

**Small catches from screenshots.** The "Stuck?" button showed the whole
time, because `display: flex` beat the `hidden` attribute. There's now a
global `[hidden] { display: none !important }` and an e2e test for it.
Notices moved below the garage button, which owns the top centre.

Checks: 179 unit tests (18 level, 11 explore-run), 6 WebKit e2e, types,
lint, build. The old test track and terrain view are gone.

---

## 2026-12-27: Milestone 2, the garage (Stages 5–7)

**One rulebook.** `shared/rules/build.ts` answers every "can this go there?"
question as pure functions: `mountsFor`, `fit`, `remove`, `tapMount`,
`canLeaveGarage`, `sanitiseBuild`. The garage, the server and the tests all
call the same code. The spec's mount table is written out a second time in the
tests, independently, so a typo in one place can't quietly agree with itself.
Two rules the spec implied but didn't spell out: covering the cabin with
another part removes the cabin *and* its roof part, and removing a wheel
takes its spring with it.

**The server is the real save.** Each profile is one JSON file in `data/`,
written to a temp file, flushed, then renamed, so a crash leaves the old save
or the new one, never half. Writes for one player queue up so quick taps can't
interleave. A save that can't be read is set aside (never deleted) and the
player starts fresh. Builds from the network are cleaned against what that
player owns, so a found-part can't be faked into a build.

**Chests, tested hardest.** `openChest` is a pure function over one player's
collection, and the server only ever applies it to the opener. Tests prove that
Player 1 opening a chest leaves Player 2's file untouched, that opening twice
gives one part, and that found parts survive a server restart.

**Garage design choices.**
- The vehicle preview is SVG with real HTML buttons on the mounts, not Pixi:
  crisp at any size, readable by screen readers ("Fit the cannon to the
  bonnet"), and positioned in percentages of the same art units as the physics.
- "Start again" would wipe a child's car with one tap, so it offers Undo for 6 s.
- With no part picked, missing mounts pulse and the big button says what to add;
  pressing it picks the missing part for you.
- On iPhone the tray is one sideways-scrolling row and the yellow button moves
  to the header.

**A bug caught before it shipped.** The first Start screen made a profile
client for both players just to show their names; each said "hello", so the
server flipped the device between players. Names now come from a separate
`listPlayers` message, and old profile clients are disposed properly.

**Checks:** 150 unit tests; 5 WebKit end-to-end tests against the real server,
including a build that survives a brand-new browser with no cache.

---

## 2026-12-27: Foundations and Milestone 1 (Stages 1–4)

**The art was hiding.** The spec promised an `art/` folder and a `mounts.json`.
Neither existed. Everything was packed twice over (gzip, then base64) inside the
single design HTML, a page that unpacks itself in the browser. Rather than copy
shapes out by hand, `tools/extract-design.ts` undoes both layers and writes the
files the spec expected: 14 part SVGs, the world pieces, the boss split into
named groups (`head`, `jaw`, `arm`, `legFront`…), and `mounts.json` built from the
prototype's own `SOCKETS`, `SIZE` and `ANCHOR` constants. Run it again any time
the design changes. Five pieces the design never drew were drawn to match:
a closed chest, the boss's steel shield, a cracked rock, a checkpoint flag
and the boss gate.

**The roof had to learn to move.** The design pinned the cabin roof at one spot
because its cabin only sat in the middle. The spec lets the cabin move, so the
roof is stored as an offset from the cabin's corner (94, 8). A test checks the
roof lands exactly where the design drew it when the cabin is in the middle.

**Physics lives in `shared/`.** The car is a Planck body with one box fixture per
part at the part's real mass, so an engine on the roof really does raise the
centre of mass. Wheels hang on wheel joints, so the spring is the suspension and
the motor drives it. Because none of it touches the screen, Vitest can drive a
car up a 25° slope in a few milliseconds.

**Two findings changed the design:**

1. *Holding "right" in the air flipped every car.* The spec says left and right
   tilt the car in the air. A child holds "right" all the time, so the car
   spun nose-first into the ground. Now left/right lean the car towards ±35°,
   like a spring, and letting go levels it. It still tilts; it just can't flip.
2. *The 13 m gap could be crossed without the booster.* With a real car body,
   the front wheels catch the far edge and the motors haul the car up. We
   tested every build, run-up and button pattern: at 14 m, nothing crosses
   without the booster and the starter build always crosses with it. The
   numbers live in `JUMP` in `shared/level/features.ts`; the level and the
   tests share them.

**Engines are stronger** (250 N·m per wheel, up from 150), as agreed: heavy cars
climb with an engine, and a bare cabin-and-wheels car still climbs 25°.

**Device shell.** Landscape only (a "Turn me sideways" picture in portrait), no
pinch or double-tap zoom, no bounce, no text selection, safe-area padding, and
the game pauses when Safari goes to the background. Fonts are bundled
(Nunito from the design, Lilita One downloaded once, both OFL).

**Server.** One Node process serves `dist/` and a WebSocket on port 8080, refuses
paths that try to escape `dist/`, and prints the LAN address, the Mac's
`.local` name and a QR code. `npm run play` builds and starts it.

**Checks:** 83 unit tests (rules for the art, mounts, server helpers, and the
driving numbers), typecheck and lint clean, WebKit screenshots at iPad and
iPhone sizes. Still to do by hand: drive it on a real iPad.
