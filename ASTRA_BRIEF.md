# Director Brief for Astra — *Christmas at Nest* Open-World Village Rebuild

## Mission
Transform **Christmas at Nest** into an unforgettable, tranquil, zero-clutter open-world winter village for a Discord friend group — built **1:1 to our Nano Banana 3 Masterplan Map** (`public/assets/nest_village_map.jpg`), with a **bigger walkable Grand Nest Lodge**, **3 cozy neighbor cottages**, **clean open snowy breathing room**, and an **ultra-minimal cinematic UI**.

---

## 1. Visual & Resource Assets Already in This Project Folder
Read and use these exact project files — **do not recreate or lose them**:

| Asset / Resource | Exact Project Path | Role |
|---|---|---|
| **Masterplan Village Map** *(Single Spatial Truth)* | `public/assets/nest_village_map.jpg` *(copy at `.stageblock/nest-village-map.jpg`)* | Exact 6-zone open-world layout, path network, architecture proportions, and in-game interactive Map modal image |
| **Watercolor Greeting Card Art** | `public/assets/card_watercolor_art.jpg` | Left page of the 3D folded greeting card outside the Grand Lodge (`src/game/greetingCard.ts`) |
| **Framed House Photo 1 (Hearth)** | `public/assets/photo_hearth.jpg` | Mounted inside Grand Nest Lodge main living room in chunky beveled gingerbread+icing frame |
| **Framed House Photo 2 (Aurora)** | `public/assets/photo_aurora.jpg` | Mounted inside Grand Nest Lodge dining/lounge wall |
| **Framed House Photo 3 (Tree)** | `public/assets/photo_tree.jpg` | Mounted inside Grand Nest Lodge upstairs loft |
| **Skinned Cast (8 Characters)** | `public/cast/*.glb` + `public/assets/owl_mesh.glb` | Girl, Boy, Old Man, Kitten, Lemon Fairy, Autumn Fairy, Phoenix, Owl — already rigged with 10 expressive clips (`Idle, Walk, Run, Wave, Jump, Sit, WarmHands, Wish, Cheer, Skate`) |
| **Stageblock Engine Modules** | `src/stageblock/*` (`.agents/skills/stageblock/SKILL.md`) | `createTerrain`, `createBeveledBoxGeometry`, `createMaterialRecipe`, `createParticleSystem`, `applySurfaceWeathering`, `createStage`, `attachDirectorLens` |
| **Christmas 3D Prop Pack & PBR** | `christmas_pack_free_glb/Separate_assets_glb/`, `public/assets/christmas_cottage.glb`, `public/assets/snow_02/`, `public/assets/wooden_planks/` | Furniture, indoor/outdoor trees, gifts, fireplace, warm wood & snow PBR textures |
| **Visual Style References** | `refs/hero/*`, `refs/interior/*`, `refs/observations.md` | Warm candlelit twilight-blue vs amber-gold color palette & cozy miniature craft |

---

## 2. Systems Already Working — Preserve Their Contracts!
Keep these systems intact and smoothly wired into the rebuilt world:
- **Zero-Friction Instant Entry & Real-Time Multiplayer**: `server/` (Render WebSocket + REST backend) + `src/game/net.ts` (auto-cached visitor token, zero login screen, 1 anonymous wish per visitor).
- **Smooth Phase-Locked Walk → 3s Auto-Run Locomotion**: `src/game/cast.ts` (`Actor.moveBlended`) + `src/game/run.ts` (`moveHoldTime` smoothly transitions from relaxed `1.9 m/s` walk into fluid `4.65 m/s` run after holding **any** movement key for 3+ seconds, with forgiving curve-turn grace and zero animation glitches). **Do NOT break or speed up the walk cadence!**
- **Purposeful Character Jobs**: `src/game/cast.ts` (`updateJobs`) — update each character's anchor coordinates to match the new 6-zone map (Old Man at Bonfire Camp, Owl perched at Wishing Tree Sanctuary, Lemon Fairy polishing Wishing Tree stars, Autumn Fairy decorating Grand Nest Lodge & Card, Phoenix flying lantern-to-lantern across the village, Kitten chasing ice sparkles near the lake/lodge & following when petted, Village Friend tending snow/gifts).
- **Wishing Tree Starlight Ceremony Shader**: `src/game/wishCeremony.ts` (iridescent GLSL wish orb + flowing ribbon helix + crown shockwave + Aurora Borealis sky surge).
- **Spatial Soundscape & Winter Lullaby**: `src/world/audio.ts`.

---

## 3. Exact 6-Zone Open-World Environment to Build (1:1 to `public/assets/nest_village_map.jpg`)
Use **Stageblock** (`createTerrain`, `createBeveledBoxGeometry`, `createMaterialRecipe`, `createParticleSystem`, `applySurfaceWeathering`) on a spacious `180m × 180m` snow valley surrounded by soft pine-covered alpine ridges. **Eliminate clutter**: keep wide, calm open white snow meadows between zones and clear sightlines everywhere.

