# Iron Man: the new game

Started over from nothing. No code, level, weapon, sound or suit-up from the old game is reused.
Only three.js (the 3D library in `lib/`) stays.

## What went wrong, and the rule that replaces it
| Old game | New rule |
|---|---|
| Thin laser weapons with no weight | Every hit pauses for a split second, knocks the enemy back, breaks a piece off and has a deep sound |
| Random drones now and then | Every fight is designed: a start, a build-up, a boss and an ending |
| All suits did the same thing | Each suit moves differently and has its own weapons |
| Floaty flight, wrong sounds | Heavy machine: kick on take-off, lean into turns, hard landings, recorded sounds |
| Suit-up was something you watched | You do it: each piece locks on when you time the press |

## Lessons from other games
- Anthem: flying was loved for heavy, easy controls that link take-off, dash and landing. Overheating that grounded players was disliked. So: no overheating.
- Iron Man 2 (2010), criticised for the same enemies with bigger guns, empty areas and no challenge. So: every enemy needs a different answer.
- EA's upcoming Iron Man, from previews: air-to-ground combat with no break, melee, grabs, slams into walls. So: punching and throwing matter as much as shooting.
- Hit pauses of about 30-80 ms, and camera shake that is small for small hits and large for large ones.

## Flight
Hover, cruise and supersonic, with one button to boost. Dodge roll in any direction. Dive to gain speed. Superhero landing that damages what is under it. Fly into an enemy at speed to tackle it.

## Fighting
- Repulsors: tap for quick palm shots, hold for a charged blast.
- Punch combo, grab, throw, slam into a wall or the street.
- Unibeam: earned by fighting well, clears a path.
- Block at the right moment to send shots back.

## Suits
1. Classic: all-rounder. Repulsors, punches, unibeam.
2. War suit: slow and tough. Shoulder cannon, minigun, rocket swarm.
3. Stealth: fast and fragile. Cloak, blades, takedowns from behind.
4. Nano: arms reshape into hammer, sword, shield and cannon.
5. Hulkbuster: huge. No long flight; grabs cars, pile-driver fist, rips enemies apart.

## Enemies
- Swarm: weak alone; blast the group.
- Shield trooper: guard must be broken by a punch or slam.
- Jet hunter: chases; dodge, then grab it.
- Sniper: warning line first; reach it fast.
- Tank walker: tear off its armour, then hit the core.
- Rival armours: fight like you do.
Only a few attack at once, and every big attack has a warning.

## Bosses
1. Iron giant: rip off its arms while it throws cars.
2. Whip fighter: close-range duel, all timing.
3. Flying fortress: fly inside and bring it down.

## Suit-up
Walk onto the platform and hold out your arms. Boots, legs, chest, arms, then helmet, each with its own machine, camera angle and sound. Good timing makes it faster and sparks harder. Helmet shuts, dark, eyes and screen come on. Every suit has its own version, including one that catches you mid-fall.

## Build order (each step playable before the next)
1. Flying plus one fight in one small, detailed city block
2. Suit-up
3. All five suits
4. All enemies and bosses
5. The full city and lair
