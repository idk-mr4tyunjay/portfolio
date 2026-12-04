# Studio browser verification

Use Node22+. Start the portfolio production preview on port 3001 and launch a **dedicated Chrome Incognito window** with remote debugging on 9344 (do not use a personal browsing profile).

Run `node scripts/qa/studio.cjs`. The harness creates and verifies an explicit off-the-record browser context; it never attaches to an existing personal tab. It keeps rendering active while Codex is in front and waits for animation frames before reading scroll state.

Optional environment variables: `STUDIO_BROWSER_PORT`, `STUDIO_BASE_URL`, `STUDIO_QA_OUTPUT`. Screenshots and JSON are written under the system temporary directory by default.

Checks cover six viewport sizes, opening composition, drawing-buffer stability, forward/reverse scroll, exact work release, slow loading, reduced motion, WebGL context loss, and no-JavaScript access. Inspect the saved intermediate screenshots as well as assertions: measurements alone do not establish visual continuity.

Capture poster source PNGs with `node scripts/qa/capture-studio.cjs WIDTH HEIGHT NAME`, using 1440×900 desktop, 390×844 mobile, 320×620 compact mobile and 768×1024 tablet. The capture includes the actual opening sketch; compress to WebP for `public/studio/poster*.webp`. The Blender exporter intentionally writes its offline poster only to the review directory.

Run `node scripts/qa/navigation.cjs` to check the Work shortcut, Payflip route, direct About hash, and notebook links.

Run `STUDIO_BROWSER_PORT=9348 STUDIO_BASE_URL=http://localhost:3002 node scripts/qa/window.cjs`
for window motion: compares screenshots three seconds apart, requires visible
motion outside while the desk stays still, and checks rendering suspension after
the opening and the static reduced-motion fallback.
