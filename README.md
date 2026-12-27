# Christmas at Nest

![Christmas at Nest. Select Map in the game to explore all 11 destinations.](docs/Nest-Valley-Map.png)

[Watch the earlier Friends capture](Christmas%20at%20Nest%20-%20Friends.mp4) · [Static site ZIP](Christmas%20at%20Nest%20-%20Valley%20UI.zip) · [Earlier verification](.stageblock/friends/report.md)

[Desktop view](docs/Village-UI.jpg) · [Phone view](docs/Village-Mobile.jpg)

Hover over an icon for its shortcut. Open the book for **Controls and settings**. On a phone, use the stick to walk and drag the village to look around. Tap the three dots for more actions.

On your first visit, choose a nickname or select **Play as guest**. This browser remembers your choice. To change it, open **Guide** and tap the pencil under **Village guide**. Nearby players see your name above your character. Wishes stay anonymous.

Walk north into the Grand Nest Lodge. The door swings inward when you approach. The front wall opens as you cross the threshold and the roof stays in place. Visit the hearth and dining room, click the three framed photos, and climb the stairs on the right. At the top, turn left by the Christmas tree photo and cross the green runner into the workshop. Return to the right of the railing to walk back down. Outside, the watercolor greeting card is on the right of the path.

Open the map to travel to the cottages on West Lane, skate on Mirror Lake, send an anonymous wish at the Wishing Tree, sit at the bonfire, or see the whole valley from Aurora Overlook. All 11 destinations are connected on foot. Try crossing the arched bridge and ringing the bell on the ridge.

## The valley loop

[Open the marked village map](docs/Nest-Valley-Map.png). Press **Tab** or choose **Map** to travel. The walking area measures 226 by 155 metres. Follow the lanterns through the woods or take a shortcut between landmarks. On a phone the numbers match the names below the map.

Press **F** or tap the nearby prompt to play. Scores for these solo games stay in this browser. Press **Esc** or the close button to return to your walk.

- **Winter Market** sits behind the lodge. Pack as many parcels as you can in 25 seconds. Use 1, 2 and 3 or tap the matching color. Each mix-up costs two seconds.
- **Curling Rink** is east of Mirror Lake. At the launch end, aim with A/D, the arrow keys or the slider. Press F or tap Release as the pointer reaches gold. Compensate for a different curl on each of three throws. A center hit scores five points.
- **Bell Grove** is southeast of camp. Watch the bells and repeat their order with 1, 2 and 3 or the three buttons. Each of five rounds adds a ring.

## Northstar Games and homes

**Pine Meadow** is the house-building district west of West Lane. The numbered signs A1 through D6 mark 24 plots. See the [street view](docs/Pine-Meadow.jpg) and [west gate](docs/Pine-Meadow-Lanes.jpg) with 24 test homes. Walk through the timber arch or travel by map. Each house snaps to the center of a plot so the lanes stay open. Homes saved before this expansion can be renovated in place. All moves and new homes use the meadow.

From the village, open the map and select **Northstar trail**. Walk along the lanterns to the wooden arch and three summit lodges. Walk up to a door to play. When you leave, you return to the same porch. The original West Lane entrances also work.

