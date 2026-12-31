# Nest experience audit and plan

This is a design review of the playable build, scripts and game rules, without player interviews. The test for keeping an interaction is whether it gives the player a choice, physical response, relationship, skill to improve, discovery, or lasting change. A quiet moment can pass that test.

## What breaks the spell

The opening view frames the lodge beautifully. After movement instructions disappear there is no invitation. Friends records who waved, but several addresses point to buildings that do not exist. The old code also has a dormant layer of identical star pickups, repeated cheers and jumps. Those are not active quests in a fresh game.

The loft wraps three presents and deletes them on the fourth press. Downstairs there is an unrelated delivery run. Stopping and restarting clears the porches. On a test trip to the pier the delivery counter stayed up and blocked the skating trail. At camp the mug can only be returned, while the same drink from the stove can be shared. The bell can call a sleigh that is already passing, often outside the camera.

## Decisions by place

| Area | Keep | Change or cut |
| --- | --- | --- |
| Arrival, map, Friends | Walk immediately, painted map, direct travel and greetings | Let a neighbor call out and lead with sparks in the snow. Replace stale errands with real memories and correct the addresses. |
| Lodge and loft | Cutaway, gallery, train with model homes, secret book, cooking, snowman and its trick | Pack the West Lane run in one gesture. Keep the outside pickup as a shortcut. |
| West Lane | Timed baking, actual letters and named replies, petting, feeding and walking Pip | Remove repeat mixing and sorting with no change. Let deliveries leave gifts behind, even after a break. |
| Bonfire, paths and playground | Swings, launch, slides, shared rides, roasting, robin, snow, hot drink animations | Share the camp mug. Make the gold roast cue match the input. |
| Lake, Northstar, fair, East Valley | Coasting, star lap, timing, fishing, sled, skill games, train travel, scores and multiplayer | Count actual finishes and catches. Keep practice and bests independent. |
| Neighbors and nestcafe | Physical greetings, play invitations, snow fights, shifts and café seating | Let serving or delivering count as meeting a resident. Give named neighbors a reason to remember play. |
| Pine Meadow, photos and secrets | Building, decorating, guestbooks, porch portraits, hidden prints, deer reunion | Keep personal expression and secrets voluntary. No house, grind or midnight wait required. |
| Wishing Tree and Lookout | Anonymous wishes, stars, lanterns and bell | Keep wishes private to their existing system. Give the bell a distinct response to what happened across Nest. |

## Build order

1. Save three invitations in any order. Dori remembers play, Chai remembers sharing, Ananya remembers a winter challenge. Record the first real outcome for each. No acceptance, repeat quota or return visit.
2. Join the separated objects and remove empty inputs. Keep active games interruptible and preserve previous greetings and scores.
3. Let visitors discover the story while walking. Keep Friends and the map available as shortcuts. Keep the center of the screen clear while playing.
4. Show the lights on the Lookout bell. Ring it to send the village's lanterns up under a special sleigh flight. Allow repeat visits, free movement and reduced motion.
5. Verify fresh and returning players, cancellation, duplicate actions, keyboard, touch, alternate paths, and existing regression checks.

## Finding the lights on foot

At the [lodge](Lantern-Arrival.jpg), Invuu or Billu introduces the tradition. At [the swing](Lantern-Swing.jpg), Dori calls out for a push. Watch for Ananya by the pier, Kai on the bridge and Chai or Barry by the fire. A greeting brings back a clue. By the bell, Machi can explain how the three lights help Santa or tell the visitor to look up.

A short trail of sparks follows the paths beside the lake, over the arched bridge and up the hill. The sparks fade over 0.8 seconds after 8 seconds without progress or a detour of about 3 metres. Progress follows the bends in the path. Crossing a path or lighting a lantern during free play keeps the trail off. Waving to a guide or picking a Lantern Night destination brings it back for this visit. Games and photos temporarily hide the trail. The sparks hold still under reduced motion. The sparks and automatic clues stop after the flight. The journal stays available.

## What changed in play

The swing, cocoa stump and pier each have a lamp that matches one on the ridge. A visitor who finishes Billu’s snowman, delivers a letter and catches a fish can light the same lamps as someone who pushes Dori’s swing, shares camp cocoa and follows the ice trail. Friends keeps the first memory for each person. It never asks the visitor to repeat it.

The ordinary bell still calls Santa. With all three lamps lit, the bell brings twilight and a [lantern flight](Lantern-Night.jpg) to the Lookout. The visitor can walk away or come back for another flight. The shared clock keeps running. The memories, light show and gifts on the porches are local to each browser. Santa’s three deliveries stay complete. The Post Office still offers repeat deliveries.

## Verification

The production build passed with Vite’s large bundle warning. All 61 automated tests passed, including out-of-order memories, duplicate actions, early bell rings, older Friends saves, damaged save data and the spark trail fading when a visitor wanders away.

| Chrome walkthrough | Observed result |
| --- | --- |
| Discovery with Friends and the map closed | On desktop and emulated touch, a neighbor called out at the lodge. Dori led to the pier, Kai to the bonfire, and the three lights to the Lookout. A reload kept the bell clue. An early visit to the bell also led to a successful bonfire-first run through the first light. |
| Desktop keyboard and 390 × 844 touch emulation | Map and Friends led to the swing, stump, pier and bell. Shared cocoa lit Chai’s lamp. Skating worked during a gift run. A reload kept the memories. Replaying and traveling away worked. |
| Motion settings | The normal camera framed the lodge and sleigh. Reduced motion kept the player’s view and released fewer lanterns. |
| West Lane | Mixed and baked cookies, stamped mail, delivered Billu’s gift and letter, fed Pip and started a walk. Stopped Santa’s deliveries at one porch, reloaded, resumed and completed the remaining two. |
| Lodge and outdoor play | Checked the secret room, bed, pantry, stove timing, serving, burning a drink, rocking chair, tree shake, tracks, rolling snowball and recovery from sliding. |
| Two browser players on an isolated server | A tree shake affected the other player. A hot chocolate reached its recipient. |

These scripts use real controls and a development placement helper for some travel, including the six skating targets. They check the game’s responses. They do not measure skating difficulty, performance on physical phones or which activities real players prefer. Individual sports and every alternate combination were not replayed in this pass.

To repeat the discovery checks, start Vite on port 5194. Run `node tools/lantern-walk.cjs`, then repeat with `--phone` for touch or `--early` for the bell-first route. Use `--wander` to walk away and return, or `--wander --phone` to stay at the lodge until the sparks fade. Both checks wave to Dori to resume. For the journal shortcuts run `node tools/lantern.cjs`, `node tools/lantern.cjs --phone` and `node tools/lantern.cjs --phone --motion`. The other checks use `node tools/shops.cjs http://127.0.0.1:5194/`, `node tools/winter.cjs` and `node tools/winter.cjs --friends`.
