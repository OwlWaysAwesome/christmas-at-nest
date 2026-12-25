# Christmas at Nest

![Christmas at Nest, with Dori, Santa, the upstairs workshop and Mirror Lake](.stageblock/friends/tour.jpg)

[Watch the current game capture](Christmas%20at%20Nest%20-%20Friends.mp4) · [Static site ZIP](Christmas%20at%20Nest%20-%20Friends.zip) · [Verification](.stageblock/friends/report.md)

Walk north into the Grand Nest Lodge. The door swings inward when you approach. The front wall opens as you cross the threshold and the roof stays in place. Visit the hearth and dining room, click the three framed photos, and climb the stairs on the right. At the top, turn left by the Christmas tree photo and cross the green runner into the workshop. Return to the right of the railing to walk back down. Outside, the watercolor greeting card is on the right of the path.

Open the map to travel to the cottages on West Lane, skate on Mirror Lake, send an anonymous wish at the Wishing Tree, sit at the bonfire, or see the whole valley from Aurora Overlook. You can also walk between all six places. Try crossing the arched bridge and ringing the bell on the ridge.

## Things to try

- Find Dori on the cedar swing between the lodge and lake. Press F nearby to give her a gentle push.
- Wind the tabletop train upstairs. At the other desk, wrap three parcels and send them to Santa.
- Fish by the red flag on Mirror Lake. Press F to cast, wait for the float to dip, then press F again to reel in a golden sunfish and release it. Moving away cancels the cast.
- The lake now covers 15 times its former area, with three times the width and five times the depth on the map. The wooden pier still meets the western bank.
- Look for Santa and three reindeer silhouetted above the chimneys. Each crossing lasts 8.2 seconds. The flight starts a few seconds after the village loads and repeats about every 55 seconds of outdoor play. Ring the bell at Aurora Overlook to call the sleigh between passes. Reduced motion keeps automatic flights off.
- Take the star-marked gifts to the left of the lodge. Visit the three glowing door markers on West Lane in any order, pressing F at each doorstep.
- Find the mound next to the snowman and press F to shape a snowball, add a face and scarf, and top it with a hat. Press F again to change its color.
- Start the skating trail at the wooden pier. The first gold star starts the clock. Skate through all six in order. The best time is saved in this browser.

## Meet the villagers

Approach a neighbor to see a name. Step back and it fades away. Owl watches over the Wishing Tree with Lemon. Maples tends lanterns, Red flies between the posts, Debs explores the village, and Barry looks after the campfire. Dori is on the swing east of the entrance.

| Job | Villagers |
|---|---|
| Parcels and snowman | Billu |
| Bakery rounds | Scar, Cookie |
| Lantern rounds | Piyush, Ananya, Yukii, Meet |
| Mail | Invuu, Ghostie |
| Storybooks | Billoti |
| Cocoa | Chai, Machi |
| Firewood | Ofey, Kai |
| Upstairs toy workshop | Baby Bond |
| Ice patrol | Luca, Luna, Chiggy |

The sleigh and activities run locally for each player. Presence, movement, wishes and existing multiplayer events continue to use the server. Use the small close button on an active task to stop the route.

## Play

