# Christmas at Nest

A miniature Christmas for people who want to wander, meet a kitten and find five ribboned gifts. Walk into the yard straight away. The final gift brings the lights and stars to life. Keep the floor and loft cutaways as visits.

The existing cottage studies in refs/observations.md and the opening 15 seconds of rough reference video.mp4 set the direction. In the first cottage close-up, soft gold points hang under heavy snowy eaves. In the tree shot the light wraps around the branches with small bright cores and much wider faint halos. Use ice, layered conifers and low drifting flakes for depth. Compare the supplied character turnarounds to orthographic rest poses before skinning.

A distant globe silhouette would hide the faces. An eye-level chase view would obscure the path. Use the middle distance of a tabletop game with a low tilted camera, closer tracking on movement and zoom for faces. Place the gift counter at the upper left and sound and play controls opposite it. Keep the center free for the cast. Touch controls sit at the thumbs. Use a compact keyboard legend on desktop.

    gifts                            sound  pause
           lit fir    cottage    friends
                      player
     stick         actions                jump

Use deep spruce #143d38, candlelight #ffcc65, berry #b62e3e, biscuit #fff4d9, twilight #243b64. Rounded heavy lettering, 15px play text, 22px counter and 32px menus. 24px outer margin, 14px on phones, 8px spacing rhythm. 160ms button motion and a damped follow camera.

Keep Vite, TypeScript, Three.js, Stageblock's single game clock and the existing sound graph. Preload the skinned assets, share prop textures, instance scenery, cap pixel density and lighten samples on phones. Target 60 fps desktop, measure browser frames and check the same actions and camera at phone width. Preserve HUD-free capture.

## Astra village revision

The watercolor map is the layout reference. Use its central peaked lodge, twin dormers, sparse path lights and open meadows. Preserve the blue hour snow and candlelight from refs/hero and the hearth, tree and soft seating from refs/interior. Make the roof reveal the signature moment. A continuous walk leads from the village lane to the fire and up to the photo gallery.

    [presence · wishes]                            [map] [sound] [controls]
                          playable scene
                       [F action, when near]

Twilight glass #142941, powder #e1efff, spruce #23544c, candle #ffd387, parchment #fff2ce. Use Nunito for controls, Fredoka for titles and the original painted lettering on the map. Keep the six destination names on the illustration. Use six small brass-edged pins, with a narrow-screen legend for touch. Preserve native dialogs. Use the existing Three.js stage loop, shared materials, baked static batches and density caps for touch. Test with real browser inputs and the local Nest server.

## Character encounters

Keep the village visible while a friend turns, steps in and returns a gesture. Use the existing twilight glass, parchment icons, gold highlights and Nunito key hints. Place the friend's name beside three thumb-sized pictograms. In the wishing dialog put the recipient and a short note first, with the public gallery folded away until requested.

Use the existing Three.js clock for approach, contact, reaction and release. A hand meets a measured point on the other rig before a heart or glint appears. Hold the contact long enough to read from the play camera. Movement cancels. Keep the swing pivot fixed and add energy on the return stroke. One small shader batch serves the closest interaction. Check both children, a tall friend, pets, flight and the seated rider from the side as well as the play camera.

## Northstar Games
Continue the timber silhouettes, soft contact shadows, warm bulbs and blue snow of the Nest lodge (see the village opening shot). The new destination is an alpine fairground. Frame the lodge between two lower sport halls, with a moving chairlift above the roofline. Follow pools of lantern light on foot or use the three event shortcuts. Keep the skyline open in place of an event selection screen.

Use ink blue, spruce, cranberry, cream and brass. Retain Fredoka, Nunito, 42px controls and frosted HUD surfaces. Use hand-painted style venue signs, striped pennants and concentric target colours to distinguish events. Keep coaching to a single contextual line. Drag to look, aim or carve, with keys and touch equivalents. Let the ball and arrow lead the camera and remember medals locally. Verify each round, replay, exit, narrow screens and village return in browser.

## The Northstar trail and homesteads
Continue the village's snowy timber architecture and warm portrait lighting. A winding path behind West Lane connects the lodge to a high clearing. Lanterns, painted boards and a star arch guide the walk. Preserve all three existing quest doors. Give homes a working threshold, a furnished cutaway and a name on the building. Gather wood with a three-stroke axe animation, an audible impact, chips and gradual regrowth. No loose supply tokens.

Keep the editor compact in ink blue, cream and honey gold. Preview placement before committing, show the actual cost and make existing creations editable without destroying them first. Check touch, reload, ownership, walking in both directions and returning from a match.

## Drawing a home
Let visitors sketch directly on a 7 by 7 carpenter's plan, then inspect the same model on a snowy turntable. Reuse the village's Fredoka headings, Nunito controls, midnight blue #12283d, spruce #24685c, cream #fff4dd, cedar #dc9e61 and honey #ffd27b. Put six illustrated tools above the drawing, the scale model alongside and the live timber balance next to the commit action. Stack the model and plan on phones. Use native dialog focus, taps as well as strokes, undo and a reversible preview. Keep the village render loop and render the preview on changes only. Batch timber details by material, cap preview density and dispose replaced models. Verify asymmetric rooms, passages, windows, partial roofs, renovation, cost, ownership, reload and touch input.

## A first home in the snow
Use a painted axe pin to invite a first chop and a matching cabin pin to mark the next clearing. Gold tracks lead to red survey pegs. Carry the same gold into one optional suggestion at a time on the plan. The existing village loop drives the pins and tracks. A sprite and two instanced meshes keep the addition to at most three draw calls, shared on phones and desktop. Release camera framing on a manual drag and clear the hints during actions and menus. Check one fir through to a 3 × 3 cabin on a fresh save, with the preview on the exact plot the player visited.

