# Alpine descent

## Spec and authority

The user approved the descent-study anchor frames and asked to begin implementation, then explicitly authorized committing the previous studio version and creating a new branch. Studio checkpoint: `ab2b65e`, `codex/studio-complete-polish`. Implementation: `codex/alpine-descent`.

Build one small, refined Himalayan massif in a dark opening; an anonymous red trekker leaves the ridge and becomes a tiny companion through white, readable project sections; a flowering meadow receives them at contact. Preserve truthful portfolio content and existing routes. Use Taste for composition and Scrollytelling for continuous scroll choreography. User-approved direction supersedes another skill-driven design approval cycle. No publication or paid generation.

## Global constraints

- Existing Next/React/Three/Lenis architecture; no replacement framework.
- Preserve older source/assets on checkpoint branch; only home presentation changes here.
- Real SRTM/GMTED terrain, licensed CC0 textures; original trekker. Record sources.
- One WebGL renderer, capped pixel ratio, invisible/hidden-tab suspension, deterministic scroll state, cleanup on unmount and graceful static fallback.
- All content server-rendered; keyboard links and hash navigation work without animation. Reduced motion removes pinned travel. Mobile composition gets its own framing.
- Chrome reviews use a dedicated verified Incognito context only.

## Tasks

### Task 1: Scene assets

Research helper owns `scripts/alpine/create-mountain.py`, mountain GLB and maps. Character helper owns `scripts/alpine/create-trekker.py` and trekker GLB/metadata. Background Blender only. Review material definition, silhouette, scale and small-size legibility. Keep native files/renders outside the repo. Expected: original/refined geometry, verified provenance, optimized delivery.

### Task 2: Scroll contract and renderer

Create a pure, bounded scroll-state function with tests for start/end, reverse travel, reduced motion and nonfinite inputs. Implement one lazy-loaded Three scene with mountain, trekker, snow and meadow. DOM remains authoritative for section positions; no cached document heights across resize. Expected: continuous reversible motion, no duplicated context or layout measurement on every frame.

### Task 3: Portfolio presentation

Replace the homepage's studio hero with an AlpineExperience wrapper and server-rendered work content. Use compact grotesk headings, cool white project area, vermilion accents, restrained motion and real screenshots. Preserve primary nav, notes, command palette, about data and case-study paths. Contact is an airy flower-field ending. Expected: useful portfolio even without JS/WebGL, visible identity and immediate Work shortcut.

### Task 4: Visual and functional review

Run lint/typecheck/build and meaningful motion tests. Inspect actual desktop/mobile renders at opening, fall, work and contact; refine assets/camera rather than accept placeholder geometry. Exercise forward/reverse scroll, anchors, project route, browser back, reduced motion, WebGL failure and small-screen overflow. One fresh whole-change review after integration; fix material findings. Expected: coherent local version with evidence and remaining limits stated plainly.

## Review focus

Async GLTF load after unmount; GPU resource disposal; WebGL loss; stale Lenis height after pinned-layout hydration; direct hashes and back navigation; canvas pointer interception; motion preference changes; sticky projects on short/mobile viewports; transparent backgrounds and scene ordering; inherited studio styles; truthful claims and source attribution.

## Progress

- Checkpoint saved; branch created; old lint/build passed.
- Ruling: implement the approved visual board directly rather than spend Superdesign credits on reproducing the superseded studio layout. User explicitly asked to start the chosen concept; the cost is relying on browser iteration for exact composition.
- Assets in progress in separate background Blender processes; no live Blender scene edits.
- Assets complete: original trekker 462 KB / 23,478 triangles; DEM-informed sculpted mountain 1.49 MB / 82,254 triangles with embedded PBR maps. Refined twice after visual review to remove the smooth skirt and create buttresses and gullies. Raw verified assets preserved in the external visualization folder.
- Home integrated: dark peak, reversible descent, white real project cards, experiments/about/notes, instanced flower landing, static posters. One renderer; no new dependencies.
- Fresh review caught and fixed: keyboard focus left in hidden hero, inaccessible short-landscape CTA, late GLTF success overwriting WebGL fallback. Also made reduced-motion landing static and suspended invisible/idle render work.
- Browser behavior suite passed 11 checks: keyboard focus, next Tab, Payflip route, browser back, deep hash, landscape CTA, live reduced motion, restore motion, no-JS content, delayed GLTF after context loss, fallback links. No runtime exceptions. Four deterministic scroll-state tests pass.
- Ruling: the mountain is an original sculpture informed by DEM data, not an exact reconstruction; the source resolution did not provide the visual clarity needed at hero scale. Credits state this explicitly.
- Final visual polish brings project headings into the end of the white transition, softens the mountain base, adds a captured meadow fallback and aligns the share-card colors with the new hero. Final build and captures follow these changes.
- Final production build passed with all 22 routes; lint, TypeScript and four motion tests passed. Desktop opening/descent/work/landing/reverse screenshots were inspected; no overflow, one canvas and no runtime exceptions. Review images live in the external `alpine-build/review` folder.
- Final 390×844 captures passed without overflow, runtime or shader errors. The 11-check behavior suite passed again against the final built source, including the overlapped project entrance and context-loss fallback. No merge, push or deployment; keep both branches and the existing worktree.
