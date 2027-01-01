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
The three West Lane cottage doors lead to one open winter sports park. A short view from above follows the gondolas to the selected station. Moving skips the approach. With reduced motion the camera starts behind the player. The star-marked promenade connects four maple lanes, an alpine launch and four archery targets. Warm lamps, tall pines, grandstands and wooden gates mark the approaches.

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

The camera frames the players together for the countdown and between shots. Fit the row of competitors to the visible width on phones. Move closer as an archer draws or a bowling ball rolls down the lane. At the ski finish, face back up the trail to see other racers approach.

The park shares the village socket, character rigs, speech bubbles and paired gestures. People can arrive from different cottages, meet on foot and see which sports have open seats. The server manages places, starting times, round conditions, scoring and results. Each bowler runs the physics for one lane and shares the ball and pin positions. Archers share their draw, arrow flight and impacts. Skiers see the other racers relative to their own moving terrain. Each match holds two to four players. Solo play and personal bests work offline.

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

## Bonfire playground

Two strings of lights join the swing frame to a snow-covered slide tower and a striped merry-go-round. The smaller toys sit low enough to see the fire from the seesaw. The [camp view](docs/Bonfire-Playground.jpg) fits the whole clearing on arrival. Walking brings the camera back to the player. During a ride the camera stays centred on the equipment. A manual camera adjustment or reduced motion keeps the player's zoom.

The playground uses the village render loop, shared timber materials and separate batches for each moving part. Both slide lanes use the same curve for the rider and the chute. The server checks seat availability and the clients animate each shared ride once per frame. The same controls work offline.

Five regulars play in the clearing. Chai and Ofey walk over from camp and return to the same point on their rounds. They share the village pathfinder, player poses and ride mechanisms. NPC turns run locally, with players taking priority on each seat. Away from the clearing, the regulars disappear and their routines pause. Reduced motion softens the swings and rocking and skips the snow bursts on landing.

## The Aurora Range

Extend the playable valley east on the same ground, under the same sky. The reference points are the lantern pools of Bell Grove, the open sightlines at Northstar and the lodge's oak and brass details. Use a station timetable and a second illustrated map sheet so a new visitor can board within one stop or travel directly. Keep the old village pins legible. Plan the view around the avatar, with short feedback above, the existing movement controls below and one nearby action. Photo mode clears the controls.

Keep Nunito for actions and Fredoka for destination boards, pine #154e47, cranberry #ae3644, brass #ffcf78, frost #d9edff and twilight #11283e. Use the existing Three.js loop for the railway, timed weather, sled physics and shared encounters. Batch static geometry by area and pool moving scenery. Use a common clock for the trains and skies. Avoid camera shake, mute ornamental motion with reduced motion, and keep touchscreen controls available beside keyboard shortcuts. Check sightlines in daylight and darkness, movement between stops, two visitors solving the cave and playing a fort round, and saving a local photo through a reload.

## Playing in the snow

Keep the three outdoor invitations together in the existing friend controls. A piggyback ride follows the carrier around the village. For wrestling and tug, frame the players from the side and match the score colors to the players’ positions on screen. The rope has colored grips, snow markers and a center ribbon. The gold timing zone stays in the same place for both games.

Use the village clock for poses, results and landing effects so spectators see the same action. Keep scoring and invitations on the server. Reduced motion softens the toss and skips the extra bobbing, wobble and powder. Keep the warning text visible so the carrier can still slow down.

## nestcafe and winter atmosphere

The striped awnings, timber siding and brass lamps mark a warm stop on the path. Keep the entrance visible from the map arrival point. Open the door and fade the shell to reveal the same floor underfoot. Let the camera follow the walk to the counter, then settle at table height so both friends fit in a portrait view. Keep the player's orbit controls available. Frame the shift from higher up so the pour, topping and handoff stay visible.

Give each visitor one order ticket and a short row of actions. Keep the house barista available when nobody is on shift. Share the queue, cups, seats, sips and service clock so visitors see the same round play out. Let people leave between steps.

Use bounded light volumes around lamps and batch the static furniture. Let the eyes lead a short head turn, then release the gaze. Leave time between gestures. With reduced motion, skip the idle routines and extra camera easing, soften gaze changes and keep the light still. Use the nearest trees on either side of the camera for wind. Low-pass the café recording outside the windows and soften the wind indoors.

## Winter in the village

Keep new actions in the existing amber prompts and Fredoka lettering. A second prompt handles cocoa at the stove and kicking a marked fir. Let the scene provide the clues, from steam turning into smoke to a red book protruding from the timber shelf. Use the village clock for the lamplighter and the white deer so everyone gets a chance to find them during a short visit.

Reuse the terrain surface and lighting for footprints. Give only disturbed snow a denser mesh, recycle a fixed pool of patches and restore the original triangles after the snow fills in. Update the train, shooting stars and falling powder in the existing game loop. Rebuild the miniature houses when the village changes.

Checked the lodge, stove and snowy routes in desktop and phone-sized Chrome views. Walked through the open shelf, followed the deer and checked the wish camera. Used two browser players to check a falling load of snow and a mug handed to a friend.

## Village layout

Keep the lodge steps clear for arrivals. West Lane links the cottages, café and Homes gate. A lit fork climbs to Games Park and the market sits behind the lodge. The east path passes the cocoa stand on its way to the skating pier. The bridge leads to the bonfire, playground, snowball toss and bells. Keep the wishing grove and lookout away from the games.

