# patatsausgames.com

The website of PatatSaus Games: a tiny Dutch-Japanese planet you can walk around on. Talk to the fries,
do their silly errands, find the seven golden fries and drift around in the Patatbak.

Built with [three.js](https://threejs.org), TypeScript and [Vite](https://vite.dev). Everything you see is
made in code: no 3D models or textures are loaded.

## Run it

```sh
npm install
npm run dev        # local server with hot reload
npm run check      # type-check, lint and unit tests
npm run build      # production build in dist/
npm run deploy     # checks, builds and publishes dist/ to the gh-pages branch (served by GitHub Pages)
```

## How it's put together

`src/main.ts` starts the game, or falls back to the text version when WebGL isn't available.
`src/game/game.ts` is the composition root: it builds every part, wires them together and runs the frame
loop. Every other module does one job and gets what it needs passed in.

| Folder | What's in it |
| --- | --- |
| `math/` | Seeded random numbers and geometry on the sphere (directions, bearings, great circles) |
| `world/` | The planet: terrain and river, roads, what you can stand on, landmarks, the hamlet, trees and woods, paths, greenery, props, the sheep meadow, birds |
| `nav/` | Route finding: a net of points over the planet, A\*, and string pulling |
| `actors/` | The player fry, the locals and the rules for who may step where |
| `vehicle/` | The Patatbak drift car and its tyre smoke |
| `game/` | Quests, golden fries, conversations and what happens when you walk up to things |
| `sky/` | Clouds, far-away planets and the day/night cycle that follows your clock |
| `camera/` | The camera rig, the intro swoop and the sun that rides along |
| `input/` | Keyboard and pointer controls |
| `ui/` | The page around the world: info cards, chat bubble, quest log, toasts, hints |
| `render/` | Cel-shaded materials, ink outlines, instanced props and canvas-drawn textures |
| `platform/` | Browser facts and saving to localStorage |
| `content/` | Reads the locals' names and lines from `index.html` |

A few things worth knowing:

- **Positions are directions.** Something on the planet is a unit vector from its centre. Moving is
  rotating a pivot at the centre; distances are angles in radians.
- **The world is seeded.** Every builder draws from one seeded random stream in a fixed order
  (`world/buildWorld.ts`), so every visitor sees the same planet and screenshots can be compared
  between builds.
- **Roads come first.** `world/roads.ts` is pure maths (smooth centre lines through hand-picked points), so
  everything placed later can keep off the asphalt. The Patatbak is faster on it, and the locals don't loiter there.
- **Repeated props are instanced.** Lamps, poplars, reeds, fence posts and the woods use `render/instanced.ts`:
  one draw call per part (plus one for its outline), however many there are.
- **Static scenery is merged.** Things that never move and aren't clickable are marked with `markStatic`
  and merged into one mesh per material after the outlines go on (`render/staticBatch.ts`). On slow devices
  `render/resolution.ts` lowers the render resolution until the frame rate holds.
- **Content lives in the page.** The info cards and the locals' everyday chatter are in `index.html`
  (which is also the complete text version of the site), so they can change without touching code.
  Quest texts are in `game/questData.ts`.
- **Pure logic is tested.** Terrain, route finding, the day cycle and the quest book have no DOM or
  WebGL in them and are covered by Vitest (`*.test.ts` next to the code).

## Handy URL switches

Used for screenshots and debugging: `?hour=17.5` pretends it's that time of day, `?at=lat,lon,heading`
drops you somewhere, `?shot=1` freezes the intro camera and `?cam=x,y,z,tx,ty,tz` places the camera
freely. In the browser console, `__patatsaus` has hooks like `goTo('studio')` and `driveFrom(lat, lon, heading)`.

## Assets

- `public/brand/` – logos, avatars, the LinkedIn banners and the social preview image
- `public/fonts/` – Zen Maru Gothic (SIL Open Font License, see `public/fonts/OFL.txt`)

© 2026 PatatSaus Games. All rights reserved.
