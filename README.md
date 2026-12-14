# PELAGIC

A third-person freediving game set on a fictional Bahamian shelf. Swim from the mooring through a coral channel, meet passing animals, and follow the wall into water over 100 m deep. Breath is unlimited.

![The live title scene](screenshots/title.jpg)

## Run locally

Use Node.js 22 or newer with npm and a desktop browser with hardware-accelerated WebGL 2.

```sh
npm ci
npm run dev
```

Open [the local game](http://localhost:5173/) or the URL Vite prints. Click **Start Diving** to begin and enable sound. All models, textures and code load from the local server. Only dependency installation requires network access.

For the production version run `npm run build` followed by `npm run preview`. Open [the preview](http://localhost:4173/). The generated `dist/` folder can also be served by any static HTTP server. Opening the HTML directly from the filesystem won't load the modules and GLBs reliably.

## First dive

Stay still for about five seconds for the first tiger shark pass. Press **E** when prompted. For a side view, toggle **C** and drag horizontally. Press **C** again to return behind the swimmer.

From the starting heading, hold **W** and **Shift** through the sand channel for about 22 seconds. As the reef falls away, drag down to see the wall, release **W** to coast, then turn around to see the cliff face. The humpback travels along the deep side of the wall. Timing and visibility affect encounters.

| Control | Action |
| --- | --- |
| W / ↑ | Swim in the current direction |
| A and D / ← and → | Steer |
| S / ↓ | Brake |
| Mouse or trackpad drag | Look and steer, including up and down |
| Space | Ascend |
| Q or Ctrl | Descend. Q avoids system shortcuts on a Mac |
| Shift | Stronger kicks while moving |
| E | Redirect a curious shark during a close pass |
| Wheel or two-finger scroll | Change camera distance |
| C | Toggle independent look. Keep swimming on your previous heading |
| H | Hide or restore all HUD elements |
| Esc | Pause, adjust settings or resume |

Settings include graphics quality, render scale, camera distance, field of view, sensitivity, volume, visibility, peaceful mode, curiosity and fullscreen. Changes last for the current page session. The resolution percentage is relative to the browser viewport in CSS pixels. Try Balanced or Low and 80% resolution on slower machines. Low disables dynamic shadows.

Occasionally missing a close pass costs 20 health. Recovery begins after ten seconds without damage. At zero health you return to the boat. Peaceful mode disables damage. Set curiosity to zero to turn off investigations. **Shark behaviors and redirection are fictional game mechanics and provide no real-world safety guidance.**

## How it works

- `src/main.ts` coordinates the scene, simulation, and animation loop. The game uses Three.js, WebGL 2 and GLSL throughout.
- `src/ocean.ts`, `atlas.ts` and the GLSL files implement surface waves, Fresnel reflection, refraction, depth and distance absorption, sampled light shafts, projected caustics, and ACES tone mapping.
- `src/swim.ts` and `diver.ts` drive a jointed, procedurally modeled diver with flexible fins, gliding, drag, buoyancy and camera clearance checks.
- `src/terrain.ts`, `reef.ts` and `branches.ts` build the seabed, boat, rock arches and coral. Terrain and collisions share a height function. The playable region spans about 480 m with an inward current at the edges.
- `src/models.ts`, `wildlife.ts` and `shoals.ts` animate the animals. The large population includes three tiger sharks, two hammerheads, three reef sharks, four dolphins, two turtles and one humpback. Schools use local flocking and avoidance.
- `src/audio.ts` generates the soundscape with the Web Audio API. `src/interface.ts` manages input, HUD and settings.

See [asset credits and licenses](ATTRIBUTIONS.md) and [gameplay captures](screenshots/).

## Verification

With the dev server on port 5173, run `npm run qa` from another terminal. This uses installed Chrome via Playwright. For WebKit, run `npx playwright install webkit` once and then `WEBKIT=1 npm run qa` on macOS. The development-only `?inspect` mode advances a fixed simulation clock. Checks cover movement, camera orbit, the opening approach and redirect, HUD, pause, damage, healing, peaceful mode, respawn and swimming to the drop-off. Some scene checks position the player or animals directly to reproduce specific angles.

With the built preview on port 4173, run `npm run qa:production` to test real-time input, local asset responses and 1080p frame timing. `RECORD=1 npm run qa:production` also captures a silent canvas video and playback frames. Test output goes to the ignored `qa-output/` directory.

## Limits

This is a real-time approximation. The source animals are static meshes with procedural deformation. Close views can reveal mesh or joint seams. Collision volumes approximate fins, coral and animal bodies, so occasional overlap and tight camera angles are possible. The reef uses repeated, varied assets and distant detail changes can be visible. The surface uses screen-space refraction and an analytic sky. The audio is synthesized. The game does not model dive physiology.

### Local results

Production build and browser checks passed on an Apple M1 Pro. At 1920 × 1080, headless Chrome with Metal reported 59.8 FPS in the shallows, 59.9 while swimming on High and 59.8 on Low. Each sample covered 3.6 seconds of animation frames. Sustained performance will vary. Vite reports a large bundle warning for the Three.js build. The same gameplay scenarios passed in Playwright WebKit. The Safari application itself and audio playback through speakers were not verified.

| Capture | What to look for |
| --- | --- |
| [Shallows](screenshots/shallows.jpg) · [Boat](screenshots/boat.jpg) · [Waterline](screenshots/surface.jpg) | Rippled sand, anchor line and refraction |
| [Approach](screenshots/approach.jpg) · [Redirect](screenshots/side.jpg) · [HUD off](screenshots/hidden.jpg) | The first pass and the diver's reach |
| [Coral](screenshots/coral.jpg) · [Channel](screenshots/channel.jpg) · [Looking up](screenshots/window.jpg) | Reef geometry, fin stroke and surface light |
| [Hammerhead](screenshots/hammerhead.jpg) · [Humpback](screenshots/whale.jpg) | Relative scale of the diver and larger animals |
| [Edge](screenshots/edge.jpg) · [Cliff](screenshots/wall.jpg) · [Deep water](screenshots/deep.jpg) | The shelf breaking away and the loss of light at depth |
| [Short recording](screenshots/swim.webm) | Production build swimming and free look, silent WebM |
