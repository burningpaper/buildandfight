# Build and Fight: v1 spec

> **This is the spec for the first version, and the game has grown since.** Where they differ, the numbered decisions at the end of `IMPLEMENTATION_PLAN.md` win. The main changes:
>
> | Section | What it says | What the game does now |
> |---|---|---|
> | 2 | One level, 10 parts, buggies only | Twelve levels, a part to win in nearly every one, and helicopter and walker bodies |
> | 7 | "There are no lives and nothing is lost" | Five explosions send everyone back to the start of the level. Parts and chests are still never lost |
> | 8 | Health recovers after 5 seconds | Health comes back only from pickups, vines and new flags |
> | 8 | Cannons aim within 35° of straight ahead | Cannons aim all round |
> | 9 | `hitBoss` and boss messages | One device runs all the robots and the boss, using the messages in `shared/protocol.ts` |

## 1. The game

Two players, each on their own iPad or iPhone, build vehicles from parts, explore a level, find chests that unlock new parts, and beat a robot dinosaur boss together.

**The loop:** build in the garage → drive and explore → find chests → go back and fit the new parts → beat the boss.

**What makes it special**

1. Vehicles look like real machines. Parts bolt onto mounting points; there is no block grid.
2. Chests belong to whoever finds them. If Player 1 opens a chest, Player 2 still has to find that chest for themselves.
3. The boss has two jobs to do, so different vehicles help each other.

**Who it's for:** a parent and a child who reads short words confidently. Use pictures first, few words, big buttons, and no way to lose progress.

`reference/` has pictures of the three main screens. Match their look and layout. Where a picture and this document disagree, this document wins.

## 2. What's in v1

| In | Not yet |
|---|---|
| One chassis (the buggy) | Helicopter and other chassis |
| 10 parts: 7 to start, 3 in chests | Propeller and magnet (art is included) |
| One level with 3 chests | More levels |
| One boss | More bosses |
| One or two players, co-op | Players fighting each other |
| Playing over home Wi-Fi | Playing over the internet, accounts, App Store |

The reference pictures show Player 2 in a helicopter and 12 parts in the tray. In v1 both players drive buggies (orange and blue), and the tray shows only the 10 parts that can be found.

## 3. Build order

Build one milestone at a time. Each ends with something to play.

### Milestone 1: Drive

One buggy with a fixed set of parts on a short hilly test track. Left, right and Boost buttons.

Done when:
- It runs on an iPad in Safari from a Mac on the same Wi-Fi.
- The wheels turn, the suspension squashes, and the body tilts over bumps.
- The car can climb a 25° hill.
- If it lands upside down, it turns itself back over.
- `?debug=1` shows sliders for the main driving numbers.

### Milestone 2: Garage

Build the vehicle from the 7 starter parts, then drive exactly what was built.

Done when:
- Picking a part shows every place it can go, and nowhere else.
- Parts can be fitted, swapped and removed by tapping.
- Adding or removing an engine clearly changes how it drives.
- The build is still there after closing Safari and coming back.

### Milestone 3: Explore

The full level, checkpoints, and three chests.

Done when:
- Unfound parts are faded in the tray and light up once found.
- Each chest can be reached in the way section 7 describes.
- Found parts are still there after restarting both the server and the iPad.

### Milestone 4: Boss

The full Clankosaurus fight, for one player.

Done when:
- A player with only starter parts can win.
- Having the drill makes the fight clearly quicker.
- Every attack gives a clear warning first.

### Milestone 5: Two players

Both players in the same level and the same fight.

Done when:
- Two devices can join the same game with a 4-letter code or a QR code.
- Each player sees the other's actual vehicle, moving smoothly.
- A chest opened by one player stays closed for the other.
- Both players' hits count on the boss, and both see the same boss health.
- If one device drops out and comes back, it rejoins with nothing lost.

**Two-player comes last, but plan for it from the start.** From Milestone 1, keep "what my player did" separate from "what the world looks like", and store collections per player.

## 4. Technology

- **Language:** TypeScript, built with Vite.
- **Drawing:** PixiJS.
- **Physics:** Planck.js. Its wheel joint gives suspension and a motor in one piece.
- **Server:** one Node process that serves the game and handles messages with `ws`, on one port.
- **Menus and buttons:** ordinary HTML over the game canvas, so text stays sharp and buttons are accessible.
- **Tests:** Vitest for rules and physics, Playwright with WebKit for the two-player test.

