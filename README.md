# Nest

![Nest. Select Map in the game to explore the village.](docs/Nest-Valley-Map.png)

[Watch the earlier Friends capture](Christmas%20at%20Nest%20-%20Friends.mp4) · [Earlier static site ZIP](Christmas%20at%20Nest%20-%20Valley%20UI.zip) · [Earlier verification](.stageblock/friends/report.md)

[Desktop view](docs/Village-UI.jpg) · [Phone view](docs/Village-Mobile.jpg)

Hover over an icon for its shortcut. Open the book for **Controls and settings**. On a phone, use the stick to walk and drag the village to look around. Tap the three dots for more actions.

On your first visit, choose a nickname or select **Play as guest**. This browser remembers your choice. To change it, open **Guide** and tap the pencil under **Village guide**. Nearby players see your name above your character. Wishes stay anonymous.

Walk north into the Grand Nest Lodge. The door swings inward when you approach. Drag to look around either floor. Press **V** or zoom all the way in for first person. Press **V** again or zoom out to see your character. Visit the hearth and dining room, click the three framed photos, and climb the stairs on the right. At the top, turn left by the Christmas tree photo and cross the green runner into the workshop. Return to the right of the railing to walk back down. Outside, the watercolor greeting card is on the right of the path.

Open the map to visit the shops on West Lane, skate on Mirror Lake, send an anonymous wish at the Wishing Tree, sit at the bonfire, or see the whole valley from Aurora Overlook. The stops are connected on foot. Try crossing the arched bridge and ringing the bell on the ridge.

## Lantern Night

Three friends light the way home for Santa. Walk out by the lodge and watch for a neighbor waving. Little sparks in the snow lead to the swing. Wander away or stop for a while and the sparks fade. They stay off for the rest of your visit unless you wave to a guide like Dori or choose a Lantern Night destination. You can still light lanterns while exploring.

- **Dori** remembers play. Push her swing with **H**, dance with a friend or finish Billu’s snowman.
- **Chai** remembers a kindness. Bring someone cocoa from the stump by the bonfire, serve a café order or deliver a letter.
- **Ananya** remembers a challenge. Follow the six stars across the ice, catch a fish or score at the fair.

Look for the matching lights on the bell at the Lookout. Once all three glow, ring it to send up the lanterns. Ring again after the flight to replay it. For a reminder or a travel shortcut, open **Friends** with **Q** or choose **Lantern Night** on the map. The journal keeps your first memory for each friend in this browser. You can visit every part of Nest without starting Lantern Night.

[Experience audit and plan](docs/lantern-night.md) · [Preview the flight](docs/Lantern-Night.jpg)

## Winter discoveries

Press **F** for the nearby action and **N** for the second action when it appears. On a phone, tap the matching prompts.

- Walk through fresh powder, push a loose snowball or skid off Mirror Lake. Watch the tracks slowly fill back in. On the ice, turn early and give yourself room to coast.
- Kick a fir and step back. Anyone still under the branches gets a shower of snow. On a marked tree, use **N** to kick it.
- Try the rocking chair by the lodge fire. Beds and armchairs work in furnished homes too. Lie down, press **F** again to pull up the quilt, then move to get up.
- Upstairs, open the cupboard and try the stove. Press **F** for cookies or **N** for hot chocolate. Cookies are ready after 5 seconds and burn at 12. Cocoa is ready after 3 and burns at 9. Collect the food with **F**, then approach a resident or friend to serve it.
- Follow the miniature train upstairs and look for your house. Outside, send a wish at the Wishing Tree and look up. Each wish adds to the village decorations.

<details>
<summary>Clues for the hidden surprises</summary>

Between 00:00 and 00:59 on the village clock, ask the lamplighter on the lodge steps for directions. Follow the lanterns to the white deer west of Aurora Overlook. You can also find her there from 23:00 through the midnight hour. She waits if you fall behind. In Starflower Hollow, dig the fawn out of the drift and watch the two reunite. The flowers stay after you leave.

Look for photographs near the snowman, the bonfire and the bakery. Find Lemon and Owl on opposite sides of the Wishing Tree, Maples on the lodge porch, Red along the lantern path and Dori beside the cedar swing. Look for Scar’s lucky star on the path just east of the bakery. Choose **Keep in Memories** to save each discovery on this device. These prints have their own space in the album, keeping all 24 camera slots free.

