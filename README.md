# Space Racer

CS405 Project 2. (Work in progress: controls, technique table, reused code and AI use come here.)

## Run

```bash
npm install
npm run dev
```

## Assets

| File | Source | Author | Licence | Changes |
|---|---|---|---|---|
| `public/textures/milkyway.jpg` | [The Milky Way panorama (eso0932a)](https://www.eso.org/public/images/eso0932a/) | Credit: ESO/S. Brunier | CC BY 4.0 | scaled from 6000 x 3000 to 4096 x 2048, darkened in the game |
| `public/textures/rock_color.jpg`, `rock_normal.jpg`, `rock_roughness.jpg` | [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry), Poly Haven | Dimitrios Savva, Rico Cilliers | CC0 | scaled from 2048 to 1024 pixels |
| Ship and droid textures | drawn in code, `src/shipTextures.js` | own work | | |
| Star Destroyer model and textures | built in code, `src/destroyers.js`, `src/destroyerTextures.js` | own work | | |
| TIE fighter model and textures | built in code, `src/tieFighters.js`, `src/tieTextures.js` | own work | | |
| `public/sounds/tie-flyby.mp3` | Freesound: [Elephant Trumpets Growls](https://freesound.org/s/527845/) by D.jones, [Passing Car (Wet road)](https://freesound.org/s/462862/) by Breviceps | see source | CC0 | slowed down, distorted and mixed; pitch falls at the end |
| `public/sounds/laser.mp3`, `tie-laser.mp3` | Freesound: [Star Wars Energy Blaster Shots Compilation](https://freesound.org/s/703452/) by Sheyvan (a metal slinky with a contact microphone) | see source | CC0 | two single shots cut out, slowed down, bass and echo added |
| `public/sounds/explosion.mp3` | Freesound: [big explosion](https://freesound.org/s/654171/) by lowpolygon | see source | CC0 | shortened, faded out |
| `public/music/battle-intro.ogg`, `battle-loop.ogg`, `emergency-loop.ogg` | OpenGameArt: [Outer Space Music Pack](https://opengameart.org/content/outer-space-music-pack), "Battle in Outer Space" and "Emergency!" (with alarm) | Leonardo Paz (leohpaz) | CC BY 4.0 | files renamed, not changed |
| `public/music/victory.mp3` | "Dark Star", [incompetech.com](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100534) | Kevin MacLeod | CC BY 4.0 | file renamed, not changed |
| `public/music/defeat.mp3` | "Evil March", [incompetech.com](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100727) | Kevin MacLeod | CC BY 4.0 | file renamed, not changed |
| `public/sounds/superlaser.mp3` | Freesound: [SciFi Gun - Mega Charge Cannon](https://freesound.org/s/440147/) by dpren | see source | CC0 | start and end cut off, a little quieter |
| Death Star texture | drawn in code, `src/planetTextures.js` | own work | | |

The ship, the droid, the Star Destroyers and the target planet (a Death Star) are inspired by Star Wars; the models and pictures are made for this project.

## Reused code

| What | From | Now in |
|---|---|---|
| cubic Bezier point and derivative, C1 joints | my CS405 Project 1, `src/math/curves.js` | `src/bezier.js` |
| spherical mapping and the seam fix (`sphUV`, `wrapped`) | CS405 Week 9 code | `src/planet.js` |
| seeded random numbers | CS405 Week 9 code | `src/textures.js` |
| environment map set-up and the bloom pipeline (adapted) | CS405 Week 9 code | `src/effects.js` |