```
client/    screens, drawing, input, sound
shared/    parts, mounts, level and boss data, tuning, message types, rules
server/    static files, rooms, saved profiles
art/       SVG artwork and mounts.json (supplied)
data/      saved player profiles (not in git)
```

**Running it:** `npm run play` builds the game, starts the server on the local network, and prints the address, plus a QR code. Also print the Mac's `.local` address, which Apple devices can open.

**Apple device rules**
- Landscape only. In portrait, show a "turn me sideways" picture.
- Respect the safe areas around the notch and home bar.
- Stop pinch zoom, double-tap zoom, text selection and page bounce while playing.
- Sound can only start after the first tap, so unlock it on the first button.
- When Safari goes into the background, pause that player and reconnect on return.
- Draw at up to 2x resolution and aim for 60 frames a second.
- Don't store progress only in the browser, because Safari can clear it. The server's saved profile is the real copy.

**Screen sizes:** design for an iPad at 1194 × 834 and check on an iPhone at 844 × 390. Scale the world to the screen height so both players see a similar amount. On iPhone, the parts tray becomes one row that scrolls sideways.

## 5. Vehicles

### Mounts

`art/mounts.json` has the exact positions, part sizes and drawing order. 160 art units = 1 metre.

| Mount | Accepts |
|---|---|
| Rear deck, middle, bonnet | Cabin, engine, cannon, wing |
| Cabin roof | Engine, cannon, wing |
| Nose | Armour, drill, shield |
| Back | Booster |
| Rear axle, front axle | One wheel, plus a spring once found |

Rules:
- The cabin roof only exists while a cabin is fitted, and moves with it. Removing the cabin also removes whatever is on its roof.
- A vehicle has exactly one cabin. Fitting it somewhere new moves it there.
- To leave the garage you need a cabin and two wheels. If something is missing, the mount pulses and the button says what to add.
- Other parts can be used as many times as there are mounts.
- One spring fits on each axle, and it needs a wheel there.

### Parts

| Part | Start or chest | Mass (kg) | What it does |
|---|---|---|---|
| Cabin | Start | 20 | Holds the driver and adds a roof mount |
| Wheel | Start | 8 | Rolls, grips and drives the car along |
| Engine | Start | 30 | Adds climbing and pulling power |
| Cannon | Start | 15 | Fires forward |
| Booster | Start | 12 | Short rocket push, then recharges |
| Wing | Start | 5 | Steadies the car in the air |
| Armour | Start | 25 | Takes 40% off damage |
| Drill | Chest | 25 | Smashes cracked rocks and boss armour |
| Spring | Chest | 6 | Adds a Hop button |
| Shield | Chest | 20 | Takes 25% off damage and blocks scrap from the front |

The chassis is 100 kg. Armour, drill and shield all use the nose, so choosing between them is a real decision. Parts change the balance: a heavy part up high should make the car easier to tip.

### Starting numbers

These were tested in Planck.js with simplified box shapes. They work as a starting point, but the feel still needs tuning on a real iPad.

| Setting | Value |
|---|---|
| Gravity | 10 m/s² |
| Physics step | 1/60 second, fixed |
| Wheel radius | 57 art units (0.36 m) |
| Wheel top spin | 40 radians/s, reached over 0.6 s |
| Turning force per wheel | 120 N·m, plus 150 for each engine |
| Suspension | 6 Hz, damping 0.7 |
| Tyre grip | 1.2 |
| Booster | 2,200 N for 1.2 s, then 3 s to recharge |
| Hop | 5 m/s upwards (about 1.2 m high) |

Test results to compare against:
- Top speed on the flat is about 14 m/s.
- A car with no engine still climbs 25°, only more slowly.
- From a 20° ramp, a car lands about 10 m away without the booster and at least 15 m away with it.

Implementation notes:
- Turn the wheel motors off while boosting, or they act as brakes.
- Long boosted jumps tip the nose down. Gently level the car in the air, and do it more strongly with a wing.
- In the air, the left and right buttons tilt the car.
- If the car is upside down and nearly still for 2 seconds, flip it upright.
- Parts of the same car never collide with each other. Players' cars pass through each other.