Level the snow across each building and its entrance. Blend the banks into the hills, then use the same height function for walking, terrain and props. Check the routes from overhead and from the player's camera, especially where a sign, tree or roof can cover an interaction on a narrow screen.

The layout tests sample the painted paths, six cottage porches, 24 home sites, rail bed and all map arrivals. Browser walks covered the lodge to Homes, Archery via the Games Park gate, the robin feeder, lakeside cocoa and the snowball toss. The market, curling and bell games were played through and checked for replay and exit.

## Lantern Night

Follow the candles on the painted map and the keeper's lanterns already carried through Nest. Give three residents a memory of something the visitor did, then show their lights together on the brass bell. Keep the map and the Friends journal as the two ways back to the story. A permanent list of chores would compete with the village.

    Friends        brief invitation            Map   Home   Menu
                   open village
                   nearby action

Retain Fredoka headings, Nunito 13 to 15px, twilight glass #142941 and parchment #fff2ce. Use rose #ff987d, honey #ffd387 and ice #87e2ed for the three lights. Match with names and written outcomes. Reuse the stage clock, existing mesh, camera and sound helpers. Limit the celebration to the ridge, share materials, release the camera on input, and skip automatic reframing with reduced motion. Keep directions and travel usable by touch. See docs/lantern-night.md for the audit and verification.

### Finding Lantern Night on foot

Let a passing comment about the night draw attention to tiny sparks in the snow. Borrow the brass and cream of Nest’s existing speech bubbles. Place one short line above its speaker, with a tail that follows the head and a named subtitle when the speaker is out of view. Give the swing rider the same voice as the other villagers. Keep the middle of the screen free of quest markers.

    lodge steps      swing       pier
                        sparks   /
                   fork   bridge    stump
                    bell

Follow the paths over the actual bridge deck. Keep sparks low and close to the visitor, with a traveling glint or a still pattern for reduced motion. Change the lead when someone finds a different host first. Silence the trail during other activities and after the flight. Test walking, returning, waving, the early bell, touch and an entire run with the journal closed.

### Wishes and Machi’s fireworks

Make the first thing people see another visitor’s wish. Give each one the color of its star and leave the writing form below the reader. A visible star can open its own message. Give old device copies a way into the public tree with the author’s permission.

Start when a visitor sits beside Machi. Take the first shot from beneath the pavilion lights. Fly past the posts, follow the visitors’ colors across the roofs and pull back to frame a gold finale above the lodge. Leave the other players’ cameras alone. Allow anyone to stand up or look around. Keep the show independent of Lantern Night.

Use the existing Three.js stage and bloom. Draw curved trails and embers in two GPU draw calls, with fewer sparks and shorter strips on phones. Release geometry and materials when the last embers fall. Stack the highest bursts above the lodge on narrow screens. Keep the sky free of lettering. Share the start time and wish colors so arriving visitors see the same finale. Keep a static view of the finale for reduced motion. Test the seat trigger, a second visitor joining, camera release, touch and the end of the show.

## Northstar Cup

Players arriving alone or with a friend should reach a match from the village or park in two selections. Nest's existing park has a strong sense of place, but three separate entrances hide the choice of sports. The village map shows why a direct shortcut works. A rink scoreboard keeps both opponents and the time visible. The same two penguins flank the five game choices and skate in the match. On phones, frame the skaters above the title and rotate the long axis of the ice for play.

    Village trophy / Park cup > Northstar > game > opponent > faceoff > rematch
    [red score]       [clock]       [teal score]
    [goal]            [star]             [goal]
                      [dash]

Keep Fredoka 600 for scores and 32–76px display type, Nunito 800 for 14–16px controls, midnight #102644, ice #d7f6ff, gold #ffd16b, cranberry #f34c64 and turquoise #14d2ca. The signature is a pair of knitted-hat rivals that skate onto the ice. Use the park’s winter sky and snow-covered firs around a rink with lit boards, painted faceoff circles, reflective ice, a cheering crowd and raised nets. Keep only the controls, score, clock and short calls in the HTML layer.

### Three-dimensional play

The Cup borrows the existing Three.js renderer and stage clock. Its camera rises during the countdown, then follows the puck slightly. Wide frames both goals, Goal looks down the ice and High shows the corners. Rotate steering with the camera and raycast touches onto the ice. Reduced motion holds the camera still and suppresses particles and idle motion. Keep the mirror in the lobby on phones, then skip the reflection pass during touch play. Batch static geometry and instance pickups and effects. Dispose of rink resources and return the canvas to the village when leaving.

The server and local games share the same 120 Hz simulation. Height changes whether a shot clears a defender or rebounds off the crossbar. Snapshots include puck height and lift. A skater’s jump follows the dash cooldown, so Star Rush can test an airborne catch without a separate timer.

### Scar

Scar’s fox mesh uses the existing gesture joints. Her ears, bow, muzzle, apron and white-tipped tail match [the bakery portrait](docs/scar-portrait.md). The print uses the village’s existing album flow.

### Verification

At 1280 × 760 in local Chrome the final desktop check averaged 58.2 frames per second over 70 display frames. The sampled frame used 66 draw calls including the reflection. Pausing stopped rendering. The park check confirmed that the renderer returned to the village. Check the render counts, orientation changes, keyboard, touch, multiplayer and return to the park with `node tools/cup.cjs`. The portrait test in `node tools/wishes.cjs --portraits --phone` covers collecting the print and reloading the album. A simulated phone viewport does not establish performance on a physical handset.
