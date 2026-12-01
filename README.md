# WorldBuilder — Alpha 0.1.0

A local-first planetary atlas for original worlds. The first milestone is a browser-native WebGL 2 globe, not a complete worldbuilding editor.

## Run
Serve the repository root with any static HTTP server, e.g. `python -m http.server 8080`, and open http://localhost:8080. No build step or API key is needed. For GitHub Pages select **Settings → Pages → Deploy from a branch → main / (root)**.

The bundled Damia overview is a low-resolution derived preview of the supplied FMG geography, not a replacement for the original. For a detailed 2048×1024 render cache, select the original **Full JSON** and **Rivers GeoJSON** together using Import world. Cells GeoJSON is supported as an alternative. Files are processed locally in a worker, not uploaded or persisted. The .map and cartographic PNG are reference inputs, not parsed by this release.

## Architecture
- `src/geo.js`: spherical coordinate conversion, picking, sampling.
- `src/renderer.js`, `src/shader.js`: GPU surface visualization and original procedural material textures, atmosphere, clouds and illumination.
- `src/import-worker.js`: FMG/GeoJSON source conversion into a render cache. Original files remain authoritative and unchanged.
- `src/preview.js`: compact bootstrap world data.
- `src/theme.css`: shared tokens, shell, panels, controls.
- `src/main.js`: UI orchestration and camera interaction.

No third-party textures or satellite imagery are redistributed. The shader produces its own original noise-based texture detail, at zero asset cost. This is an approximation, not actual satellite photography. Relative FMG elevation is not physical height, the planet radius is not yet defined, and zoom does not yet stream higher-resolution terrain tiles or displace actual terrain geometry. Source longitude covers 352.7°; remaining longitude is ocean in the preview. The source's political and lore data is not imported into an editable database yet. Future milestones should add a versioned canonical world store, terrain editing, tile streaming, and geographically anchored articles/relationships rather than writing lore into the render cache.

## Checks
`node --test tests/geo.test.js` checks coordinate conventions and camera picking. Browser visual QA remains required.