Finish building the snowman and see where it goes when you turn away. Check the workshop bench for a sleepy visitor. In the lodge, pull the red book upstairs and walk through the opening.

</details>

With the updated server, players share fir kicks, food deliveries and decorations. Snow tracks, rolling snowballs, cooking timers and secret discoveries are local to each player.

For the winter browser checks, run Vite on port 5194 or set `NEST_TEST_URL` to your local Vite address. Run `node tools/winter.cjs` for the main route. Run it separately with `--phone`, `--magic` and `--friends` for the phone layout, discoveries and two-player checks. Each run starts a temporary local game server with separate saves.

## nestcafe

Open **Map** with **Tab** and select **nestcafe**, or start at `?place=cafe`. Walk through the door, press **F** on the porch or tap **Enter nestcafe**. Walk around with the usual movement controls. Drag to look around. Tap the actions at the bottom or press the matching number from **1** to **5**.

- **Order** a cocoa, chai or mint mocha. **Sit** at either of two tables and choose **Sip** when your cup arrives. Friends can join you in the other chair. If nobody's working, the house barista makes your drink.
- **Work a shift** to serve villagers and other players. Match the drink on the ticket, wait for the pour, then choose the topping and serve. Choose **Remake** after a mistake. Fast orders earn bonus stars. Three fast orders in a row earn the highest rating. Every third drink you serve earns one timber.
- **Escape** backs out of a menu, stands you up, ends your shift or leaves the café. You can also use **Leave** or walk out the front door. The house barista takes over unfinished guest orders.

Sound starts with the first interaction. Walk past the windows to hear the chatter change through the glass, or turn toward the trees to hear the wind move across the stereo field. Press **M** to mute or unmute.

Run `node --test tools/cafe.test.mjs` to check service and seating. With Vite running on port 5193, run `NEST_TEST_URL=http://127.0.0.1:5193/ node tools/multiplayer.cjs --cafe` for a desktop and touch walkthrough with a temporary multiplayer database.

## East Valley

Walk east past Bells or Skating Lake through the timber gateways, or open the map (**Tab**) and select **East Valley** to travel directly. Both **Village** and **East Valley** use simplified hand-painted watercolor maps (`public/assets/nest-valley.webp` and `public/assets/east-valley.webp`) with concise place names (**Lodge**, **West Lane**, **nestcafe**, **Skating Lake**, **Wishing Tree**, **Bonfire**, **Lookout**, **Homes**, **Games Park**, **Market**, **Curling**, **Bells**, **Train Station**, **Fishing Lake**, **Snow Fort**, and **Sled Hill**).

- **Dynamic sky and weather**: Shared eight-minute day and night cycle with sunrise, warm daylight, sunset, starlight, animated northern lights, snowfall, and blizzards synchronized across multiplayer clients.
- **Valley Express**: Four animated steam trains circulate continuously across **Train Station**, **Snow Fort**, **Sled Hill**, and **Fishing Lake** with eight passenger seats per train. Press **F** on a platform to board, ride with friends, and press **F** again to step off at the next stop.
- **Sled Hill**: Steer curved alpine toboggans through eight numbered slalom gates and two sculpted snow jump ramps. Steer with **A/D**, tuck with **W**, brake with **S**, jump with **Space** or **F**, and take the summit lift back to the top. Other players riding the slope remain visible.
- **Snow Fort**: Join Red vs. Blue multiplayer snowball battles (or practice solo against the animated snowman). Press **F** to throw, **Space** to jump incoming snowballs, and **Y** (or tap **Wall**) to build breakable snow cover. First team to five hits wins timber rewards.
- **Fishing Lake**: Walk onto the natural frozen pond near the log angler's cabin and wooden pier, then press **F** at any of the three ice holes to cast. Watch the float dip, press **F** to hook, and tap **F** three times to reel in silver trout, arctic grayling, lake whitefish, or rare aurora char during the northern lights.
- **Memories**: Press **C** (or open **Menu → Postcard**) to frame and save private postcards to local IndexedDB storage. Open **Memories** to write captions, track sledding and fishing bests, download or delete photos, and pin a favorite photo to display in a wooden frame on your home porch.

Run `node --test tools/range.test.mjs` for the shared train and Snow Fort rules. With Vite running on port 5193, run:

```sh
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs solo
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs tour
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs ice
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs pair
```

