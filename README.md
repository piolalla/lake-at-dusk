# Lake at Dusk

![View across the lake at sunset](previews/Lake-HD.jpg)

Explore a lakeside village on foot or fly above the clouds. [Download the offline build](dist/index.html) or browse the [trail](previews/Trail-HD.jpg), [chalet](previews/Chalet-HD.jpg) and [cloud](previews/Clouds-HD.jpg) previews.

Open `dist/index.html` in desktop Chrome or Edge with hardware acceleration and WebGL 2 enabled. The single HTML file includes textures, shaders, code and synthesized ambient sounds. After downloading it you can play offline. For the best experience, use a dedicated graphics card. Initial setup generates and shades the terrain, trees and undergrowth before the first frame appears.

## Explore

Use the number keys above the letters to visit four viewpoints.

| Key | View | Starting mode |
| --- | --- | --- |
| 1 | Lake | Flight, facing the village |
| 2 | Trail | Walk uphill through the grove |
| 3 | Chalet | Walk past the garden gate |
| 4 | Clouds | Flight above the cloud bank |

Press F from the lake to land on the shore. Walk up to the junction, then turn left toward the garden or right to continue up the hillside. The exterior of each chalet is the boundary of exploration. Land or take off with F at any time. Use the speaker, help and fullscreen buttons in the upper right. Press Esc to release the pointer before clicking a button.

| Control | Action |
| --- | --- |
| Click or drag | Capture the pointer or look around |
| W A S D | Move |
| Shift | Move faster |
| Space / Left Ctrl | Ascend / descend in flight |
| F | Land and walk, or take off |
| R | Return to the opening view |
| H | Hide or show the interface |
| Esc | Release the pointer |

Height is relative to the lake. The village and nearby hills are explorable. The distant ridges are scenery. The main grove uses branching trunk meshes and textured shoots. Distant trees, fine grass and cloud banks use layered surfaces for performance. These can show their edges from some angles. The sunset direction, contact shadows and lighting on the scenery are fixed while leaves, waves and mist move. The terrain is an artistic interpretation of the reference photographs.

## Development

Use Node.js 22.12+ or 24. Run `npm ci`, then `npm run dev` to work locally. Append #1 through #4 to the page URL before loading to choose a starting viewpoint. Run `npm run build` for the single-file build. Run `npm test` to build and check controls and camera movement in headless Chromium. That test omits GPU draws for repeatable input timing. Use `node test.mjs 3 chalet 1440` for the separate render test. The arguments select viewpoint, output basename and width. Add a fourth argument `ui` to include the controls. Screenshots are saved in the system temporary folder. Set CHROMIUM to your Chromium executable if it is outside /usr/bin/chromium.

- main.ts handles the lake, terrain, lighting, buildings, controls and audio.
- vegetation.ts generates the branch meshes, grass, wildflowers, ferns, reeds and trail stones.
- village.ts adds flower boxes, timber, garden posts, masonry and lanterns.
- atmosphere.ts adds depth shading, light scattering and highlight compression.

## Credits

Three.js is distributed under the MIT license in THREE-LICENSE.txt. The photographic source maps and sky are [Poly Haven CC0 assets](https://polyhaven.com/license). Selected maps have been resized, recompressed or packed with their alpha channels. The geometry is generated in the project.

- [Sky panorama](https://polyhaven.com/a/belfast_sunset_puresky)
- [Meadow](https://polyhaven.com/a/leafy_grass), [grass ground](https://polyhaven.com/a/grass_ground), [forest floor](https://polyhaven.com/a/forest_leaves_03)
- [Gravel](https://polyhaven.com/a/gravel_road), [track](https://polyhaven.com/a/stony_dirt_path)
- [Timber](https://polyhaven.com/a/oak_wood_planks), [roof](https://polyhaven.com/a/roof_slates_02)
- [Stone](https://polyhaven.com/a/rock_face_03), [lichen](https://polyhaven.com/a/mossy_rock)
- [Bark](https://polyhaven.com/a/bark_brown_02), [leaves](https://polyhaven.com/a/tree_small_02), [fir shoots](https://polyhaven.com/a/fir_tree_01)
- [Grass tufts](https://polyhaven.com/a/grass_medium_01), [fronds](https://polyhaven.com/a/jacaranda_tree), [nettle](https://polyhaven.com/a/nettle_plant)
