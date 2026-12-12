# Space Racer

CS405 Project 2, Fall 2026. A Star Wars style space racer: fly an X-wing through an asteroid field to the Death Star before it finishes charging its superlaser.

GitHub: https://github.com/kacmazozan/cs405-space-racer

## Run

Needs a current Chrome or Edge (WebGPU) and Node.js.

```bash
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173). Three.js is pinned to 0.187.0 in `package.json`.

## Controls

| Key | Action |
|---|---|
| Enter | start the game; skip the intro fly-in or a cutscene |
| Mouse or arrow keys | steer left / right and up / down |
| W / S | faster / slower (between 28 and 80 m/s, the ship never stops) |
| Left click or Space | fire the laser |
| C | switch between chase and cockpit camera |
| P | pause |
| G | God mode: free camera (again G: fly back and continue) |
| God mode: mouse drag, W A S D, Q / E, Shift | look around, move, down / up, faster |
| M | sound on / off |
| R | restart |

## The game

- Score = asteroids destroyed by the laser. TIE fighters can be shot too, they are counted separately and do not change the score.
- An asteroid, a TIE fighter or a TIE bolt that hits the ship costs one of three lives; then the ship blinks and cannot be hit for 2 s.
- Reach the Death Star (1.5 × its radius) and it explodes in a short cutscene. Lose all lives and it fires its superlaser at Alderaan.
- HUD: lives, score, TIEs shot down, distance, the superlaser's charge and the speed.

## Techniques

| ID | Technique | In the code (file: function) | Where to see it in the game |
|---|---|---|---|
| T1 | UV-mapped textures in the right colour space | `src/textures.js`: `colorTexture` (sRGB), `dataTexture` and `loadTexture` (NoColorSpace for data); `src/asteroids.js`: `loadRockMaterial`; `src/shipTextures.js`: `makeShipMaterials` | ship panels, red stripes and wear; rock texture on the asteroids |
| T2 | Spherical mapping in TSL from the object-space position, seam fixed | `src/planet.js`: `sphericalUV`, `sampleWithoutSeam` (`.grad()` with derivatives of a u that does not jump), `Planet` constructor | the Death Star: trench, dish and windows stay fixed while it turns; no line at the seam |
| T3 | Sky sphere | `src/sky.js`: `makeSky`, `followCamera` (centred on the camera, no depth writes) | Milky Way all around |
| T4 | Normal maps | `src/textures.js`: `normalMapFromHeight`; `src/asteroids.js`: `loadRockMaterial`; ship, TIE and destroyer materials | raised and engraved panels on the ship (best in God mode near the ship), relief on the rocks |
| T5 | Mipmaps and anisotropic filtering | `src/textures.js`: `setUp` (`LinearMipmapLinearFilter`, anisotropy 8) | far asteroids and the far Death Star do not flicker |
| T6 | Textures used for more than base colour | `src/shipTextures.js`: `droidHeadMaterial` (emissiveMap); `src/destroyerTextures.js`: `makeMaterial` (emissiveMap, roughnessMap); `src/planet.js`: `emissiveNode` with the windows map; roughness maps on ship, TIEs and rocks | lit windows on the night side of the Death Star and on the Star Destroyers; the droid's light; shiny and dull parts of the hull |
| S1 | Ship scene graph, 3+ levels, animated parts | `src/ship.js`: `makeHull`, `makeWing`, `makeEngine`, `makeFlame`, `animate` (hull → wing → engine → flame) | wings open into X, flames flicker, droid head turns, ship banks into turns |
| S2 | Bézier cameras | `src/bezier.js`: `bezierPoint` (de Casteljau), `bezierDerivative`, `BezierMove.advance` (t += dt / duration), `piecewise` (C¹ joints), `startHandle` (P₁ = P₀ + v·T/3); `src/cameraRig.js`: `startIntro`, `Follower.follow` (chase), `switchView` and `moveEndPoints` (transition in the ship's frame) | intro fly-in, chase camera trailing the ship, C: animated switch to the cockpit |
| S3 | Star light, PBR material, day/night | `src/main.js`: `DirectionalLight` (the star); `MeshStandardNodeMaterial` everywhere | the Death Star's terminator; lit and dark sides of ship and rocks |
| S4 | God mode | `src/godMode.js`: `enter`, `fly` (own controls), `startReturn` and `flyBack` (Bézier back to the game camera); `src/game.js`: game clock stops (dt = 0) | press G anywhere in a run |
| 3.3 | Instancing | `src/asteroids.js`: `AsteroidField` (one InstancedMesh, per-instance matrix and colour); also `src/battle.js`, `src/bigExplosion.js` | 140 asteroids in one draw call, each with its own size, spin and colour |
| 3.3 | Multi-pass postprocessing (bloom) | `src/effects.js`: `makePipeline` (scene pass → bloom → add), `glowing` (HDR colours above 1) | glow of lasers, engines, explosions, the superlaser |
| 3.3 | Environment mapping | `src/effects.js`: `reflectSky` | the canopy and the metal of the ship reflect the Milky Way |
| 3.3 | Curves | `src/tieFighters.js`: `nextCurve` (TIE paths as piecewise cubic Béziers, C¹ at the joints); `src/cutscenes.js` (ship and torpedo paths) | TIE fighters swinging around the ship |
| 3.3 | Procedural geometry and textures | `src/asteroids.js`: `makeRockGeometry`, `craterHeight`; all `draw…` functions in `src/*Textures.js` and `src/alderaan.js` (value noise) | crater shapes of the rocks; all ship, TIE, destroyer and planet pictures |
| 3.3 | Particle effects | `src/explosions.js`: `add`, `update`; `src/bigExplosion.js` | flash and flying fragments when something is hit; the Death Star's explosion |

## AI use

I used AI assistance while developing the following features:

- the TIE fighters that attack and try to crash into the player's ship;
- the Death Star collecting energy (the charging superlaser) while the game goes on;
- adding music to the game;
- the sound effects;
- the cutscenes in which a planet explodes when the player wins or loses (the Death Star on victory, Alderaan on defeat);
- the X-wing squad flying next to the player and the space battle in the background;
- the Star Destroyers;
- the warning messages shown during the game (for example "The squad is gone. You are the last X-wing." and "The superlaser is almost ready. Hurry!").

I also used AI for help with debugging and for correcting the English of the report.

## Assets

| File | Source | Author | Licence | Changes |
|---|---|---|---|---|
| `public/textures/milkyway.jpg` | [The Milky Way panorama (eso0932a)](https://www.eso.org/public/images/eso0932a/) | Credit: ESO/S. Brunier | CC BY 4.0 | scaled from 6000 x 3000 to 4096 x 2048, darkened in the game |
| `public/textures/rock_color.jpg`, `rock_normal.jpg`, `rock_roughness.jpg` | [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry), Poly Haven | Dimitrios Savva, Rico Cilliers | CC0 | scaled from 2048 to 1024 pixels |
| `public/sounds/tie-flyby.mp3` | Freesound: [Elephant Trumpets Growls](https://freesound.org/s/527845/) by D.jones, [Passing Car (Wet road)](https://freesound.org/s/462862/) by Breviceps | see source | CC0 | slowed down, distorted and mixed; pitch falls at the end |
| `public/sounds/laser.mp3`, `tie-laser.mp3` | Freesound: [Star Wars Energy Blaster Shots Compilation](https://freesound.org/s/703452/) by Sheyvan (a metal slinky with a contact microphone) | see source | CC0 | two single shots cut out, slowed down, bass and echo added |
| `public/sounds/explosion.mp3` | Freesound: [big explosion](https://freesound.org/s/654171/) by lowpolygon | see source | CC0 | shortened, faded out |
| `public/music/battle-intro.ogg`, `battle-loop.ogg`, `emergency-loop.ogg` | OpenGameArt: [Outer Space Music Pack](https://opengameart.org/content/outer-space-music-pack), "Battle in Outer Space" and "Emergency!" (with alarm) | Leonardo Paz (leohpaz) | CC BY 4.0 | files renamed, not changed |
| `public/music/victory.mp3` | "Dark Star", [incompetech.com](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100534) | Kevin MacLeod | CC BY 4.0 | file renamed, not changed |
| `public/music/defeat.mp3` | "Evil March", [incompetech.com](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100727) | Kevin MacLeod | CC BY 4.0 | file renamed, not changed |
| `public/sounds/superlaser.mp3` | Freesound: [SciFi Gun - Mega Charge Cannon](https://freesound.org/s/440147/) by dpren | see source | CC0 | start and end cut off, a little quieter |

### Made for this project (no files: built in code when the game starts)

| What | Where |
|---|---|
| X-wing ship and droid: models and textures | `src/ship.js`, `src/shipTextures.js` |
| Death Star texture (colour and lit windows) | `src/planetTextures.js` |
| Star Destroyer models and textures | `src/destroyers.js`, `src/destroyerTextures.js` |
| TIE fighter models and textures | `src/tieFighters.js`, `src/tieTextures.js` |
| Asteroid shape (craters) and colours | `src/asteroids.js` |
| Alderaan texture | `src/alderaan.js` |
| Superlaser, explosions, background battle | `src/superlaser.js`, `src/explosions.js`, `src/bigExplosion.js`, `src/battle.js` |

The ship, the droid, the Star Destroyers, the TIE fighters and the target planet (a Death Star) are inspired by Star Wars; the models and pictures are made for this project.

## Reused code

| What | From | Now in |
|---|---|---|
| cubic Bezier point and derivative, C1 joints | my CS405 Project 1, `src/math/curves.js` | `src/bezier.js` |
| spherical mapping and the seam fix (`sphUV`, `wrapped`) | CS405 Week 9 code | `src/planet.js` |
| seeded random numbers | CS405 Week 9 code | `src/textures.js` |
| environment map set-up and the bloom pipeline (adapted) | CS405 Week 9 code | `src/effects.js` |