- Press **B** or tap the house icon to open Build. Choose **Find fir** or open **Village guide** and select **Find timber** to follow gold tracks to a red-banded tree. Walk close, then tap the trunk or press **F**. Moving interrupts the chop. Each fir yields four timber and grows back after 110 seconds.
- For your first home, follow the tracks to Pine Meadow and press **F** or tap **Draw your home**. One fir covers a 3 × 3 cabin with outer walls, a door, windows and a roof. The gold highlights are optional. Tap **×** on the route to explore on your own.
- Under **Houses**, choose **Draw layout**. Paint a connected footprint on the 5 × 5 grid. Tap floor edges with the wall, door and window tools. Interior and exterior walls share the same controls. **Outer walls** fills empty edges around the outside.
- Add a roof over individual squares or use **Roof all**. Switch **Ridge** to change the direction of the next section. Drag the model to turn it and use **Lift roof** to see inside. Erase a roof first to reach the floor below it. Undo reverses one stroke.
- You can start with an open deck and finish later. The cost updates as you draw. **Use layout** keeps a draft in this browser. **Find plot** takes you to an available plot. Choose **Next plot** to tour the neighborhood or tap another nearby plot and rotate with **Q**, **E** or the rotate button. Choose **Build**, name the house and pick a color.
- Walk inside and open Build again. Select an item, tap the floor and choose **Craft**. A house holds up to 12 items. Use **F** by a seat to sit down.
- In **My home**, choose **Layout** to remodel. Green dots mark furniture. Adjust the walls or move an item before removing its floor. You pay or recover the difference in timber. Older cottages keep their original architecture until you save a replacement layout.
- The same menu lets you rename, repaint, move or recycle your home. **Edit** selects a placed decoration. **Recycle** asks for confirmation and returns the timber, including the contents of a recycled house.
- Each visitor identity can create one home. Offline homes stay in this browser. Shared homes use the village server and its existing visitor claims. Inventory and fir regrowth stay local. Existing saved timber carries over.

Run `node --test tools/*.test.mjs` for the shared rules and `node tools/valley-server.mjs` to fill the district in an isolated local database. With Vite on port 5181, run `node tools/valley.cjs` and `node tools/valley.cjs mobile` for the three new games. Run `node tools/homesteads.cjs plots` for the walk from the lodge and the 24 plot previews. Run `node tools/multiplayer.cjs --valley` for a two-player trip through the new destinations.

For browser checks, run the development server on port 5181 and use Chrome. Run `node tools/homesteads.cjs` for the full home lifecycle. Append `trail` or `mobile` for the summit walk or touch controls. Use `first` or `first mobile` to check the guided build from zero timber through reload. Use `sight` to check tree visibility while approaching a fir. Use `winter` or `winter mobile` for the robin, cocoa and snowball challenge. Run `node tools/homesteads.cjs outings` for autonomous breaks, append `mobile` or `long` for a phone viewport or a second round, and use `node tools/homesteads.cjs greet` to check quest credit and taking over the feeder. Use `challenge` for starting a snowball exchange and `volley` or `volley mobile` for joining one and dodging. Set `NEST_TEST_URL` to use another local development URL. Each check uses a fresh browser context with the village sign-in request stubbed for offline play.

## Northstar multiplayer

Enter the same venue with friends using separate devices or browser profiles connected to the same game server. Choose **Play together** (`P`) to open a table. Other players choose **Join match** there. The host can start with two to four players. A countdown gives everyone time to get ready. Choose **Leave** or press `Esc` to step away.

- **Bowling** rotates after each frame. Watch the active bowler, ball and pins on the same lane. Strikes and spares count when their bonus rolls resolve.
- **Archery** gives everyone nine arrows, the same crosswinds and a shared pendulum clock. Rival arrows show the colors from the live standings.
- **Skiing** starts everyone together for a 450 m race. After a fall, get up and keep racing. The server records finish times.

A match lasts for one session. Scores stay on the results screen, separate from solo personal bests. Choose **Play together again** to join a new table. Walk to a station as usual to play solo, including offline.

Run `node --test tools/matches.test.mjs` for the match rules. With Vite on port 5181, run `node tools/northstar.cjs Bowling`, `node tools/northstar.cjs Archery` or `node tools/northstar.cjs Skiing`. Each check launches two Chrome profiles with an isolated test database. Use `NEST_TEST_URL=http://127.0.0.1:4196/ node tools/northstar.cjs Bowling --preview` for a smoke test of a built preview.

## Solo activities on West Lane

The three cottages on West Lane serve as real entrance doors into three competitive village activities, each with a physical exit door that leads straight back out to the snowy lane:

