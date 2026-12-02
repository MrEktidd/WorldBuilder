# WorldBuilder — Alpha 0.1.42

A local-first planetary atlas for original worlds. The first milestone is a browser-native WebGL 2 globe, not a complete worldbuilding editor.

## Run
Serve the repository root with any static HTTP server, e.g. `python -m http.server 8080`, and open http://localhost:8080. No build step or API key is needed. For GitHub Pages select **Settings → Pages → Deploy from a branch → main / (root)**.

The bundled Damia overview is a low-resolution derived preview of the supplied FMG geography, not a replacement for the original. For a detailed 4096×2048 render cache, select the original **Full JSON** and **Rivers GeoJSON** together using Import world. Cells GeoJSON is supported as an alternative. Files are processed locally in a worker, not uploaded. The latest derived terrain cache is saved locally using IndexedDB when available. The .map and cartographic PNG are reference inputs, not parsed by this release.

## Architecture
- `src/geo.js`: spherical coordinate conversion, picking, sampling.
- `src/renderer.js`, `src/shader.js`: GPU surface visualization and original procedural material textures, atmosphere, clouds and illumination.
- `src/import-worker.js`: FMG/GeoJSON source conversion into a render cache. Original files remain authoritative and unchanged.
- `src/preview.js`: compact bootstrap world data.
- `src/surface-cache.js`: local derived terrain persistence.
- `src/theme.css`: shared tokens, shell, panels, controls.
- `src/main.js`: UI orchestration and camera interaction.

No third-party textures or satellite imagery are redistributed. The shader produces its own original noise-based texture detail, at zero asset cost. This is an approximation, not actual satellite photography. Relative FMG elevation is not physical height, the planet radius is not yet defined, and zoom does not yet stream higher-resolution terrain tiles or displace actual terrain geometry. Source longitude covers 352.7°; remaining longitude is ocean in the preview. The source's political and lore data is not imported into an editable database yet. Future milestones should add a versioned canonical world store, terrain editing, tile streaming, and geographically anchored articles/relationships rather than writing lore into the render cache.

## Checks
`node --test tests/geo.test.js` checks coordinate conventions and camera picking. Run `npm test` for coordinate and visual-field checks. Browser visual QA remains required.

## 0.1.1 terrain pass
The 4096×2048 import cache has four times as many samples as 0.1.0. Satellite materials blend decoded neighboring biome colors (not numeric IDs), coastlines use filtered land coverage, and world-space procedural detail is frequency-filtered against screen resolution. The lightweight bundled overview still lacks source-scale detail; import the full world once to use the detailed cache. Fine texture is illustrative, not new canonical geography. A quadtree and actual local terrain meshes are future work.

## 0.1.2 natural terrain
The source raster remains unchanged for inspection and analytical layers. The renderer builds independent land-weighted color and elevation mipmaps, samples them at geographically fixed scales, and uses stable spherical ridged noise and directional relief at increasingly fine frequencies. Coastline distortion is limited to sub-texel presentation detail. The existing imported cache is compatible; no reimport required. Full imports allow closer zoom. Detail is procedural and does not imply actual measured elevations or newly modeled geography. Local meshes, regional vector tile streaming, and actual watershed modeling remain future work.

## 0.1.3 terrain renderer
A worker aggregates the 4K source to compact 1024×512 land-weighted color and relief fields (4 MiB before mipmaps). The original 4K categorical raster remains available for map modes, water boundaries and inspection. A deterministic 64³ RGBA noise lookup (1 MiB) provides spatially stable, frequency-filtered ridges, vegetation variation, exposed rock and dunes. Broad slopes are baked; cloud and shoreline shading use the same inexpensive lookup. Adaptive rendering reduces resolution during camera motion, then restores it; High and Performance presets are available. Full resolution has a 3 million pixel safety cap. No terrain downloads occur during zoom. The overview is shown while a cached detailed world is prepared. The original cached source is compatible. These are synthetic material textures and shading, not geological simulation or physical terrain meshes; regional geometry, drainage and editable LOD tiles remain future work. Actual browser/GPU performance varies.

## 0.1.4 — Coastlines and local materials
The worker bakes a signed, capped distance-to-opposite-class field at source resolution. The transform is Euclidean in cylindrical raster coordinates, wraps at the dateline, and is not physical bathymetry. Ocean and lake gradients use that field; freshwater identity is normalized over water samples, and terrain shading fades out at the actual shore. No coast-mask echoes or displaced copies are used. Land classification and source pixels are unchanged. A land-weighted biome material field drives forest, arid, wetland and ice coverage; a deterministic 64³ procedural feature atlas supplies peak profiles, valleys and canopy clusters. All detailed bands stay fixed in world coordinates and fade when smaller than a screen pixel. The source cache is compatible, and the existing Adaptive/High/Performance presets remain. Additional full-source coast texture is 8 MiB at 4K, climate mipmaps about 2.7 MiB and feature volume 1 MiB. No external downloads during navigation. Deeper zoom is illustrative, not a physical terrain mesh, hydraulic erosion or individual measured trees. Full browser performance and visual QA remain required.

## 0.1.41 — Natural ridges and shore refinement
Mountain elevation no longer samples the cellular feature atlas; it uses broad, directionally warped continuous crests, nested spurs and drainage-like incision. Lowlands use softly rounded relief with restrained lighting. Forest crowns retain their own feature atlas. Satellite shore detail uses bounded, multiscale world-space offsets (under ~2.12 source texels per axis) only near the detailed coastline. Land coverage, lake classification and signed distance share the same sampling coordinates. No coastline echoes, additional texture objects, downloads or changes to the source/analytical map. The finest detail is synthetic, not a vector coastline or physically eroded terrain. At extreme magnification, the original source resolution remains a limitation. Existing cache and quality settings remain compatible.

The 64³ noise texture is now RGBA16F rather than RGBA8 (+1 MiB GPU memory) to prevent quantized interpolation from becoming a diagonal grid in slope lighting. Cellular crown lookup remains RGBA8. Existing caches are unchanged.

## 0.1.42 — Regional-to-local continuity and vector rivers
The 0.1.41 mountain relief and coastline reconstruction are retained. Local surface materials add bounded, footprint-filtered forest, meadow, marsh and rock variation over the same regional terrain. River imports now preserve geographic centerlines and discharge metadata in compact segment form; interpolation preserves original vertices and limits deviation to 0.34 source texels. A worker builds a sparse geographic bin index, with at most 128 records sampled per fragment; dense bins fall back to the old raster. Analytic segment distances render tapered channels, riverbank and lowland vegetation corridors, antialiased at zoom and blended with the orbital raster. Widths and bank materials are visual estimates, not physical hydraulic simulation. Existing caches still work, but import **only Rivers GeoJSON** once to add vectors to an existing detailed world. No additional network requests while navigating. The vector atlas memory depends on river density; the grid is 1 MiB, plus 32 bytes per indexed record. Existing source land/coasts and adaptive rendering are unchanged. No new tributaries are invented.

The river shader uses high-precision integer indexing, plus geographically stable variable bank widths and subtle shoal/sediment coloration. Tested against the supplied Damia river export: 2,726 rivers, 63,566 segments, 33 maximum records per occupied bin, zero overflowing bins, ~5.8 MiB combined river textures. Software OpenGL ES renders verified; real browser performance remains unmeasured.