## Winter pastimes

Let players discover the feeder, striped cocoa stall and snowball basket on foot. Use the existing nearby prompt. The robin lands on the animated palm, the mug moves from the counter to the lips and the snowball leaves the hand on release. Use the gold pointer and three lamps to show timing and progress. Walking away releases the pose. Check both touch and keyboard play, a missed throw, a full round and reload.

## A break from deliveries

Frame snowball volleys against the red lodge doors, above the nearby action buttons. Use the existing game clock and a separate ball with one instanced spray of snow. Let each villager leave their route, put away their work item and come back on foot. The same hand poses, mug and robin serve the player and villagers. Keep the camera under player control. Check a full round, a duck, a hit, a wave during play, and taking a turn at the feeder.

## Northstar matches

Keep the shooting lane and slope visible. Use the bowling hall’s chalkboard, brass rim and warm lettering for the lobby and result. During play, shrink the board into the upper left and reserve the center for aim. Match the colored fletchings to the score rows. On a phone, widen the ski camera at the start to show the other riders.

Use the existing Three.js game loop and village socket. The server owns lobby seats, the starting clock, turn order and standings. The current bowler sends pin transforms so the other devices can watch without running independent pin simulations. Each ski camera draws the other racers relative to its own moving terrain. Reuse the cast and ski models, limit the field to four, and send movement samples at up to 18 per second. Keep the solo course and local score flow available offline.

## The valley loop

For a first-time builder, make the painted village a working guide. Keep the warm lodge as the point of arrival. Take the chalet lights and snow silhouettes from the existing lodge study, the survey pegs from the first home trail and the path hierarchy from a ski resort map. Connect the old village and the outer clearings by paths and map shortcuts. Mark the housing district in berry red and use matching gate lettering, street numbers and red survey caps. Preserve renovations on old saves.

    Northstar       market         curling
    Pine Meadow   lane  lodge      lake
                  tree  lookout    camp   bells

Use the existing Fredoka and Nunito, spruce #123d40, ink #142941, parchment #fff4d9, berry #a82f40, brass #ffd281 and ice #bce6ff. Fit the 3:2 map to the viewport. Use labeled pins on desktop, an indexed key and large targets on narrow screens. Keep the single Three.js stage loop, distance culling, merged static details and instanced forest. The rink, parcel stalls and bell arch stay visible during play. Use individual short feedback cues, offer replay and let Esc return to walking. Check keyboard and touch, a first house through reload, the walking route, failed placements and a complete round at each stop. Compare the same opening shot with the previous 906 calls and 2.84 million triangles at 1280 x 820.

The generated background is public/assets/nest-valley.webp (1536 x 1024). The map's buttons and destination list work independently of the artwork.

The final opening view in local Chrome used 666 draw calls and 1,492,814 triangles at 1280 × 820 with a pixel ratio of 1. The original opening view used 906 calls and 2,838,778 triangles. Frame rates vary by device and view. Distant homes use a simplified version of the owner's floor plan past 27 metres. The detail view retains furnishings, door hinges and roof cutaways. The extra forest uses spatially grouped instances and the camera checks only nearby trees.

The marked map is in docs/Nest-Valley-Map.png. The example in docs/Pine-Meadow.jpg uses an isolated save with 24 houses. A new village starts with vacant lots. Local checks covered all 11 travel stops, walking through the west gate, all 24 previews, house edits through reload, online meetings and three complete solo games on desktop and a 390 × 844 touch viewport. Touch was emulated in Chrome.

## A quieter village

The lodge, lit windows and paths should hold attention during a walk. Take the cream and gold of the wooden signs and the folded edges of the village map into the controls. Keep friends on the left and the map, home and guide on the right. Drop the surrounding panels. Use shadowed pictograms with 44 to 50 pixel hit areas, a brief first step and labels on focus. Use the existing Fredoka and Nunito, snow #fff5da, honey #ffcf6e and a twilight edge #102139. Keep one selected action in gold within each tool, plain type for the rest. On phones keep a direct thumb route and a short map key. Check the view between hints, the build drawer, journal, map and new games against the earlier desktop and touch captures.

The final walk is shown in [the desktop capture](docs/Village-UI.jpg) and [the touch capture](docs/Village-Mobile.jpg). The opening tip clears on movement or after seven seconds. The timber route starts from Build or the guide. Short map labels leave the painting visible. Hover or focus a destination to see its activity. The phone map uses a two-column list.

Chrome checks covered widths of 320, 390, 820 and 1280 pixels. On a 320 × 620 screen, the planner now fits the grid and save action in the first view. Checked a complete first build and reload on desktop and emulated touch, all 11 stops, the friend journal, all three fair games through replay, and entering and leaving each Northstar game.

## Christmas at Nest, friends and interiors

Keep the watercolor map, quiet village HUD and the existing twilight palette. The map uses the eleven painted landmarks to place live initials and a separate, keyboard-accessible friend list. Short chat lives on the characters. Actions appear at the swing, fire, cocoa stump and doorstep. A postcard hides the interface and captures the scene in a cream frame.

A seven-square plan spans 10.5 metres. Legacy plans retain their address, are padded by one tile on every side and keep furnishings on their original tiles. Furniture offsets grow with the tile pitch. The indoor camera checks the walls, ceiling, stairs and loft before drawing each frame. Build Mode is the only walking mode with a cutaway.

The three sports share replay controls and local timber rewards. Match scores and turn order stay on the village server. Bowling sends ball and pin motion to the other players. Archery uses a shared clock and wind. Ski races use the same terrain seed, a server clock and validated racer positions for snowball targeting. Solo skiing scores distance plus bonuses. Race results use finish times.