- **Bowling Parlor** (first cottage): Step inside the candlelit timber bowling hall for **5 rounds** with authentic ten-pin Strike (`X`), Spare (`/`), and Round 5 bonus-roll scoring on a live chalkboard. Aim with the mouse or `A`/`D`, hold Click or `Space` to swing, and release to bowl.
- **Pinewood Archery** (middle cottage): Step through the cabin into a snow-roofed shooting pavilion looking out over the moonlit pine clearing for **3 escalating rounds** (3 arrows each, 90 pts max) from 16m calm air to 23m alpine crosswind (visible on the cloth pennant) to a 29m wind-swayed hanging target.
- **Endless Alpine Ski Run** (third cottage): Step out onto the summit trailhead terrace and pass through the launch gate onto an infinite, progressively harder mountain descent. Carve with `A`/`D` or `←`/`→`, tuck with `W`/`↑`, brake with `S`/`↓`, and jump fallen logs with `Space`. Furthest distance in meters wins.

All three activities sync personal bests to the shared village leaderboards (with offline local fallback) so friends can compete.

## Things to try

- Facing the lodge, look left for the red bird feeder and right for the striped cocoa stand. Press **F** or tap the prompt to feed the robin or sip cocoa.
- Walk away from the lodge toward the basket of snowballs. Stand in the gold ring and throw when the moving target lines up with the gold pointer. Light three lamps in as few throws as possible. Your best round stays in this browser.
- Find Dori on the cedar swing between the lodge and lake. Press H to walk behind her and push. Tap H again to queue the next push. Each timed push adds height up to about 32 degrees.
- Wind the tabletop train upstairs. At the other desk, wrap three parcels and send them to Santa.
- Fish by the red flag on Mirror Lake. Press F to cast, wait for the float to dip, then press F again to reel in a golden sunfish and release it. Moving away cancels the cast.
- The lake now covers 15 times its former area, with three times the width and five times the depth on the map. The wooden pier still meets the western bank.
- Look for Santa and three reindeer silhouetted above the chimneys. Each crossing lasts 4.1 seconds. The flight starts a few seconds after the village loads and repeats about every 55 seconds of outdoor play. Ring the bell at Aurora Overlook to call the sleigh between passes.
- Take the star-marked gifts to the left of the lodge. Visit the three glowing door markers on West Lane in any order, pressing F at each doorstep.
- Find the mound next to the snowman and press F to shape a snowball, add a face and scarf, and top it with a hat. Press F again to change its color.
- Start the skating trail at the wooden pier. The first gold star starts the clock. Skate through all six in order. The best time is saved in this browser.

## Meet the villagers

A green dot by a name marks a nearby player. Use the double arrow to switch between people or a nearby activity. Wave with **F** or invite them to hug (**G**), high five (**H**), dance (**J**) or twirl (**K**). Tap the checkmark or press **F** to accept. Tap the cross or press **Esc** to decline. Either player can move to end a shared action. Throw a snowball with **T** outdoors. Other players choose when to throw back.

Walk up to a friend and use the hand (F), hug (G), or special action (H) icon. Try petting Debs, high-fiving Scar, dancing with Cookie, or twirling with Red. Move or jump to break away. Drag the view to take control of the camera.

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

Scar, Invuu, Ananya, Cookie and Piyush take turns visiting the cocoa stall and robin feeder. Pairs also meet at the lodge steps for snowball fights. They give you room at the stations and stop to respond to greetings. Their throws leave your best score alone.

Tap a nearby villager outdoors to start a snowball fight or join one at the lodge. The snowball button shows who you will aim at with **T**. They scoop up snow and throw back. Wait until the snowball leaves their hand, then move aside to dodge. Throw again to keep playing.

Use separate browser profiles or devices to play together. Two tabs sharing one visitor profile hand off the same session. With Vite running on port 5181, run `node tools/multiplayer.cjs` for a two-player Chrome check with an isolated server on port 3047. Run `node --test tools/social.test.mjs` for server rules.

Each player runs their own village routes and activities. The server shares player movement and poses, Dori’s pushes, wishes and other multiplayer events. Use the small close button on an active task to stop the route.

## Play

