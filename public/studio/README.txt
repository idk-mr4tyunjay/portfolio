ILLUSTRATED STUDIO / REALTIME ASSETS

scene.glb is the optimized visible Blender scene: 110,969 triangles,
16 material groups, EXT_meshopt_compression. Binary: 1,441,736 bytes.
The editable source and high-density rig are not shipped to the browser.

The original anonymous developer, workstation and camera are preserved.
The room adds an ivory wall, slate diagonal shade, recessed window and a
UV-mapped painted dusk skyline. The garment collar, floating seam marks,
overlapping hair geometry and chair rail intersections have been cleaned.

scene.json supplies linear RGB material colors, a light direction, 121
camera samples and the monitor's four world-space corners. Coordinates
use glTF / Three.js Y-up. Quaternions use x,y,z,w. Horizontal field of view
is in radians. Screen corners are top-left, top-right, bottom-right,
bottom-left when viewed through the authored camera.

StudioScene.tsx recreates toon materials and renders on progress/viewport
changes. Environment surfaces use unlit colors; environmentTexture uses
the imported emissiveMap as a MeshBasicMaterial color map. The skyline's
sRGB JPEG texture is embedded in the GLB and supplied separately for
inspection. Environment meshes must not receive character outlines.

Screen content is a separately replaceable 16:9 image at screen.png.
The screen texture uses standard glTF UVs (Three.js flipY = false).

The camera ends with the screen filling a 16:9 view. Portrait openings
use a closer crop and ease into the authored framing during the approach.
Use onScreenChange for the DOM handoff at every viewport aspect ratio.
poster.webp plus phone, compact-phone and tablet WebP variants provide matching
loading/error/reduced-motion fallbacks. They are captured from the composed
web scene at progress0, including the live sketch screen, and compressed as WebP.

Rebuild with scripts/studio/polish-export.py in Blender 5.2 or newer,
passing --source, --output and --editable paths after Blender's -- separator.
Use --review-output to place render checks outside the public assets.
It creates a separate polished editable master; the source is never changed.
The source .blend must be the approved original-studio-retro-environment.blend
with its packed skyline texture. It is kept in the visual design workspace.
The original styled crop is fitted to the head; its overlapping cap is omitted.

See ATTRIBUTION.txt for the adapted Snow character's CC BY 4.0 credit.
