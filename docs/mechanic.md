# SYNAPSE interactive preview

Open `/#mechanic` on the local site. The preview is a guided, first-person illustration of two game rules. It has no account, score, achievement or feedback writes. The existing links and toolkit stay in the homepage.

## Run and verify

Use Node 22 as in the Pages workflow, with an npm installation.

```sh
npm ci
node --test test/mechanic.test.js
npm run build
npm run preview -- --host 127.0.0.1 --port 4174
```

The Vite base stays relative for GitHub Pages. Keep the `mechanic/` directory beside `index.html` when serving the built site. Editing the website requires no Unity installation or Unity project changes.

## Architecture

- `src/mechanic/preview.js` handles focus, motion preferences, visibility, loading and the interaction graph. The only reversible decision before escape is restoring size in the first room. Reset works during travel. The four progress marks represent objectives, not saved achievements.
- `sequence.js` maps action time to camera, boulder and portal parameters. PlayerBehaviour and Level 1 set shrink scale to 0.2, camera height offset during shrink to zero and vertical FOV to 75° standing and 50° small. The preview normalizes the 0.88 eye offset and 3.630946 scale by half for a 1.598 m standing eye and 0.320 m small eye. Rotation and travel follow a guided route. The 930 ms descent and 960 ms growth are web-specific easing.
- `scene.js` assembles the batched static scene and the movable mesh. The original `PrisonSpireC2Boulder` is a kinematic guided stone. This preview retains the normal-size requirement, adds rotation equal to travel distance divided by nominal radius, and finds the lowest rotated vertex for vertical contact. The stone moves about 2.96 m, with a nominal radius of 1.08 m. There is no free movement or physics engine.
- `renderer.js` and the two GLSL files draw opaque geometry and blended effects in two calls. The camera moves in the same geometry all the way to the gate. Point lighting, analytical shadows and projected stone grain avoid a shadow-map pass. Resolution is limited to 1.65 device pixel ratio and 1,240 pixels wide. Target rates are 60 Hz for motion and 20 Hz for idle ambience. Off-screen and hidden tabs pause. Reduced motion goes directly to each end pose.
- The renderer and model load near the section. If WebGL 2, a shader or a scene file fails, or a context is lost, the controls continue on five WebP stills. A missing still yields a text-only state. The fallback does not interpolate images.
- `audio.js` starts Web Audio only on explicit opt-in. The sound button and reset stop old sources. The preview is fully usable muted.

A small WebGL renderer retained continuous perspective and the game's own geometry without a Unity runtime or streamed video transitions. V3's angular layout and guided approach informed the design. Its geometry and stills are replaced. This is a purpose-built web scene, with adapted lighting and timing.

## Source record

All game paths below are relative to the supplied Unity project's `Assets/Game/Levels/`. The exports use project-specific meshes and materials. No marketplace environment pack, prefabs, project files, Unity editor data or credentials are bundled.

| Web asset | Source and adaptation |
| --- | --- |
| `prison.bin` | `PrisonSpire/Gameplay/CurvedCollapse/Giant guided boulder.asset`, `Caverns/R2/Pass5/Fractured aperture.asset`, `Fractured portal stone 64.asset` through `72.asset`, and `PrisonSpire/Gameplay/Torches/Wall wrought iron basket.asset`. Portal child rotations and positions are baked from the Level 2 scene. |
| `stone.webp` | Grain packed from the red channels of the project's `PrisonSpire/Gameplay/RuinedStone/` Wall, Paving and Dressed relief maps. Web lighting and tinting follow Ruined Stone and Weathered slate. |
| `dungeon.frag` and `dungeon.vert` | GLSL adaptation of `Caverns/R2/CavePortalVortex.shader`, Violet portal depth mist and rim colours, inward motes and mineral reflection. The preview adds cardinal diamond inlays, staged illumination and the boulder trigger. |
| `amulet.webp` | Original transparent foreground made with ImageGen from the supplied normal-form concept. The hand is a separate screen-space element. |
| `normal.webp`, `shrunk.webp`, `boulder.webp`, `grown.webp`, `portal.webp` | Rendered from this scene without the hand or interface. To regenerate, capture the canvas alone at each pose with reduced motion, then compress to WebP. |
| Remaining geometry and effects | New seeded stone courses, arch, bars, chains, cuff, rubble, ivy, roots, light spill, flame sprites, dust and fragments. |

Mesh records in `prison.bin` use little-endian 16-bit words, ordered as boulder, aperture, nine frame fragments, basket. Each begins with vertex and index counts, followed by signed XYZ triplets in 1/8192 units and triangle indices. Positions are deduplicated and normals rebuilt in the browser. The basket preserves submesh order for the iron, trim, coal and embers.

### Audio provenance

The Level 1 sources below were checked against the SHA-256 values and CC0 entries in `ThirdPartyNotices/Synapse-Level1-Audio/Audio_Manifest.csv`. Their folder is `PrisonSpire/Gameplay/Audio/`. The original player event map assigns the two size cues. All clips are transcoded for web use to mono MP3 at 32 kHz and 64 kbps.

| Output | Game file | Source |
| --- | --- | --- |
| shrink, grow | SFX/size_magic_01 and 02 | rubberduck, 80 CC0 RPG SFX |
| step, step2 | SFX/footstep_stone_01 and 03 | Kenney, Impact Sounds |
| roll | SFX/boulder_grind_loop | AntumDeluge, Scrapes |
| impact | SFX/stone_debris_01 | rubberduck, 80 CC0 RPG SFX |
| activate, cross | SFX/rune_pickup_01, SFX/magic_expire | rubberduck, 80 CC0 RPG SFX, repurposed for gate events |
| room | Ambience/amb_roomtone_loop | cinameng, rumble fx |
| fire | Ambience/sfx_torchfire_loop | PagDev, Fireplace Sound loop |
| rift | Caverns/R2/Pass5/Threshold hum.wav | Original SYNAPSE tone referenced by Level 2's portal AudioSource and listed in the Level 2 credits |

## Manual checks

1. Start with sound off. Shrink, restore, shrink again, then cross the passage. Confirm that only Grow is offered beyond it.
2. Grow, push, wait for the frame and vortex to awaken, then enter. Check that replay and Explore the game work. Repeat while muted and with sound enabled.
3. Try rapid clicks, reset during travel, keyboard-only navigation, reduced motion and an off-screen pause. Block a mesh request and check the still route.
4. Verify mobile portrait and landscape. On short landscape screens the controls sit next to the scene so both remain visible.
5. Use mocks or an isolated test environment for leaderboard, login and feedback writes. A push to main triggers Pages deployment. Keep review on the feature branch until publication is authorized.