Use a WebGL 2 browser. For a fresh checkout, install dependencies with `npm ci` and `npm ci --prefix server`. Start the local multiplayer service with `NEST_BIND=127.0.0.1 npm run server`. In another terminal, run `npm run dev -- --host 127.0.0.1 --port 5180` and open [the village](http://127.0.0.1:5180/).

| Action | Keyboard and mouse | Standard gamepad |
|---|---|---|
| Walk or skate | WASD or arrows | Left stick |
| Run | Move for two seconds or hold Shift | Move for two seconds |
| Interact or sit | F or click the prompt | B |
| Wave to a nearby friend | F | B |
| Hug | G | Left trigger |
| Friend’s special action | H | Right trigger |
| Throw a snowball | T or click a nearby villager | D-pad up |
| Jump or stand | Space | A |
| Wave | E | X |
| Warm hands or cheer | R | Left bumper |
| Release a lantern | L | Right bumper |
| Look around | Drag to orbit, scroll to zoom | Right stick |
| Visit or leave the lodge | I | Y |
| Open village map | Tab | |
| Sound | M | |
| Controls | Escape | Start |

On a touchscreen, use the joystick and action buttons. Tap a map pin to travel. Open Guide and choose Wishing Tree. Pick a Nest friend, enter another name, or choose Myself. Self-wishes bend the rules but still work. Visitors get one anonymous wish per profile. Everyone in the village can read online wishes. Offline wishes stay on the device. Use the controls menu to reset the camera. Append `?hud=0` to the page URL for a clean recording.

## Web build

Run `npm run build` and serve the files from `dist/` over HTTP. To preview locally, run `python3 -m http.server 4189 --bind 127.0.0.1 --directory dist` and open [the production preview](http://127.0.0.1:4189/?v=friends).

The web ZIP contains just the static site. The local app connects to port 3001. For a public multiplayer build, use the HTTPS address of the service configured by [render.yaml](render.yaml) as `VITE_SERVER_URL` when running the build. A page URL with `?server=https://your-service.example` overrides it. Without a configured server, a non-local host uses the single-player fallback. Keep server data and environment secrets outside the static site.

## Verification

The playable build uses [shared landmark positions](src/game/layout.ts). The [Playwright walkthrough](tools/village.cjs) checks the HUD, the six original map destinations, ceremony, walk and run, entry on foot, photos, both floors, wrapping, the train, swing, fishing, the far side of the lake, card, camp, ice, bridge, overlook, snowman, deliveries and timed star trail. It uses local Chrome and an isolated set of test visitors. Start Vite on 5180, then run the following in separate terminals from the project root.

```sh
NEST_BIND=127.0.0.1 PORT=3016 DATA_DIR=.stageblock/astra/test-store npm run server
npm run test:play
node tools/village.cjs contacts http://127.0.0.1:5180/ --contacts
```

The contact checks sample both playable rigs at 20 and 60 frames per second. They measure hand placement for petting, high fives, hugs and each swing push. The walkthrough writes screenshots and movement samples to `.stageblock/astra/friends-tour/`. For a phone layout check, run `node tools/village.cjs touch http://127.0.0.1:5180/ --phone`. Run `stageblock doctor --dir . --json` to check the Stageblock setup.

## Character assets

Dori uses the supplied seated `model-v1.glb`. Run `node tools/prepare-dori.mjs /path/to/model-v1.glb` to regenerate `public/cast/dori.glb`. The preparation script builds a 16-joint skin with independent arms, legs, neck and hair. The ropes, seat and rider share a pivot. The swing motion and damped push are in [swing.ts](src/game/swing.ts).

The game applies [joint poses](src/game/pose.ts) after sampling the character clips. [Encounters](src/game/encounter.ts) coordinate a pair of characters. [Handwork](src/game/handwork.ts) times changes in the world to the hand motion. These layers and Dori’s rig are part of the web build.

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
- The interactive map combines the [generated painting](public/assets/nest-valley.webp) with [travel markers](src/game/atlas.ts). The [image prompt](docs/map-prompt.txt) records the art direction for the built-in image generator.
- The original village map, three framed pictures and watercolor card art are in `public/assets/`.
