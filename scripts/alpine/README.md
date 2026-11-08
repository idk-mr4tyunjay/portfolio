# Alpine assets

The home scene uses one lazy-loaded Three renderer. The trekker and mountain are GLB files with embedded materials; grass and flowers are instanced runtime geometry. Text, project links, screenshots, notes and contact remain ordinary server-rendered HTML.

The mountain is an original ridge sculpture informed by an Ama Dablam DEM crop, not an exact geographic reconstruction. Snow and rock use licensed Poly Haven maps, UV atlases, an OpenGL normal map and packed roughness. Lighting remains live. `KHR_mesh_quantization` is decoded natively by Three; retain the imported mesh-node scale.

## Source and authoring

The verified source pack and native `.blend` review files are preserved outside the shipped site in the session's `alpine-build` visualization folder. Source download checksums and terrain coordinates are in `source-assets/asset-report.json` and `source-assets/terrain-metadata.json`. Public credit links are in `public/alpine/ATTRIBUTION.txt`.

```sh
python3 scripts/alpine/create-mountain.py --sources /path/to/source-assets --build /path/to/mountain-build
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/alpine/create-trekker.py -- --review-dir /path/to/trekker-build
```

The terrain script needs NumPy and Pillow. All Blender runs are background processes; they do not change an open interactive scene. Downloaded source maps are intentionally kept outside the repository. The generated JPEG atlases accompany the authoring pipeline; the browser uses the embedded GLB copies.

## Review

Use a dedicated Chrome Incognito instance with remote debugging on 9346 and the local production preview on 3002. Never connect these scripts to personal browsing tabs.

```sh
node --test scripts/qa/alpine-motion.test.cjs
node scripts/qa/alpine.cjs 1440 900
node scripts/qa/alpine.cjs 390 844
node scripts/qa/alpine-behavior.cjs
```

The capture script checks scene readiness and overflow and saves opening/descent/work/landing/reverse screenshots. The behavior script exercises keyboard focus, project routes, browser back, deep links, short landscape, live motion settings, no JavaScript, and delayed assets after WebGL loss. Inspect the screenshots as well as the assertions; passing code checks does not establish visual quality.