### Artwork

Each SVG in `art/parts` uses `currentColor` for its paint. Swap that colour as each file loads to make the orange and blue versions, and draw them to textures at 3x size. The files in `art/world` are in fixed colours.

## 6. Screens

**Start:** the game's name, two big player buttons (names can be changed), then "Play alone" or "Play together".

**Play together:** one player taps "New game" and gets a 4-letter code and QR code. The other scans it or types the code. Leave out letters that look alike, such as O and I.

**Garage** (`reference/1-garage.png`)
- Vehicle on the left, parts on the right, one big yellow button.
- Tap a part, then tap a glowing mount. Dragging the part onto the mount works too.
- Yellow plus: empty mount. Dark plus: swap. Minus: remove.
- Three bars show speed, firepower and toughness.
- With two players, a strip shows the other player's vehicle as they build it. The game starts when both are ready.

**Explore** (`reference/2-explore.png`)
- Drive buttons at bottom left, action buttons at bottom right.
- Action buttons appear only for parts that are fitted: Boost, Fire, Hop. The drill works by itself on contact.
- Holding two buttons at once must work, such as Drive and Boost.
- Health for each player is at top left. An arrow at the screen edge points to the other player when they are out of view.
- A small garage button returns to the garage at any time.

**Found a part:** the chest opens, light pours out, and the part spins above it with its name. Buttons: "Keep driving" and "Fit it now".

**Boss** (`reference/3-boss.png`)
- Same controls, with the boss's name and health at the top.

**You did it:** both vehicles, fireworks, and buttons to play again or go to the garage.

Buttons are at least 64 px on iPad and 48 px on iPhone. Every action has a sound and a small animation.

## 7. The level: Green Hills

About 200 m long, taking 2 to 3 minutes to drive through. Store it as data: ground points, objects and checkpoints. No slope is steeper than 25°.

| Distance | What's there | What it teaches |
|---|---|---|
| 0–30 m | Gentle bumps and the first small jump | Driving |
| 30–60 m | A 20° hill with **chest 1: the drill** at the top | Finding chests |
| 60–95 m | A 20° ramp and a 13 m gap, landing at ramp height, with **chest 2: the spring** on the far side | Using the booster |
| 95–130 m | Rolling hills, with cracked rocks blocking a cave | Using the drill |
| 130–160 m | A 1 m step inside the cave, with **chest 3: the shield** on top | Using the hop |
| 160–200 m | A checkpoint and the big boss gate | Getting ready |

- The gap must never trap anyone. Falling in leads to a lower road that rejoins the main path after the chest.
- The cave is a side path, so the drill and spring are never needed to reach the boss.
- Checkpoints are at 0, 60, 95 and 160 m.
- A wrecked car pops apart and comes back at the last checkpoint after 3 seconds. There are no lives and nothing is lost.

### Chest rules

This is the most important rule in the game, so test it well.

1. Every chest exists separately for each player.
2. Touching a chest you haven't opened gives you the part and saves it straight away.
3. The other player's game does not change. Their chest stays closed and their part stays faded.
4. They see only "Player 1 found something!" It doesn't say what or where.
5. A chest you've already opened stays open for you, and gives nothing more.
6. Each player's collection carries over between alone and together games.

## 8. The boss: Clankosaurus

A robot dinosaur about 4.8 m tall. It stands on the right of an arena about 25 m wide. A steel shutter covers the red core in its chest; the shutter needs drawing, as the supplied art shows the core open.

**How to beat it**

1. **Break the shutter** (100 health). The drill does 40 damage a second when touching the boss's front leg. Each cannon shot does 2.
2. **Hit the core.** The shutter falls off for 8 seconds. Each cannon shot on the core does 10 damage.
3. The shutter closes and it starts again, until the core's 300 health is gone. With two players the core has 450.

So one player can win alone with starter parts, slowly. A drill helps a lot, and one player drilling while the other shoots is best.

**Attacks.** One at a time, with at least 2.5 seconds between them.