## Playing with friends

Walk up to another player outdoors and choose **Play**. On a keyboard, press **U**, use the arrow keys and press **Enter**. Your friend can accept with **F** or the checkmark. Either player can press **Esc** to stop.

- **Piggyback** lets the person who sends the invitation carry their friend. Slow down when you start wobbling or you'll both tumble into the snow. Press **Space** or tap **Hop off** or **Set down** to end the ride.
- **Snow wrestling** gives you three pushes. Tap **Push** or press **Space** or **F** once per beat. A push in the gold zone is worth three points. Other pushes are worth one. The winner tosses their friend into the snow.
- **Tug of war** starts with two players. Up to four more can tap **Join tug** or press **U** during the six-second countdown. Time each **Pull** the same way as a wrestling push. The server averages each team's effort so uneven teams can compete. Pull the ribbon across your line or lead after eight pulls to win.

- Open the map with **Tab**. Choose a live pin or a name in **Friends in Nest** to travel nearby or follow the compass. Indoor visits take you to the porch.
- Press **Enter** or **/** to type up to 90 characters. **Enter** sends a bubble and **Esc** cancels. Try saying “hoot” near the Wishing Tree.
- Press **X** for a mitten bonk. Hit back within six seconds with **X** or **T** for free revenge. Repeat bonks bring a snow cloud and then a coal crown. Wave to a friend with **E** or share a hug to make up.
- At Bonfire Camp, press **F** at a swing to sit. Pump with **W** or **Space**, brake with **S** and launch with **Shift + Space** or a double tap. Stand behind a friend and press **F** to push.
- Walk past the swings to the [playground](docs/Bonfire-Playground.jpg). Press **F** or tap the prompt to ride. Race down the twin slides, share the four-seat merry-go-round or seesaw, rock on the reindeer, or bounce on the snowflake trampoline. Hold **W** or **Space**, or tap **Jump**, for a boost. The slides let you off in the snow. Press **F** or tap **Get off** to leave any ride early.
- Sit by the fire and press **F** to roast a marshmallow. Press it again when golden. Use **Space** to stand. Pick up a steaming mug from the stump.
- Hold **R** on fresh snow for a snow angel. Press **Space** at speed on Mirror Lake to spin. Use **C** or the guide for a downloadable postcard.
- At a friend's door, press **F** to ring or step to the book on the left to sign. The homeowner can read the latest 50 notes on the porch.

## The valley loop

[Open the marked village map](docs/Nest-Valley-Map.png). Press **Tab** or choose **Map** to travel. The main village connects to East Valley through two timber gateways. Follow the lanterns through the woods or take a shortcut between landmarks. On a phone the numbers match the names below the map.

Press **F** or tap the nearby prompt to play. Scores for these solo games stay in this browser. Press **Esc** or the close button to return to your walk.

- **Winter Market** sits behind the lodge. Pack as many parcels as you can in 25 seconds. Use 1, 2 and 3 or tap the matching color. Each mix-up costs two seconds.
- **Curling Rink** is east of Mirror Lake. At the launch end, aim with A/D, the arrow keys or the slider. Press F or tap Release as the pointer reaches gold. Compensate for a different curl on each of three throws. A center hit scores five points.
- **Bell Grove** is southeast of camp. Watch the bells and repeat their order with 1, 2 and 3 or the three buttons. Each of five rounds adds a ring.

## Northstar Cup

Tap the **Games** trophy or press **O** in the village. In Northstar Park, use **Cup**. Direct links can open the hub with `?activity=Northstar` or go straight to the rink with `?activity=hockey` or `?activity=rush`.

![The five sports in the Northstar New Year Cup](docs/Northstar-Cup-3D.jpg)

Press **V** or tap the camera name to switch between **Wide**, **Goal** and **High**. Goal looks down the ice from your own end, or from red’s end on a shared keyboard. In that view, skate up to attack and down to defend. Dragging targets the ice under your finger in all three views.

- **Frost Hockey** lasts 60 seconds or until someone scores five goals. Stay on your half and dash into the puck to lift a shot over your rival. A shot above the crossbar rebounds. Dash to block a high puck or use the boards to bank a shot.
- **Star Rush** gives you 35 seconds to collect stars. Keep a chain going for up to ×5 points per catch. Gold stars triple the reward. Purple stars hang above the ice. Dash toward one or stand underneath it and tap Dash to jump for triple points. A red mine breaks your chain, stuns you and costs three points. Dash through it to score instead.
- Both games have up to 15 seconds of sudden death. Pick **Solo** for an easy or pro opponent. Drag to skate and tap **Dash**, or use **WASD** or the arrow keys and **Space**. With **Two on one keyboard**, red takes **WASD + Space** and teal takes **Arrows + Enter**.
- Choose **Quick match** to play the next available rival. To meet a friend, open the same sport on two devices or browser profiles. Both players choose **Friend code** and enter the same four digits. Codes match the first two people who enter them. Both players can accept a rematch to keep the series going.
- **Online records** shows the ten fastest five-goal wins by match time and highest Star Rush scores on their respective boards. Only completed online games with both players participating can post rink records. Deploy the web build and the updated multiplayer server together.

### New Year Cup 2027

From December 31, 2026 through January 4, 2027 in each player's local time, choose **Watch fireworks** to see the 2027 finale above the lodge. Play the daily challenge for seven extra timber once per day in this browser.

| Day | Challenge |
| --- | --- |
| Dec 31 | Score one goal in Frost Hockey |
| Jan 1 | Collect 40 points in Star Rush |
| Jan 2 | Ski 250 m in one run |
| Jan 3 | Score 40 in Archery |
| Jan 4 | Score 35 in Bowling |

The five games and their star targets stay open year-round. Get three goals, 65 Star Rush points, 55 Bowling points, 85 Archery points or a 450 m ski run to earn a star for that sport. Three stars unlock a gold crown on your rink skater. Cup progress, daily bonuses and ski replays are saved in this browser.

[Goal camera](docs/Northstar-Goal.jpg) · [Star Rush](docs/Northstar-Rush.jpg)

Run `node --test tools/*.test.mjs` with Node 24 for the simulation, calendar, scoring and storage checks. With Vite running on port 5184 and Chrome installed, run `node tools/cup.cjs` to exercise both rink games, an online result, records, rematches, disconnection and return to the village. It starts its own local server on port 3072. Set `NEST_TEST_URL` for a different local Vite development port.

## Northstar Games and homes

**Pine Meadow** is the house-building district west of West Lane. The numbered signs mark 24 plots across seven streets. See the [street view](docs/Pine-Meadow.jpg) and [west gate](docs/Pine-Meadow-Lanes.jpg) with 24 test homes. Walk through the timber arch or travel by map. Each house snaps to the center of a plot so the lanes stay open. Homes saved before this expansion can be renovated in place. All moves and new homes use the meadow.

Open the map and select [**West Lane**](docs/West-Lane.jpg). Walk through a shop door or press **F** on the doorstep. The windows still offer quick service. Inside, walk up to a workstation and press **F**, or tap the object to walk over and use it. Choose **Step outside**, press **N** or **Esc**, or use the striped doormat to leave.

- [**Bakery**](docs/Bakery.jpg) has a pretzel above the door. Mix the dough on the left, bake it in the brick oven and take the tray out when the bell rings. If the cookies burn, clear the tray and try again. Eat at the counter on the right or take cookies outside to share.
- [**Post Office**](docs/Post-Office.jpg) has a clock set to village time. Sort the envelopes at the back, stamp one at the left desk and take it to Billu, Chai or Billoti. Watch for an envelope above the recipient. At the ribbon table, wrap a gift for the next recipient and take it along with the letter. Each villager has a different gift.
- [**Bunny Hut**](docs/Bunny-Hut.jpg) has a rabbit above the door. Pet Maple on the left, feed Pip at the carrot bowls and visit his burrow to take him for a walk. Return him at the burrow or the window.

Shop activities and Pip’s walk last for your current session. Santa’s deliveries stay on the three porches between visits in this browser.

Select **Games Park** on the map to reach Northstar. Walk along the lanterns to the wooden arch and three summit lodges. Walk up to a door to play. When you leave, you return to the porch for that sport.

- Press **B** or tap the house icon to open Build. Choose **Find fir** or open **Village guide** and select **Find timber** to follow gold tracks to a red-banded tree. Walk close, then tap the trunk or press **F**. Moving interrupts the chop. Each fir yields six timber and grows back after 110 seconds.
- For your first home, follow the tracks to Pine Meadow and press **F** or tap **Draw your home**. One fir covers a 3 × 3 cabin with outer walls, a door, windows and a roof. The gold highlights are optional. Tap **×** on the route to explore on your own.
- Under **Houses**, choose **Draw layout**. Paint a connected footprint on the 7 × 7 grid of 1.5 m tiles. Tap floor edges with the wall, door and window tools. Interior and exterior walls share the same controls. **Outer walls** fills empty edges around the outside.
- Add a roof over individual squares or use **Roof all**. Switch **Ridge** to change the direction of the next section. Drag the model to turn it and use **Lift roof** to see inside. Erase a roof first to reach the floor below it. Undo reverses one stroke.
- You can start with an open deck and finish later. The cost updates as you draw. **Use layout** keeps a draft in this browser. **Find plot** takes you to an available plot. Choose **Next plot** to tour the neighborhood or tap another nearby plot and rotate with **Q**, **E** or the rotate button. Choose **Build**, name the house and pick a color.
- Choose **My home → Decorate** from anywhere outside, or press **B** inside your house. Pick a picture and tap the floor or drag it into place. A mint ring shows a valid spot. Choose **Place** to spend the timber. Rugs can go under furniture.
- Open **Christmas** to hang fairy lights and garlands above windows or along walls. Wreaths, stockings, star lanterns and wall shelves go on solid walls. Tap a gold dot or use the arrows to change spots. **Turn room** shows the next wall.
- Choose **My home → Outside**, or select **Outside** inside Decorate, to dress the outside of your house at no extra timber cost. Toggle fairy lights along the roof edges, garlands around outside windows and a wreath on the moving front door, or use **Hang all** and **Take all down**. Switch between **Classic**, **Gold** and **Frost** color schemes, drag to orbit the house, or use **Front door** and **Turn house** to inspect every side. Changes save automatically and follow your home when you move or remodel it.
- Set little firs, snow globes, cookie cottages, candles, cocoa mugs and nutcrackers on tables, bookshelves, wall shelves or mantels. Each Christmas piece costs one timber. A room holds up to 48 pieces. Moving a shelf or table carries its ornaments along. Recycling it returns the timber for the whole group.
- Drag a piece directly or choose it in **In room** to move, rotate, copy or recycle it. Choose **Save** after moving it. For floor furniture, the arrows turn it 90°, **Q/E** turn it 15°, and the arrow keys nudge it. **Esc** cancels a selection. Undo and redo restore both furniture and timber during the visit.
- Zoom with the wheel, pinch or use **+** and **−**. Drag open floor to pan when nothing is selected. **Top view** helps with tight corners. **Done** returns to the village. Use **F** by a seat to sit down.
- In outdoor Build mode, drag your existing decorations and choose **Move**. Drag open snow to rotate your view.
- In **My home**, choose **Layout** to remodel. Green dots mark furniture. Adjust the walls or move an item before removing its floor. You pay or recover the difference in timber. Older cottages keep their original architecture until you save a replacement layout.
- The same menu lets you rename, repaint, move or recycle your home. **Edit** selects a placed decoration. **Recycle** asks for confirmation and returns the timber, including the contents of a recycled house.
- Each visitor identity can create one home. Offline homes stay in this browser. Shared homes use the village server and its existing visitor claims. Inventory and fir regrowth stay local. Existing saved timber carries over.

Run `node --test tools/*.test.mjs` for the shared rules and `node tools/valley-server.mjs` to fill the district in an isolated local database. With Vite on port 5181, run `node tools/valley.cjs` and `node tools/valley.cjs mobile` for the three new games. Run `node tools/homesteads.cjs plots` for the walk from the lodge and the 24 plot previews. Run `node tools/multiplayer.cjs --valley` for a two-player trip through the new destinations.

For browser checks, run the development server on port 5181 and use Chrome. Run `node tools/homesteads.cjs` for the full home lifecycle and `node tools/decorating.cjs` for desktop and touch furnishing, undo, redo, recycling and reload. Append `trail` or `mobile` for the summit walk or touch controls. Use `first` or `first mobile` to check the guided build from zero timber through reload. Use `sight` to check tree visibility while approaching a fir. Use `winter` or `winter mobile` for the robin, cocoa and snowball challenge. Run `node tools/homesteads.cjs outings` for autonomous breaks, append `mobile` or `long` for a phone viewport or a second round, and use `node tools/homesteads.cjs greet` to check quest credit and taking over the feeder. Use `challenge` for starting a snowball exchange and `volley` or `volley mobile` for joining one and dodging. Set `NEST_TEST_URL` to use another local development URL. Each check uses a fresh browser context with the village sign-in request stubbed for offline play.

## Northstar Park

The three summit lodges at Northstar lead into the same snowy park. Each one drops you near its own station. Walk along the stars with **WASD**, run with **Shift**, jump with **Space** and drag to look around. Use the station buttons to travel quickly. Tap the highlighted play button or press **F** to start the selected sport solo, including offline. Press **Esc** to return to the park, then **Esc** again to return to the village.

![The three Northstar stations under the gondolas](docs/Northstar-Park.jpg)

Use separate devices or browser profiles on the same game server. In the park, press **Enter** to chat and **E** to wave. Stand near a friend to invite them to a hug (**G**), high five (**H**), dance (**J**) or twirl (**K**). Accept with **F**, cancel with **Esc**, or use the on-screen controls.

Select a sport and choose **Play together** (**P**). Friends anywhere in the park can see the number waiting on the station button. They can travel there and choose **Join**. The host starts the countdown with two to four players. Choose **Leave** or press **Esc** to step away.

- **Bowling** gives each player a lane. Bowl at your own pace and watch friends throw beside you. Everyone sees the same pinfalls and live scores. Strikes and spares count when their bonus rolls resolve.
- **Archery** gives each archer a target, nine arrows, the same crosswinds and a shared pendulum clock. The camera frames the shooting line, moves in as you draw and follows the shot.
- **Skiing** starts everyone together for a 450 m race. After a fall, get up and keep racing. The server records finish times. Ski behind another racer to draft. Use **T** to toss snow at the next racer ahead once every eight seconds.

![Four players ready to bowl in parallel](docs/Northstar-Lanes.jpg)

A match lasts for one session. Scores stay on the results screen, separate from solo personal bests. Choose **Play together again** to join a new table. The match ends after five minutes for bowling and archery or 105 seconds for skiing if someone does not finish.

Run `node --test tools/matches.test.mjs` for the match rules. With Vite on port 5181, run `node tools/northstar.cjs Bowling`, `node tools/northstar.cjs Archery` or `node tools/northstar.cjs Skiing`. Each check launches two Chrome profiles with an isolated test database. Add `--four` for a four-player check covering station travel, live opponents and a disconnect. Use `NEST_TEST_URL=http://127.0.0.1:4196/ node tools/northstar.cjs Bowling --preview` for a smoke test of a built preview.

## Solo games at Northstar Park

Each completed game earns two to eight timber for building. Play again or switch sports from the results screen.

- **Bowling** offers five frames. Use **1**, **2** or **3** to choose a ball. Slide with the pointer or **A/D** and press **Space** to set your stance. Aim separately and use **Q/E** to curve the throw. Follow the dotted guide and adjust for the lane pull. The arrow under the pin diagram turns gold when lined up with the pocket. Press **Backspace** to reset your stance. Hold **Space** and release in the gold band. On touch, tap to position, drag for hook and tap to start and stop the power meter. The gold headpin is worth 15 extra in frames three and five.
- **Archery** gives you three arrows at each distance. Pop lanterns at 16 m, track the reindeer or pine cones at 22 m and aim for the ornament above the swinging target at 28 m. The hollow diamond predicts where the arrow will land. Lead moving targets. Release when the sight turns gold for a 20% bonus. Hits worth at least seven build a multiplier up to ×4.
- **Skiing** starts with three hearts. Use **A/D** to steer, **W** to tuck and **S** to brake. Weave through gates to charge a 3.5 second boost, then press **Shift** or right-click to smash through logs and rocks. Press **Space** to jump and again in the air to flip, or press **A/D** to spin. Cocoa restores a heart. Distance, stars, gates, close calls and tricks all count toward your score. Cross 450 m to save a split. A lantern follows your fastest line on later attempts, and the run continues beyond the gate.

All three activities sync personal bests to the shared village leaderboards (with offline local fallback) so friends can compete.

## Things to try

- Find the red bird feeder behind nestcafe on West Lane and the striped cocoa stand on the path to the skating pier. Press **F** or tap the prompt to feed the robin or sip cocoa.
- Cross the arched bridge and follow the path east of the playground to the basket of snowballs. Stand in the gold ring and throw when the moving target lines up with the gold pointer. Light three lamps in as few throws as possible. Your best round stays in this browser.
- Find Dori on the cedar swing between the lodge and lake. Press H to walk behind her and push. Tap H again to queue the next push. Each timed push adds height up to about 32 degrees.
- Wind the tabletop train upstairs. At the other desk, pack the remaining West Lane gifts in one go.
- Fish by the red flag on Mirror Lake. Press F to cast, wait for the float to dip, then press F again to reel in a golden sunfish and release it. Moving away cancels the cast.
- The lake now covers 15 times its former area, with three times the width and five times the depth on the map. The wooden pier still meets the western bank.
- Look for Santa and three reindeer silhouetted above the chimneys. A regular crossing lasts about four seconds, with 36 seconds between passes outdoors. Ring the bell at Aurora Overlook to call the sleigh.
- Start or resume Santa’s deliveries at the upstairs desk or the star to the left of the lodge. Visit the three glowing shop doors on West Lane in any order and press **F** at each doorstep. You can stop for a skating lap along the way.
- Find the mound next to the snowman and press F to shape a snowball, add a face and scarf, and top it with a hat. Press F again to change its color.
- Start the skating trail at the wooden pier. The first gold star starts the clock. Skate through all six in order. The best time is saved in this browser.

## Meet the villagers

A green dot by a name marks a nearby player. Use the double arrow to switch between people or a nearby activity. Wave with **F** or invite them to hug (**G**), high five (**H**), dance (**J**) or twirl (**K**). Tap the checkmark or press **F** to accept. Tap the cross or press **Esc** to decline. Either player can move to end a shared action. Throw a snowball with **T** outdoors. Other players choose when to throw back.

Walk up to a friend and use the hand (F), hug (G), or special action (H) icon. Try petting Debs, high-fiving [Scar the fox](docs/Scar-Bakery.jpg), dancing with Cookie, or twirling with Red. Move or jump to break away. Drag the view to take control of the camera.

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
| Playground | Poppy, Finn, Holly, Tobi, Mira |

At Bonfire Camp, the playground friends race down the slides, cheer when they land and take turns on every ride. Chai and Ofey join them between rounds. You can share a ride with a villager, and they'll make room when you need a seat.

Scar, Invuu, Ananya, Cookie and Piyush take turns visiting the cocoa stall and robin feeder. Pairs meet on the open green south of the lodge for snowball fights. They give you room at the stations and stop to respond to greetings. Their throws leave your best score alone.

Tap a nearby villager outdoors to start a snowball fight or join one at the lodge. The snowball button shows who you will aim at with **T**. They scoop up snow and throw back. Wait until the snowball leaves their hand, then move aside to dodge. Throw again to keep playing.

Use separate browser profiles or devices to play together. Two tabs sharing one visitor profile hand off the same session. With Vite running on port 5181, run `node tools/multiplayer.cjs` for a two-player Chrome check with an isolated server on port 3047. Run `node tools/hangout.cjs` for mobile chat, bonks, live map travel, indoor views and a postcard download on a separate test server on port 3077. Run `node --test tools/social.test.mjs` for server rules.

Run `node tools/multiplayer.cjs --snow-games` for the three outdoor activities and `node tools/multiplayer.cjs --team` for a third player joining tug. Run these checks one at a time.

Each player runs their own village routes and activities. The server shares player movement and poses, Dori’s pushes, wishes and other multiplayer events. Use the small close button on an active task to stop the route.

With Vite on port 5181, run `node tools/playground.cjs` or `node tools/playground.cjs mobile` to check NPC motion on all six rides, seat handoffs and villagers returning to work. The mobile check uses emulated touch and reduced motion.

## East Valley

Walk east past Bells or Skating Lake through the timber gateways, or open the map (**Tab**) and select **East Valley** to travel directly. Both **Village** and **East Valley** use simplified hand-painted watercolor maps (`public/assets/nest-valley.webp` and `public/assets/east-valley.webp`) with concise place names (**Lodge**, **West Lane**, **nestcafe**, **Skating Lake**, **Wishing Tree**, **Bonfire**, **Lookout**, **Homes**, **Games Park**, **Market**, **Curling**, **Bells**, **Train Station**, **Fishing Lake**, **Snow Fort**, and **Sled Hill**).

- **Dynamic sky and weather**: Shared eight-minute day and night cycle with sunrise, warm daylight, sunset, starlight, animated northern lights, snowfall, and blizzards synchronized across multiplayer clients.
- **Valley Express**: Four animated steam trains circulate continuously across **Train Station**, **Snow Fort**, **Sled Hill**, and **Fishing Lake** with eight passenger seats per train. Press **F** on a platform to board, ride with friends, and press **F** again to step off at the next stop.
- **Sled Hill**: Steer curved alpine toboggans through eight numbered slalom gates and two sculpted snow jump ramps. Steer with **A/D**, tuck with **W**, brake with **S**, jump with **Space** or **F**, and take the summit lift back to the top. Other players riding the slope remain visible.
- **Snow Fort**: Join Red vs. Blue multiplayer snowball battles (or practice solo against the animated snowman). Press **F** to throw, **Space** to jump incoming snowballs, and **Y** (or tap **Wall**) to build breakable snow cover. First team to five hits wins timber rewards.
- **Fishing Lake**: Walk onto the natural frozen pond near the log angler's cabin and wooden pier, then press **F** at any of the three ice holes to cast. Watch the float dip, press **F** to hook, and tap **F** three times to reel in silver trout, arctic grayling, lake whitefish, or rare aurora char during the northern lights.
- **Memories**: Press **C** (or open **Menu → Postcard**) to frame and save private postcards to local IndexedDB storage. Open **Memories** to write captions, track sledding and fishing bests, download or delete photos, and pin a favorite photo to display in a wooden frame on your home porch.

Run `node --test tools/range.test.mjs` for the shared train and Snow Fort rules. With Vite running on port 5193, run:

```sh
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs solo
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs tour
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs ice
NEST_TEST_URL=http://127.0.0.1:5193/ node tools/range.cjs pair
```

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
| Build snow cover (Snow Fort) | Y | |
| Postcard and Memories | C | |
| Look around | Drag to orbit, scroll to zoom | Right stick |
| Visit or leave the lodge | I | Y |
| Open village map | Tab | |
| Sound | M | |
| Controls | Escape | Start |

On a touchscreen, use the joystick and action buttons. Tap a map pin to travel. Use the controls menu to reset the camera. Append `?hud=0` to the page URL for a clean recording.

### Wishes and New Year

Tap the Wishing Tree, press **F** beside it, or choose **Wishes** in the Guide. Shared wishes appear first. Tap a star on the tree to read its wish first. Visitors can read without writing and can send one anonymous wish per profile.

Sending requires the shared server. If sending fails, the form keeps the draft until you leave the game. Older wishes saved on a device stay there. On the original browser, choose **Review to share** and then **Send wish** to use your available wish. Everyone in Nest can read it once the server accepts it.

Visit **Lookout** and sit on the bench beside Machi to start the fireworks. Everyone outside sees the same 26-second show. The server sends the start time and wish colors to visitors who join partway through. Take an empty seat for the cinematic view. Walking, standing up or dragging the camera gives you control again. The show continues for everyone else. With reduced motion enabled, the sky shows a still view of the finale.

Colors from shared wishes travel across the rooftops. From December 31 through January 4, the Wishing Tree offers a shortcut to the bench. Sitting works year-round, even if the tree is empty or the visitor has never started Lantern Night.

Run `node tools/wishes.cjs` with Vite on port 5194 and Chrome installed to test two browsers against an isolated temporary server. Set `NEST_TEST_URL` for another local Vite port. Add `--show` or `--show --phone` to capture the sequence at the Lookout. Use `--portraits --phone` to test finding and keeping six portraits, including Scar’s.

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
- The café chatter uses a filtered 30-second excerpt of [Cafe ambiance by Marble Toast](https://commons.wikimedia.org/wiki/File:Cafe_ambiance.ogg), CC0. See [recording details](public/licenses/cafe-room.txt).
- The game synthesizes wind, fire, footsteps and interaction sounds using Web Audio. The existing spatial sound and winter lullaby are in `src/world/audio.ts`.
- The interactive map combines the [generated painting](public/assets/nest-valley.webp) with [travel markers](src/game/atlas.ts). The [image prompt](docs/map-prompt.txt) records the art direction for the built-in image generator.
- The original village map, three framed pictures and watercolor card art are in `public/assets/`.
