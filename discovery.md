# Christmas at Nest

A miniature Christmas for people who want to wander, meet a kitten and find five ribboned gifts. Walk into the yard straight away. The final gift brings the lights and stars to life. Keep the floor and loft cutaways as visits.

The existing cottage studies in refs/observations.md and the opening 15 seconds of rough reference video.mp4 set the direction. In the first cottage close-up, soft gold points hang under heavy snowy eaves. In the tree shot the light wraps around the branches with small bright cores and much wider faint halos. Use ice, layered conifers and low drifting flakes for depth. Compare the supplied character turnarounds to orthographic rest poses before skinning.

A distant globe silhouette would hide the faces. An eye-level chase view would obscure the path. Use the middle distance of a tabletop game with a low tilted camera, closer tracking on movement and zoom for faces. Place the gift counter at the upper left and sound and play controls opposite it. Keep the center free for the cast. Touch controls sit at the thumbs. Use a compact keyboard legend on desktop.

    gifts                            sound  pause
           lit fir    cottage    friends
                      player
     stick         actions                jump

Use deep spruce #143d38, candlelight #ffcc65, berry #b62e3e, biscuit #fff4d9, twilight #243b64. Rounded heavy lettering, 15px play text, 22px counter and 32px menus. 24px outer margin, 14px on phones, 8px spacing rhythm. 160ms button motion and a damped follow camera. Reduced motion keeps direct player feedback and stops drifting scenery.

Keep Vite, TypeScript, Three.js, Stageblock's single game clock and the existing sound graph. Preload the skinned assets, share prop textures, instance scenery, cap pixel density and lighten samples on phones. Target 60 fps desktop, measure browser frames and check the same actions and camera at phone width. Preserve HUD-free capture.

## Astra village revision

The watercolor map is the layout reference. Use its central peaked lodge, twin dormers, sparse path lights and open meadows. Preserve the blue hour snow and candlelight from refs/hero and the hearth, tree and soft seating from refs/interior. Make the roof reveal the signature moment. A continuous walk leads from the village lane to the fire and up to the photo gallery.

    [presence · wishes]                            [map] [sound] [controls]
                          playable scene
                       [F action, when near]

Twilight glass #142941, powder #e1efff, spruce #23544c, candle #ffd387, parchment #fff2ce. Use Nunito for controls, Fredoka for titles and the original painted lettering on the map. Keep the six destination names on the illustration. Use six small brass-edged pins, with a narrow-screen legend for touch. Preserve native dialogs and reduced motion. Use the existing Three.js stage loop, shared materials, baked static batches and density caps for touch. Test with real browser inputs and the local Nest server.

## Character encounters

Keep the village visible while a friend turns, steps in and returns a gesture. Use the existing twilight glass, parchment icons, gold highlights and Nunito key hints. Place the friend's name beside three thumb-sized pictograms. In the wishing dialog put the recipient and a short note first, with the public gallery folded away until requested.

Use the existing Three.js clock for approach, contact, reaction and release. A hand meets a measured point on the other rig before a heart or glint appears. Hold the contact long enough to read from the play camera. Movement cancels. Keep the swing pivot fixed and add energy on the return stroke. One small shader batch serves the closest interaction. Reduce motion keeps direct gestures and limits the swing, with no extra particles or camera moves. Check both children, a tall friend, pets, flight and the seated rider from the side as well as the play camera.

## Northstar Games
Continue the timber silhouettes, soft contact shadows, warm bulbs and blue snow of the Nest lodge (see the village opening shot). The new destination is an alpine fairground. Frame the lodge between two lower sport halls, with a moving chairlift above the roofline. Follow pools of lantern light on foot or use the three event shortcuts. Keep the skyline open in place of an event selection screen.

Use ink blue, spruce, cranberry, cream and brass. Retain Fredoka, Nunito, 42px controls and frosted HUD surfaces. Use hand-painted style venue signs, striped pennants and concentric target colours to distinguish events. Keep coaching to a single contextual line. Drag to look, aim or carve, with keys and touch equivalents. Let the ball and arrow lead the camera, reduce travel on request, and remember medals locally. Verify each round, replay, exit, narrow screens and village return in browser.