| Attack | Warning | What happens | How to avoid it | Damage |
|---|---|---|---|---|
| Stomp | Lifts its foot for 1.5 s | A shockwave runs 4 m along the ground | Back away or hop | 20 |
| Scrap spit | Opens its jaw and glows for 1 s | Three slow lumps land where the player was | Keep moving, or face it with a shield | 15 each |

- Players have 100 health and recover slowly after 5 seconds without a hit.
- Below half health the boss's eye glows brighter and attacks come slightly faster.
- A wrecked player returns in 3 seconds. The boss keeps its damage, so trying again always helps.

**Cannon:** one shot every 0.6 seconds for each cannon. It aims itself at the nearest target within 35° of straight ahead, because precise aiming on a touch screen is frustrating.

**Art:** split the boss SVG into head, jaw, arm, leg and body groups so they can move.

## 9. Two-player design

This is a friendly game at home, so keep it simple. It doesn't need to prevent cheating.

- Each device runs the physics for **its own** vehicle, so driving always feels instant.
- It sends its position 20 times a second. The other device draws that vehicle about 100 ms behind and smooths between updates. On a bad or long connection that stretches to 300 ms at most, and shrinks again by itself.
- The player who made the room is the **host**. The host's device runs the boss, its attacks and its health.
- Each device decides when its own vehicle is hit, and tells the host when it hits the boss.
- Smashed rocks are shared: if one player drills them, they are gone for both.
- The server passes messages on, and is the only thing that saves chests and builds.

| Message | From → to | Contains |
|---|---|---|
| `join` | Device → server | Room code, player |
| `room` | Server → both | Who is here, who is host, who is ready |
| `build` | Device → server → other | Parts on each mount |
| `move` | Device → other | Position, angle, speed, wheel spin, active parts |
| `openChest` | Device → server | Chest id |
| `collection` | Server → that player only | Their parts and opened chests |
| `foundSomething` | Server → other | Player only, never the part |
| `hitBoss` | Device → host | Target and damage |
| `boss` | Host → other | State, attack, timer, health |
| `rockSmashed` | Device → server → other | Rock id |

**If someone drops out:** the game shows "Waiting for Player 2" for up to 60 seconds, with a "Carry on alone" button. If the host leaves, the other player becomes the host and the boss carries on from its last known health.

**Saving:** one JSON file for each player in `data/`, holding their name, colour, found parts, opened chests and last build. Write to a temporary file and then rename it, so a crash can't damage a save.

## 10. Look and sound

- Bright, chunky and shiny, like good toys. Copy the colours and shading in the reference pictures.
- Fonts: Lilita One for titles, Nunito for everything else. Include them in the project so the game doesn't need the internet.
- Exhaust puffs, boost flames, dust from the wheels, sparks from the drill, and a small screen shake on big hits. Leave out the shake and flashes when Reduce Motion is on.
- Engine sound rises with speed. Recording some of the sounds at home would be a good job for the child.
- Damage is sparks and wobbling, never anything gory.

## 11. Tests

**Rules**
- Every part fits only on the mounts listed in section 5.
- Removing the cabin removes the roof part.
- Player 1 opening a chest changes nothing in Player 2's collection.
- Opening the same chest twice gives one part.

**Physics, without a screen**
- A car with a cabin and wheels but no engine climbs a 25° slope.
- The 13 m gap is cleared with the booster and not without it.

**Two players, in Playwright**
- Two browsers join one room, and each sees the other's build.
- One opens a chest; the other's chest is still closed.
- One reloads during the boss fight and rejoins with the right boss health.

**By hand, on the real devices, after every milestone**
- Play for 10 minutes. Is it smooth? Can the child play without help? What did they try that didn't work?

## 12. Decisions for the chief designer

These are placeholders. Keep them in one file, `shared/names.ts`, so they are easy to change.

- [ ] The boss's name (now: Clankosaurus)
- [ ] The boss's nastiest attack (now: scrap spit)
- [ ] Which part is in the hardest chest (now: the shield)
- [ ] Both vehicles' colours (now: orange and blue)
- [ ] The level's name (now: Green Hills)
- [ ] The first new chassis for v2

## 13. Ideas for v2

New chassis as chest prizes (helicopter, monster truck, tank, hovercraft, walking robot), the propeller and magnet, more levels and bosses, parts that only one player can reach, and drawing your own paint job.
