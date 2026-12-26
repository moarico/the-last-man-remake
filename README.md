# Ironman

A 3D browser flying game. Start in the lair, put the armour on, defend the city, and carry the tech you win home to build better suits.

## Play

Serve the folder with any static web server and open `index.html`. There is no build step.

    npx serve .

It works with keyboard and mouse, touch, or a gamepad. Hold Shift (LT on a controller, the Boost button on touch) and you fly where you look; let go to glide, pull back to brake. The rest of the controls are listed on the title screen. Progress is saved in the browser.

## How it plays

- **Lair:** walk around in the armour, build suits in the display cases, upgrade at the hologram table, step onto the platform to launch.
- **City:** attacks come in waves and keep getting harder. Destroyed machines drop tech. The longer you stay out, the more it is worth, but you lose half of it if you go down.
- **Destruction:** walls can be blown open and buildings can collapse. Losing buildings hurts the city.
- **Secrets:** eight caches in the city, and something large in the lair.

## Code

| File | What it does |
| --- | --- |
| `js/game.js` | Player, camera, weapons, input, main loop |
| `js/audio.js` | Every sound and the score, synthesised live |
| `js/lair.js` | The lair, the suit-up scene, the hidden vault |
| `js/hulk.js` | The giant armour |
| `js/suit.js`, `js/tony.js` | The suit and the pilot: models, poses, paint |
| `js/raid.js`, `js/tech.js` | Attacks, races, landings, upgrades and saving |
| `js/foes.js` | Enemy machines |
| `js/city.js`, `js/wreck.js` | City building and breaking |
| `js/core.js`, `js/fx.js`, `js/sky.js`, `js/life.js`, `js/hud.js` | Rendering, effects, weather, traffic and people, display |

## Credits

Unofficial fan game. Suit model "Iron-man Mark 7" by 3D MODELS (CC BY 4.0). Car "Car Concept" by Eric Chadwick, Darmstadt Graphics Group (CC BY 4.0). Body from MakeHuman, lair models and textures from Poly Haven (both CC0).