1. **Grand Nest Lodge — North Center `(0, -18)` *(Bigger & Walkable Inside!)***
   - Build a stately, warm **two-story alpine gingerbread & timber lodge** (`~16m wide × 11m deep`) matching the map silhouette: wide snow-covered timber front porch, central gabled entrance, twin smoking stone chimneys, warm glowing mullioned windows, and only 2 tasteful flanking snow-dusted pines (NO crowded cluster of 15 trees!).
   - **Walkable Interior**: Walking through the open/interactive front porch doorway seamlessly lets players **walk around inside the spacious firelit great room** (smoothly fading/cutting away the front/roof shell when indoors, or seamless walk-in interior!) featuring a glowing stone hearth, cozy couches, long holiday table with cocoa, indoor decorated tree, and the **3 Nano Banana Framed Nest Photos** (`photo_hearth.jpg`, `photo_aurora.jpg`, `photo_tree.jpg`) in chunky beveled gingerbread-oak + frosted white-icing frames (clickable to inspect!).
   - Place the **Nano Banana Watercolor Greeting Card lectern** (`src/game/greetingCard.ts`) neatly to the right of the front entrance path, just like on the map.

2. **Cozy Village Cottages — West Lane `(-20, -10)`, `(-27, -2)`, `(-33, 7)`**
   - Build **3 distinct smaller snow-roofed alpine cottages** curving naturally along the lantern-lit West Village Lane:
     - *Bakery & Cocoa Cottage* (warm pastry window glow + small outdoor bench)
     - *Lanternmaker's Cabin* (warm hanging eaves lanterns)
     - *Storyteller's Cabin* (cozy timber cottage with smoking chimney & woodpile)
   - Keep a wide, open snowy meadow between the West Lane cottages and the central path (matching the map's airy composition).

3. **Frozen Mirror Lake & Arched Footbridge — East Valley `(24, 0)` & `(16, 17)`**
   - Wide, serene oval frozen blue alpine mirror lake (`15m × 11m`, skatable!) reflecting twilight & aurora, with a single clean **wooden pier** on its western shore `(16.5, 2.5)` and a gentle frozen creek winding south under a single **arched wooden footbridge** at `(16, 17)` leading straight to Bonfire Camp.

4. **Wishing Tree Sanctuary — Southwest `(-24, 24)`**
   - Clean circular low stone-walled snow plaza framed by a neat horseshoe of frosted pines, centered on the monumental starlit **Wishing Tree** (`wishingTreeRoot`, `wishingTreeTop`, `addWishOrnament`, `pulseCrown`), with Owl Guardian's snowy perch stump beside the entrance and Stageblock GPU fireflies.

5. **Bonfire Camp — Southeast `(26, 25)`**
   - Right across the arched footbridge: stone-ringed volumetric GLSL bonfire (`bonfireLight`), Stageblock GPU rising embers, 6 snow-dusted wooden seating logs (`seats`), stacked firewood pile (Old Man's work station), and steaming cocoa stump table.

6. **Aurora Overlook — South Cliff `(0, 34)`**
   - Elevated rocky snowy ridge (`y ≈ +4.2m`) with a breathtaking unobstructed view north over all 4 houses, Frozen Mirror Lake, Bonfire Camp, and Wishing Tree: wooden stargazing bench (`seats`), Brass Holiday Bell Arch (`bellInteractive`), and glowing Sky Lantern launch basket (`lanternBasketInteractive`).

---

## 4. Ultra-Clean, Uncluttered UI Overhaul (`index.html`, `src/game/play.css`)
Make 95% of the screen pure, cinematic snowy world:
- **Desktop (`@media (pointer: fine)`):** Hide the virtual `#stick` joystick and hide the 4 bright circular arcade buttons! Show only a whisper-quiet, subtle key hint strip (`F Interact · L Lantern · E Wave · Tab Map`) or let the contextual `[F]` prompt do the work. Keep touch stick + touch buttons on mobile (`pointer: coarse`) only!
- **Top-Left:** One sleek frosted twilight glass pill: `● N in Nest  ·  ✦ W Wishes` (clicking Wishes opens the Wishing Tree modal).
- **Top-Right:** Just **3 quiet icon buttons**:
  1. **Village Map (`Tab`)** — opens `public/assets/nest_village_map.jpg` in a gorgeous storybook parchment overlay with clickable zone pins to gently travel to any of the 6 zones!
  2. **Sound (`M`)**
  3. **Controls / Guide (`Esc`)**
- **Bottom-Center:** Clean floating contextual prompt (`[F] Read Holiday Card`, `[F] Step Inside Grand Lodge`, `[F] Sit by Bonfire`, `[F] Wishing Tree`, `[F] Ring Bell`) that appears ONLY when near an interactive object.

---

## 5. Verification Checklist Before Finishing
1. `npm run build` (`tsc --noEmit && vite build`) passes with zero errors.
2. Run Playwright headless Chrome visual inspection across: Grand Nest Lodge exterior & walkable interior (showing all 3 framed Nano Banana photos clearly), West Lane 3 cottages, Frozen Mirror Lake + pier + bridge, Wishing Tree Sanctuary + live Wish Ceremony, Bonfire Camp, Aurora Overlook, and the open Village Map modal — **0 console errors, 0 page errors, clean unobstructed composition matching `public/assets/nest_village_map.jpg`**.
3. Verify smooth locomotion: holding any movement key walks calmly (`~1.9 m/s`) and transitions seamlessly into a smooth run (`~4.65 m/s`) after 3 seconds with zero animation popping.
