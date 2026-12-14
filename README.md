# PELAGIC

A third-person freediving and scuba game set on a fictional Bahamian shelf. Swim from the mooring through a coral channel, meet passing animals, and follow the wall into water over 100 m deep.

![The live title scene](screenshots/title.jpg)

## Run locally

Use Node.js 22 or newer with npm on the host computer. Play in a desktop or mobile browser with hardware-accelerated WebGL 2.

```sh
npm ci
npm run dev
```

Open [the local game](http://localhost:5173/) or the URL Vite prints. Click **Start Diving** to begin and enable sound. All models, textures and code load from the local server. Only dependency installation requires network access.

For the production version run `npm run build` followed by `npm run preview`. Open [the preview](http://localhost:4173/). The generated `dist/` folder can also be served by any static HTTP server. Opening the HTML directly from the filesystem won't load the modules and GLBs reliably.

## Play on an iPhone

On a trusted Wi-Fi network, build the game on your computer and serve the compiled files with Vite. After installing dependencies, run these commands in the project folder.

```sh
npm run build
npm run preview -- --host
```

Open the **Network** URL Vite prints in Safari on your phone while connected to the same Wi-Fi. Keep the host awake and the preview running. Other devices on that network can also reach the preview. Press Ctrl+C in the terminal to stop sharing. If the game is already hosted, open its URL directly.

Tap **Start Diving**. Both portrait and landscape work. Touch devices start on Low graphics to reduce rendering work. Tap pause to adjust graphics, sensitivity or camera distance and see the controls.

- Push the left stick up to swim, left or right to steer, and down to brake. Release it to coast.
- Drag the water to look and steer. Tap the eye to look independently, then tap again to follow the diver. Pinch the water to zoom.
- Hold **Rise** or **Dive** to change depth. Tap **Power** to toggle stronger kicks. You can swim and change depth or look around at the same time.
- Tap **Redirect shark** as soon as the teal countdown appears.
- To try scuba, hold **Rise** beside the boat, tap **Board boat**, choose **Scuba diving**, then tap **Enter water**.

## First dive

You start freediving beside the boat. To try scuba right away, hold **Space** until the boat prompt lights up, press **B**, then **2** and **Enter**. You can also click the boat prompt and the gear buttons. When exploring farther away, follow the arrow back and surface within 8 m of the boat to board. On deck you can review your last dive, change gear and refill before reentering the water.

Stay still for the opening tiger shark pass. When you see **Get ready to redirect**, watch for the teal **Redirect shark** prompt. **Press E or tap the prompt once** during the 2.5-second countdown. The shark keeps swimming, so moving toward it can bring contact sooner. The diver turns to meet the snout, places a palm on it and pushes it aside. The camera briefly moves to the side unless free look is active. Missing the window triggers a lunge. You can swim clear, but a bite knocks you back, leaves a drifting cloud of blood and costs 20 health. Peaceful mode disables both bite damage and the blood effect.

For a side view, toggle **C** and drag horizontally. Press **C** again to return behind the swimmer.

From the starting heading, hold **W** and **Shift** through the sand channel for about 22 seconds. As the reef falls away, drag down to see the wall, release **W** to coast, then turn around to see the cliff face. Hammerheads and blacktip reef sharks investigate swimmers along the channel. Dolphins can swim alongside you or circle when you stop. The humpback can turn toward you for a pass near the wall. Watch the open water beyond the reef for a rare, non-aggressive whale shark. Timing and visibility affect encounters.

## Dive rules

- **Freediving** starts with 90 seconds of breath at rest. There is no 40 m cap. Swimming drains breath faster. The view darkens progressively with less than 45% breath left. Hold **Space** or **Rise** to surface and stay there for up to six seconds to recover.
- **Scuba** gives you a 200 bar tank with 12 minutes of base air. Depth and exertion increase consumption. The game limits scuba depth to 40 m. The dive computer shows pressure, current and maximum depth, elapsed time, vertical speed and the safety stop. Surfacing alone does not refill the tank.
- **Safety stop** activates when a scuba dive reaches 12 m. Hold **Space** or **Rise** on ascent and the game levels you at 5 m for a 15-second countdown. Keep holding to surface once it finishes. The timer runs between 4 and 6 m, pauses below the band and resets if you reach 12 m again.
- **Running out of breath** ends a freedive on a black death screen. Press **Enter** or click **Return to boat** to choose another dive. An empty scuba tank triggers an automatic rescue to the boat. Peaceful mode keeps the air limits.

These are fictional game rules with compressed timings. Do not use the shark interactions or dive computer for real-world diving.

## Keyboard and mouse controls

| Control | Action |
| --- | --- |
| W / ↑ | Swim in the current direction |
| A and D / ← and → | Steer |
| S / ↓ | Brake |
| Mouse or trackpad drag | Look and steer, including up and down |
| Space | Ascend |
| Q or Ctrl | Descend. Q avoids system shortcuts on a Mac |
| Shift | Stronger kicks while moving |
| E | Tap when the teal prompt appears to redirect |
| B | Board near the boat at the surface |
| 1 / 2 | Select freediving / scuba on deck |
| Enter | Enter the water with the selected gear |
| Wheel or two-finger scroll | Change camera distance |
| C | Toggle independent look. Keep swimming on your previous heading |
| H | Hide or restore all HUD elements |
| Esc | Pause, adjust settings or resume |

Settings include graphics quality, render scale, camera distance, field of view, sensitivity, volume, visibility, peaceful mode, curiosity and fullscreen where supported. Changes last for the current page session. The resolution percentage is relative to the browser viewport in CSS pixels. Try Balanced or Low and 80% resolution on slower machines. Low disables dynamic shadows.

Health recovers after ten seconds without damage once clear of an encounter. At zero health you respawn in the water beside the boat. Set curiosity to zero to turn off investigations.

## How it works

- `src/main.ts` coordinates the scene, simulation, and animation loop. The game uses Three.js, WebGL 2 and GLSL throughout.
- `src/ocean.ts`, `atlas.ts` and the GLSL files implement surface waves, Fresnel reflection, refraction, depth and distance absorption, sampled light shafts, projected caustics, and ACES tone mapping.
- `src/swim.ts` and `diver.ts` drive a jointed, procedurally modeled diver with animated fin collision samples, gliding, drag, buoyancy and camera clearance checks.
- `src/terrain.ts`, `reef.ts` and `branches.ts` build the seabed, boat, rock arches and coral. Terrain and collisions share a height function. The playable region spans about 480 m with an inward current at the edges.
- `src/models.ts`, `wildlife.ts` and `shoals.ts` animate the animals. The large population includes three tiger sharks, two hammerheads, three reef sharks, four dolphins, two turtles, one humpback and an occasional whale shark. Schools use local flocking and avoidance.
- `src/challenge.ts` tracks redirect timing. `src/dive.ts` manages reserves, boarding and ascent limits. `src/instruments.ts` updates the boat bearing, breath meter and dive computer.
- `src/bubbles.ts` shares a breathing cycle with the regulator sound. `src/audio.ts` generates the soundscape with the Web Audio API. `src/interface.ts` manages the HUD and settings. `src/input.ts` tracks keyboard and simultaneous pointer input, and `src/touch.css` adapts the interface for touchscreens.

See [asset credits and licenses](ATTRIBUTIONS.md) and [gameplay captures](screenshots/).

## Verification

With the dev server on port 5173, run `npm run qa` from another terminal. This uses installed Chrome via Playwright. For WebKit, run `npx playwright install webkit` once and then `WEBKIT=1 npm run qa` on macOS. The development-only `?inspect` mode advances a fixed simulation clock. Checks cover movement, camera orbit, the warning, single-press redirect and hand contact on three shark species, HUD, pause, damage, healing, peaceful mode, respawn, swimming to the drop-off, low breath, blackout, rescue, boarding, gear selection, surface recovery, stop timing, depth limits, fin clearance, animal encounters, arch crossings and distant turtle motion. Some scene checks position the player or animals directly and shorten encounter cooldowns to reproduce specific scenarios.

Run `npm run qa:mobile` against the same dev server for phone-sized layouts, rotation, gear changes, shark redirects, pause and recovery. Chrome also tests simultaneous touch contacts, cancellation and pinch zoom. `WEBKIT=1 npm run qa:mobile` uses WebKit taps and mouse drags for sustained pointer input. These are desktop browser simulations. Physical iPhone performance and Safari gestures still need device testing.

With the built preview on port 4173, run `npm run qa:production` to test real-time input, damage from ignoring the opening shark, local asset responses and 1080p frame timing. `RECORD=1 npm run qa:production` also captures a silent canvas video and playback frames. Test output goes to the ignored `qa-output/` directory.

## Limits

This is a real-time approximation. The source animals are static meshes with procedural deformation. Close views can reveal mesh or joint seams. Collision volumes approximate fins, coral and animal bodies, so occasional overlap and tight camera angles are possible. The reef uses repeated, varied assets and distant detail changes can be visible. The surface uses screen-space refraction and an analytic sky. The audio is synthesized. The deck is a gear selection scene without walking controls. The game does not model dive physiology or decompression.

### Local results

Production build and browser checks passed on an Apple M1 Pro. The latest headless Chrome run with Metal measured a blank-page animation frame rate of 60.0 FPS. At 1920 × 1080 the game measured 60.0 FPS in the shallows, 60.0 while swimming on High and 59.9 on Low. Each gameplay sample covered 3.6 seconds of animation frames. Sustained performance will vary. Vite reports a large bundle warning for the Three.js build. The same gameplay scenarios passed in Playwright WebKit. The Safari application itself and audio playback through speakers were not verified.

| Capture | What to look for |
| --- | --- |
| [Shallows](screenshots/shallows.jpg) · [Boat](screenshots/boat.jpg) · [Waterline](screenshots/surface.jpg) | Rippled sand, anchor line and refraction |
| [Timing](screenshots/timing.jpg) · [Bite](screenshots/bite.jpg) | Tap window and a missed redirect |
| [Low breath](screenshots/lowBreath.jpg) · [Blackout](screenshots/blackout.jpg) · [On deck](screenshots/deck.jpg) | Breath warnings, blackout and choosing a kit |
| [Scuba](screenshots/rig.jpg) · [Descent](screenshots/descent.jpg) · [40 m limit](screenshots/limit.jpg) · [Stop](screenshots/stop.jpg) | Tank and harness, dive computer and safety stop |
| [Warning](screenshots/approach.jpg) · [Contact](screenshots/redirect.jpg) · [Push](screenshots/push.jpg) · [Watch the pass](screenshots/redirect.webm) | The opening pass and redirect, silent WebM |
| [Side view](screenshots/side.jpg) · [HUD off](screenshots/hidden.jpg) | The shark turns away |
| [Coral](screenshots/coral.jpg) · [Channel](screenshots/channel.jpg) · [Looking up](screenshots/window.jpg) | Reef geometry, fin stroke and surface light |
| [Hammerhead approach](screenshots/hammerhead-shark.jpg) · [Blacktip approach](screenshots/blacktip-reef-shark.jpg) | Redirecting a [hammerhead](screenshots/touch-hammerhead-shark.jpg) and a [blacktip](screenshots/touch-blacktip-reef-shark.jpg) |
| [Dolphin](screenshots/pod.jpg) · [Whale shark](screenshots/visitor.jpg) | Friendly encounters in open water |
| [Hammerhead](screenshots/hammerhead.jpg) · [Humpback](screenshots/whale.jpg) | Relative scale of the diver and larger animals |
| [Edge](screenshots/edge.jpg) · [Cliff](screenshots/wall.jpg) · [Deep water](screenshots/deep.jpg) | The shelf breaking away and the loss of light at depth |
| [Short recording](screenshots/swim.webm) | Production build swimming and free look, silent WebM |