Use a WebGL 2 browser. For a fresh checkout, install dependencies with `npm ci` and `npm ci --prefix server`. Start the local multiplayer service with `NEST_BIND=127.0.0.1 npm run server`. In another terminal, run `npm run dev -- --host 127.0.0.1 --port 5180` and open [the village](http://127.0.0.1:5180/).

| Action | Keyboard and mouse | Standard gamepad |
|---|---|---|
| Walk or skate | WASD or arrows | Left stick |
| Run | Move for two seconds or hold Shift | Move for two seconds |
| Interact or sit | F or click the prompt | B |
| Jump or stand | Space | A |
| Wave | E | X |
| Warm hands or cheer | R | Left bumper |
| Release a lantern | L | Right bumper |
| Look around | Drag to orbit, scroll to zoom | Right stick |
| Visit or leave the lodge | I | Y |
| Open village map | Tab | |
| Sound | M | |
| Controls | Escape | Start |

On a touchscreen, use the joystick and action buttons. Tap a map pin to travel. The top left pill opens the wishes. Each visitor gets one anonymous wish, linked to their saved browser profile. Use the controls menu to reset the camera or enable reduced motion. Append `?hud=0` to the page URL for a clean recording.

## Web build

Run `npm run build` and serve the files from `dist/` over HTTP. To preview locally, run `python3 -m http.server 4189 --bind 127.0.0.1 --directory dist` and open [the production preview](http://127.0.0.1:4189/?v=friends).

The web ZIP contains just the static site. The local app connects to port 3001. For a public multiplayer build, use the HTTPS address of the service configured by [render.yaml](render.yaml) as `VITE_SERVER_URL` when running the build. A page URL with `?server=https://your-service.example` overrides it. Without a configured server, a non-local host uses the single-player fallback. Keep server data and environment secrets outside the static site.

## Verification

The playable build uses [shared landmark positions](src/game/layout.ts). The [Playwright walkthrough](tools/village.cjs) checks the HUD, all six map destinations, ceremony, walk and run, entry on foot, photos, both floors, wrapping, the train, swing, fishing, the far side of the lake, card, camp, ice, bridge, overlook, snowman, deliveries and timed star trail. It uses local Chrome and an isolated set of test visitors. Start Vite on 5180, then run the following in separate terminals from the project root.

```sh
NEST_BIND=127.0.0.1 PORT=3016 DATA_DIR=.stageblock/astra/test-store npm run server
npm run test:play
```

The walkthrough writes screenshots and movement samples to `.stageblock/astra/friends-tour/`. For a phone layout check, run `node tools/village.cjs touch http://127.0.0.1:5180/ --phone`. Run `stageblock doctor --dir . --json` to check the Stageblock setup.

## Character assets

Dori uses the supplied seated `model-v1.glb`. Run `node tools/prepare-dori.mjs /path/to/model-v1.glb` to regenerate `public/cast/dori.glb`. The ropes, seat and rider share a pivot. The swing motion and damped push are in [swing.ts](src/game/swing.ts).

The sleigh uses the supplied pack’s Santa and wave clip. Run `node tools/prepare-santa.mjs` to regenerate the smaller web asset from the original `Santa.glb`. The reindeer and carriage are built in `src/game/sleigh.ts`.

The seven original Blender rigs use 109 joints and 24 clips total. They use vertex skinning, measured joint locations and sampled animation curves. Motion speed follows distance traveled. The web layer adds the children's hats and scarves, hops, sparkles, footsteps, character paths and camera motion.

| Model | Joints | Clips |
|---|---:|---|
| Girl | 17 | Idle, Walk, Run, Wave, Jump |
| Boy | 15 | Idle, Walk, Run, Wave, Jump |
| Grandpa | 15 | Idle, Walk, Run, Wave, Jump |
| Kitten | 19 | Idle, Walk, Pounce |
| Spring fairy | 17 | Hover, Fly |
| Autumn fairy | 17 | Hover, Fly |
| Phoenix chick | 9 | Hover, Fly |

Each armature in **Christmas Cast.blend** has one looping animation enabled. Use Blender's Nonlinear Animation editor to mute that track and enable another. Overlays are off for the initial camera view. Press Shift Alt Z to toggle overlays. The library contains the characters, their packed textures, clips and studio lighting. The game assembles the valley and lodge in Three.js.

`npm run rig` regenerates the Meshopt and WebP assets in `public/cast/` from `trellis2_models/*_trellis2.glb`. To also generate conventional GLBs for Blender, run `npm run rig -- --editable`. The intermediate files go to `.world-check/rig-source/`. Running Blender with `-b --factory-startup -P tools/cast.py` rebuilds the character library and replaces the current Blender file. Save any manual edits separately first.

## Sources

- Christmas cottage, trees, snowman, furnishings, candy and presents from the supplied Christmas Pack Free GLB files, via the project's optimized `public/assets/christmas_cottage.glb`. All 104 files from the supplied archive match the extracted folder. The project marks the pack license as custom.
- Seven supplied TRELLIS.2 meshes and textures from `trellis2_models/`. The original meshes and turnarounds remain intact. The existing owl, upstairs fairy and their textures come from the local project. Check the original asset terms before public distribution.
- Poly Haven's Snow 02 and Wooden Planks textures from the project, CC0. [Reference credits](refs/CREDITS.md) cover the supplied video and photographic studies used during design.
- Three.js with the existing Stageblock renderer. Mesh processing uses glTF Transform, meshoptimizer and Sharp. Local Fredoka and Nunito fonts are SIL OFL. Runtime notices are in `public/licenses/`.
- The game synthesizes wind, fire, footsteps and interaction sounds using Web Audio. The existing spatial sound and winter lullaby are in `src/world/audio.ts`.
- The original village map, three framed pictures and watercolor card art are in `public/assets/`.
