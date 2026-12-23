# WorldBuilder — Alpha 0.1.91

**[Open WorldBuilder in your browser](https://mrektidd.github.io/WorldBuilder/)**

A local-first worldbuilding studio for original worlds. Explore an Azgaar map as a WebGL globe and build a linked library of articles, places, entities, and events around it.

## Run
Serve the repository root with any static HTTP server, e.g. `python -m http.server 8080`, and open http://localhost:8080. No build step or API key is needed. For GitHub Pages select **Settings → Pages → Deploy from a branch → main / (root)**.

The project launcher opens first. **Create from Azgaar** accepts one Full JSON or Cells GeoJSON file. Select up to four companion GeoJSON files in the same file picker, one each for Rivers, Routes, Markers and Zones. **Explore Damia** creates a project from the bundled overview. The app processes files locally and stores projects in IndexedDB. Use **Import .world** to open a portable backup.

New Azgaar maps open **Map Settings → Planet → Geology → Ecology** before the atlas. Enter a radius or choose **Fit planet to map** to fit the imported geography while keeping mapped distances close to the imported scale and leaving open ocean at the poles. With **Keep map coverage**, changing radius changes distances without moving the map on the globe. The setup preview shows land coverage and area. The fitted geography carries through to both resource previews, the atlas, and exported backups; the original import is preserved. Existing worlds are not refitted. Backups of fitted worlds require WorldBuilder 0.1.86 or newer. Set Geology and Ecology independently, then choose **Open Map**. The loading screen shows actual atlas preparation stages and river-routing progress when available. The ecology step controls generated habitat potential for trees, plants, wildlife, freshwater fish and marine species. Open **Settings → Map Settings** on an existing map to opt into ecology or revise the seeds and rules. **Filters → Resources** shows the generated species layers and keeps imported deposits and painted strokes distinct. Click a resource category name to collapse it, or use its checkbox to show or hide all layers in that category. Strongest layer keeps the color of the highest-potential selected resource at each spot. Use Blend layers for a combined view, or inspect a spot to see individual resources.

The preview uses the current draft and selected resource or species. Rerolling either stage does not change the other; **Cancel** leaves the saved world untouched.

Existing worlds are not rerolled on upgrade. Each world keeps its selected rules, including in `.world` exports. These are map-authoring layers. There is no population or settlement simulation.


In an open world, choose **Import** beside Save to update its sources. Full JSON and Cells GeoJSON open an updated copy with your saved edits and any retained river source and map layers. The original project keeps its geography and checkpoints. Rivers GeoJSON updates the open world's guides.

### Optional usage stats

On the official GitHub Pages launch page, **Share usage stats** is on by default. Unless you opt out, WorldBuilder sends a launcher pageview, a count when a new Azgaar world finishes opening, and active-use milestones at 1, 5, 15 and 30 minutes to [Umami Cloud](https://docs.umami.is/docs/api/sending-stats). Active use counts focused, visible, online time within one minute of genuine input, once per milestone per page load. Hidden or idle tabs and offline time do not count. It does not send input details, project names, files, map content, project IDs, URL queries, or referrers. The provider receives normal connection information such as IP address and browser user agent. You can switch this off anytime on **Worlds**. WorldBuilder also honors Global Privacy Control. Offline or blocked requests are not retried and do not affect world creation.

## Routes, markers and zones

Open **Import → Choose Routes GeoJSON, Choose Markers GeoJSON, or Choose Zones GeoJSON** to add these exports to an existing project, including the bundled overview. Use exports from the **same Azgaar map**. These files have no world identifier, so WorldBuilder cannot automatically detect a mismatch. You can remove individual files from the Import panel. Replacing a layer keeps names, notes, relationships and articles tied to its Azgaar IDs. Make a checkpoint first if you may want the old geometry back.

- **Routes** use the exported lines. Roads are solid, with different dashed styles for trails, sea, trade and air connections. Use the group selector in **Layers** to isolate a network. Matching Full JSON route records and cell links share the same IDs. If Roads and routes was disabled during world creation, the file is retained but the network stays inactive.
- **Markers** use geographic coordinates and supported Azgaar glyphs. Notes appear as text. Embedded pages and links do not load. These sites are distinct from hand-placed Studio locations.
- **Zones** support multiple parts, holes and overlapping areas. Azgaar hatch references use local colors and hatching. A zone does not change cell ownership or overwrite a drawn region.

Toggle each imported layer independently in **Layers**. Orbital views prioritize long routes and space out marker symbols. Zoom in for short paths, icons and names. Zone shading fades before 3D terrain, where outlines, routes and markers use the terrain camera and the same approximate elevation as map picking. These are atlas overlays and do not carve roads into the terrain mesh.

Select a feature on the globe or choose **Route**, **Azgaar marker** or **Zone** in **World Data**. Search, filter, focus, rename, add notes or link an article. Length and area use the project's planetary radius. Inspect a cell to find markers and exported zone memberships. Full JSON supplies explicit cell-to-route links. Geometry is read-only and can be updated by reimporting the layer.

## Political and cultural editing

Expand **Civilization import options** in the library before choosing a map. The uninhabited preset disables imported civilization layers while retaining the original files. A world's Manage menu can also make an uninhabited copy.

Use **World Data → Civilization** or the globe's **Civilization** menu to create a nation, culture, religion, or province. A nation can have a capital and wiki article before claiming any territory. Use **Paint territory** to stage a land-cell assignment, transfer, erasure, restoration, or rural population density change. **Apply changes** commits the whole draft as one undoable edit. Political, cultural, religious, and provincial boundaries are independent. [Architecture, population semantics, and benchmark](docs/world-data.md)

## Worldbuilding studio

The globe stays open as you switch between **Atlas**, **Library**, **World Data**, and **History**. On desktop, the map toolbar stays in place as you resize the workspace. Drag a pane’s edge, use its expand control to fill the workspace, or double-click the edge to reset its width. **Settings → Appearance** keeps your chosen highlight colour local to the browser. Use **Open beside…** in an article to edit two different articles side by side. Article Undo affects that article; World Data Undo affects world changes. The map toolbar controls the view, overlays, and editing tools. Open **Settings** to change rendering options or article opacity. On portrait phones, workspace navigation sits below the globe. Select a theme legend’s heading to collapse or reopen it. Double-click the sidebar divider to reset its width.

Use **Ctrl/Command + K** to search across the world, then choose a category to narrow the results. In World Data tables, click any cell to select a row, or use the arrow keys on a name and press Enter. Esc clears the selection when a row name has focus. **Clear filters** keeps your current entity type and sort order.

- **Right-click the globe** for the radial actions. Create an article at the clicked coordinates, save a location, start drawing a region, inspect the source cell, create a settlement, or paint a resource. The ✦ button opens the same menu at the map center on touch devices. Shift+F10 opens it from the focused globe. Arrow keys move between actions and Esc returns to the previous ring.
- **Library** is a tree of articles. Use a blank parent to organize a subject or write an overview above its subarticles. Use **＋ Subarticle** in an article or the **+** at its Library row. Drag an article onto its new parent or use **Move article** to find the destination by name. Deleting a parent moves its immediate children up one level. Properties holds templates for new articles and cover, icon, and tag controls.
- **Writing** supports docked, floating, and focus views. Drag the left edge of a docked article to resize it. Type `@` at the start of a word to mention a page or world entity. Right-click a block, use **Insert**, or type `/` in an empty block for tables, galleries, or live world data.
- **World Data** has sortable, paginated tables for nations, settlements, cultures, and religions. Use the type selector, search, and filters to narrow results. Select a row to inspect it, focus the globe, edit its properties, or open its article. **Expand** makes room for more columns while keeping the globe open. The directory also includes provinces, river guides, resources, places, and custom entities.
- **Settlements** can be created from **Places → Create settlement** in the globe’s radial menu or **＋ Settlement** in World Data. The editor offers cell affiliations, accepts custom types and any valid site, and warns about water placement. Use **Choose on globe** to relocate a settlement. Its label position remains an independent map setting. Remove and restore settlements from World Data, or reset an imported settlement to its source values.
- **Cell inspection** is available through **Inspect cell** on the globe or **Tools → Inspect cells**. **Layers → Cell boundaries** displays nearby boundaries at close zoom. The **Themes** selector opens Political, Cultures, Religions, and Population density views where the source supports them. Thematic fills follow source cell polygons at local and regional zoom levels. Orbital views use a filtered raster.
- **Population** distinguishes source values, authored overrides, and calculated national totals. A nation can use imported rural population plus current settlement populations. Density views use spherical cell area and indicate whether their source counts settlements. The inspector’s **Article** tab and live population blocks read resolved data.
- **History** stores dated events and optional links to articles. Add a Timeline block to surface these events inside an article. **Ctrl or Command + K** searches across the world.
- Studio edits autosave and have session undo and redo. River editing and resource brush strokes have their existing controls. Camera position, open tabs, and panel settings are remembered locally per world. **Export .world** includes nested articles and images, places, entity overrides and relationships, and events. Worlds and backups from 0.1.82 convert folders into blank parent articles. Earlier archives without Studio open with an empty library. Projects from 0.1.83 keep existing overrides and build a cell cache from the retained source on first open. Article counts and nesting depth have no fixed app limit. Local storage follows the browser’s quota and portable backups follow the archive size limit. **Settings → Portable backup size** reports the expanded archive size and remaining capacity.

## Architecture
- `src/geo.js`: spherical coordinate conversion, picking, sampling.
- `src/renderer.js`, `src/shader.js`: GPU surface visualization and original procedural material textures, atmosphere, clouds and illumination.
- `src/import-worker.js`: FMG and GeoJSON import worker for the rendering cache and queryable source cells.
- `src/world/` and `src/world-entities.js`: compact cell storage, spatial picking, thematic rendering, and entity resolution. [World data notes](docs/world-data.md)
- `src/preview.js`: compact bootstrap world data.
- `src/projects/`: project schemas, IndexedDB library, migration, autosave, checkpoints and portable archives.
- `src/surface-cache.js`: reader for the previous single-world storage.
- `src/theme.css` and `src/studio/studio.css`: shared styles, workspace shell, panels and controls.
- `src/studio/`: world library, article editor, radial actions, authored entities, map overlays and workspace layout.
- `src/main.js`: UI orchestration and camera interaction.

Satellite and 3D terrain share procedural textures and optional CC0 ground-material photographs. This is an approximation, not actual satellite photography. Relative FMG elevation is not physical height, the planet radius is not yet defined, and zoom uses local mesh displacement over the loaded surface without streaming higher-resolution tiles. Source longitude covers 352.7°; remaining longitude is ocean in the preview. Terrain editing and tile streaming are future milestones.

## States and burgs

Import Azgaar **Full JSON** to see state borders, state names, and burgs in orbit through regional zoom. Capitals and major settlements appear first. Zoom in to see smaller burgs. Click a state or burg to inspect it, or use **Find a state or burg** in the sidebar to center the map on a result. Toggle **Borders**, **Labels**, and **Azgaar state colors** independently under **Layers**.

Click a label to highlight it, then drag the text to its new position on the globe. **Reset label position** in the inspector restores the default placement. Positions are saved locally per world. Label dragging only affects text. Use **Edit settlement → Choose on globe** to move a settlement marker. Territorial boundaries and original Azgaar files preserve their source coordinates.

Azgaar records are saved locally alongside the terrain cache in a separate IndexedDB store. Reimport Full JSON to add politics to an older cache or the bundled overview. You can still import Rivers GeoJSON on its own for the active world.

Map labels use [Spectral](https://github.com/productiontype/Spectral) by Production Type. The [bundled font files](https://www.npmjs.com/package/@fontsource/spectral/v/5.2.8) are served with the atlas under the [SIL Open Font License](assets/fonts/Spectral-OFL.txt).

## Checks
Run `npm test` for geography, world data, migration, archive, and rendering checks. For the Chromium workflow suite, install the Playwright version used by CI with `npm install --no-save --package-lock=false playwright@1.56.1`, start the static server, and run `node tests/browser-smoke.mjs`. Set `WORLDBUILDER_TEST_URL` for a different server address or `WORLDBUILDER_CHROMIUM` for a local Chromium executable.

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

## 0.1.43 — Editable hydrography
River editing is a separate layer. Import the original Rivers GeoJSON once on older caches (0.1.42 retained segments, not original control points). The river button opens a docked editor: select by clicking the map or by name/ID, focus, drag nodes, insert nodes, remove nodes, extend or create a river from source to mouth, rename, change width from 0.25–4×, delete, apply/cancel, undo/redo (15 in-session snapshots), and export committed rivers as GeoJSON. Drag empty space to orbit in Select mode; Alt+drag orbits even while drawing or inserting. The live draft is an overlay; Apply rebuilds only the river atlas and raster in a worker, preserving all three terrain channels and the coast field. Changes are saved to the existing IndexedDB cache; export is a portable backup. Reimporting can replace edits and asks for confirmation. Imported metadata is retained, but source/mouth cell IDs, basin and parent IDs are not recomputed when paths change. Width remains relative to estimated discharge width. Uphill node warnings use the coarse source elevation only; no automatic drainage, terrain carving, lake creation or linked junction editing. Browser interaction QA is required.

The selected route is previewed at its estimated width (clamped for editing legibility). Map selection uses the smoothed centerline, not just the straight source chords. Exported empty river collections can be reimported. Import and river edits are mutually exclusive.

## 0.1.5 — 3D terrain explorer
The mountain icon opens a dedicated, close-range perspective view on the existing planet. A curved, indexed, depth-tested mesh is displaced from the same broad elevation, coastline and ridge functions as the atlas. Mesh samples concentrate near the camera; three bounded grid sizes (112/144/224) avoid streaming or unbounded geometry. Tilt and heading controls, right/Shift drag, pan, zoom, atmospheric distance haze, interpolated surface normals, directional lighting and water Fresnel are provided. The orbit renderer and river editing remain separate and unchanged; opening the editor exits 3D. Lake level estimates are baked in the existing worker, from the surrounding land elevation, with a flat level for connected water regions. Source caches remain compatible; no reimport. Three bundled CC0 photographic diffuse materials load asynchronously once when entering 3D, with a fallback and toggle (see docs/materials.md). They add about 3.6 MB of initial local asset traffic and about 1 MiB of mipmapped GPU memory; no third-party host requests. No terrain or material requests occur during navigation. This is an initial visual 3D renderer: heights are illustrative, lakes are estimated, river paths are painted over terrain rather than carved into it, clouds are not rendered in 3D, source cell picking is orbital-only, and there are no cast terrain shadows or editable regional tile meshes yet. The explicit mode transition avoids destabilizing the existing atlas. GPU performance and visual fidelity require real browser QA.

Camera safety maintains clearance above the maximum illustrative relief. Lake heights and target elevation are interpolated for smoother navigation. The 3D surface uses continuous sampled normals rather than flat triangle shading. The initial close-range focus is centered on the current longitude/latitude; changing the view mode is explicit, not an automatic mesh handoff.

For manual GPU validation, serve the repository over HTTP and visit `tests/terrain-webgl.html`. This browser smoke test compiles the actual shader programs, builds a synthetic mountainous world with a lake, exercises tilted mesh rendering and switches back to the atlas. The ordinary `npm test` suite covers mathematical and data behavior without a GPU.


## 0.1.51 — Continuous globe-to-terrain zoom

In Satellite view, scroll or use the zoom controls to descend into 3D terrain. The camera tilts automatically and maintains the current geographic focus. A progress bar appears while the 3D renderer initializes on the first descent of the session. Zoom out to level the camera and return to the orbital atlas. The mountain icon opens terrain settings while exploring in 3D. The bundled Damia overview supports the transition, and an FMG Full JSON import brings in source-resolution elevation.

Drag the terrain to pan along the current camera heading. Pull down to move forward and drag right to move the camera left. Right-drag or Shift-drag adjusts tilt and heading. Elevation and Biomes views, source inspection, and river editing use the orbital atlas.

The terrain mesh now blends source-resolution heights with the broad relief field, increases vertical relief for high elevations, and checks clearance near the camera. Source elevation values, lake levels, and saved imports are compatible with this release. Terrain heights remain illustrative.


## 0.1.52 — Terrain materials and lighting

The satellite atlas and 3D renderer share a new set of terrain materials. Forests break into stands, crowns and clearings. Dry regions show dune trains and ripples, exposed slopes show strata and scree, and snow collects in sheltered gullies. The coast has textured shallows, broken surf and finer water reflections. In 3D, warmer sunlight and cooler shadows make slope direction easier to read, while distance haze separates foreground terrain from the horizon.

The same bundled photographs add detail from regional zoom through close 3D. The renderer blends coarse and fine samples into the biome palette and filters the detail as the camera moves. The **Photographic materials** switch is now in the sidebar under graphics quality. Photographs load on demand from the same site as the atlas, with procedural materials available throughout. Existing imported worlds remain compatible.

## 0.1.6 — Landscape rendering

Zoom into Satellite view for the 3D landscape. Mountains are about 28% taller at the same source elevation. The terrain casts shadows from the directional sun, with ambient occlusion in creases and under canopy. Moving clouds cast their own shadows, and low ground picks up more distance fog. Switch on **Planetary day and night** to place the sun by longitude and latitude and move the terminator across the globe and the terrain.

Nearby forests use deterministic geographic chunks and instanced crowns. Deciduous and conifer shapes follow the imported biome, and the terrain texture carries the forest at longer distances. Coastal cliffs use the imported shoreline. Ocean and lake colors use shoreline distance and available relative water depths, with animated waves, foam and sky reflections. Imported river vectors crossing steep terrain can show downhill waterfall sheets and rapids. Snow uses elevation and Azgaar temperature where present, with a latitude and biome fallback. Dunes, salt crust, rock strata and erosion are procedural render details.

The sidebar’s **Environment** section controls shadows, occlusion, close trees, water animation, fog, landforms and day/night. Clouds, atmosphere, sunlight and the photographic materials each have their own switch. In 3D, open the mountain panel and choose **Regional geology** to place a granite, sandstone, basalt or limestone material zone around the view center. Zones are saved locally for that map.

Adaptive and Performance modes reduce the mesh or tree budget during navigation. Weather redraws are capped and reuse the terrain shadow map and tree anchors when the camera is still. Performance mode and the operating system’s reduced-motion setting pause weather animation. Relief, water depths, forests, geology, and river effects are visual interpretations. The imported land and water boundaries, biome IDs, elevation values, and river routes remain authoritative.

## 0.1.61 — Forest canopy and sculpted relief

Forests render as connected stands with clearings and a treeline. Canopy thickness is part of the surface mesh and close views show crown texture across each stand. The **Forest canopy** switch is in **Environment**.

The 3D heightfield follows smoothed source elevations, with procedural folds, spurs, gullies and low hills. Steeper coastal slopes form rock faces. Two new CC0 photographic layers add detail to cliff faces and alpine snow. Rock texture follows the orientation of the slope, and snow reaches farther into sheltered channels. The rendered landscape can differ from the source cells. The Elevation and Biomes views, inspector, and river editor still use the imported geography.

## 0.1.62 — Terrain from measured relief

Satellite and 3D now share an elevation detail atlas derived from USGS digital elevation models. Source elevations place broad mountain belts and lowlands. The atlas adds ridges, foothills and drainage shapes within them. The mesh filters fine elevation at distance, and the orbital view shades broad slopes without contour color bands. The atlas is visual detail for fictional worlds, with the source elevations still available through the map inspector.

Aerial conifer and broadleaf canopy photographs add close detail to procedural forest stands. The forest mask follows biomes, slopes and elevation. Clearings and treelines change across a region. Observed weather fronts from NASA’s Blue Marble form the cloud coverage. From orbit the cloud map shows coherent fronts and bands. In 3D it drives a drifting cloud volume with depth, sunlight filtering, and ground shadows. The number of volume samples drops during navigation and in Performance mode.

The [material credits](docs/materials.md) list data sources and the recipe for regenerating the elevation atlas.

## 0.1.63 — Stable terrain and moving weather

The 3D mesh and its shadow map share a geographic anchor and keep the same resolution throughout a drag. Adaptive rendering still reduces the screen resolution while moving. The patch recenters as you explore farther or change zoom significantly.

Cloud fronts drift across the planet at latitude-dependent speeds. Gentle changes to the margins and volume give the fronts movement over time, and the cloud shadows follow that same weather. Performance mode and reduced motion freeze the weather at its current position.

## 0.1.64 — Planetary scale
Full JSON imports retain distance scale, geographic extent, height exponent and map identity. Radius is inferred from north–south angular span, with longitude as a fallback and discrepancy check. The Damia overview has known metadata; older caches and standalone cell GeoJSON use an explicitly labelled Earth-size fallback until radius is set or Full JSON reimported. Planet settings persist per map in local storage. Source land elevation uses (height−18)^exponent metres; water elevation and fine synthetic detail are not source measurements. Original cinematic terrain is default; optional physical-scale relief uses source-scaled amplitude and the same procedural mesh, with 1–20× vertical exaggeration. This is not exact physical DEM geometry. Altitude is radial above the reference sphere; rendered clearance is estimated. The orbit scale bar is measured across 100 central CSS pixels, not a uniform global scale. Orbit measurement supports shortest great-circle routes and simple polygon areas (smaller region) plus endpoint source elevation difference. Measurements are session-only. No finer source raster or regional streaming is introduced. Existing terrain, river caches and editor are preserved. Browser GPU QA is required.

## 0.1.64.1 — Draggable scale ruler
A fixed-screen-span ruler docks in the lower right and recalibrates as the camera zooms. Click/touch and drag it over the planet to measure the great-circle span between the endpoints. Release or cancel to return to its dock. Scroll while holding the ruler (or use left/right arrow keys) to rotate it. While docked, the scale is calibrated at the viewport centre; while dragged, the actual endpoint rays are used. The 3D ruler estimates intersections with the rendered relief using the CPU height sampler, not exact GPU depth, and displays an approximation. It reports spherical surface distance, not a terrain-following walking route. Both endpoints must intersect the visible surface; sky/off-globe endpoints show no distance. Metric/imperial settings and radius overrides are respected.

## 0.1.65 — Local landscape LOD
Regional and orbital rendering remain unchanged. Below the local transition, nested tangent-space mesh rings concentrate geometry around the geographic focus. Adjacent rings share stitched edges and the same displacement function; grid buffers are reused across the world. Core spacing and quality are bounded; no network streaming or full-planet high-resolution allocation. Full JSON imports retain the Azgaar seed; existing caches use their world identity, and the Damia overview has its original seed. Physically scaled procedural hills, gullies, rock grain, close photographic materials and water ripples fade in locally. A GPU height probe evaluates the same displacement for camera clearance, with a regional fallback if unavailable. Detailed imports permit a requested minimum camera range of about 150 m (subject to safety and planet size), not guaranteed ground-level altitude. Local ruler readings are approximate. Toggle Terrain diagnostics under Rendering for mesh level count, core spacing, triangles, seed and frame interval. Existing material credits apply; no new external assets or downloads are required. Generated local geography is illustrative; no canonical terrain edits or persisted regional tiles yet. Browser GPU visual QA remains required.

At close range, deterministic seeded geographic candidates render conifer and broadleaf crossed foliage cards only in suitable forest biomes, excluding water and estimated river channels. This is an illustrative vegetation layer, not individual modeled trees or a forest simulation. Auto/High cap candidate counts, Performance skips the cards; distant canopy materials remain. If the tree shader cannot initialize, the terrain remains usable.

The bundled preview also supports local exploration with a conservative 500 m requested minimum and visibly synthetic source detail. Reimport the original Full JSON for the best geographic fidelity. The browser smoke test now exercises local LOD, close camera movement, vegetation and return to orbit.

## 0.1.65.1 — Orbital background and reliable browser validation
Rendering → Orbital background supports WebP, PNG, JPEG and AVIF images up to 25 MB. Images are stored locally in IndexedDB, downscaled only if larger than 4096 pixels or the GPU limit, and cropped to cover the viewport without stretching. The image is fixed behind the globe, its atmosphere and clouds; terrain sky and geography are unchanged. Toggle the background to use procedural stars; Reset restores a bundled image if present, otherwise stars. To ship an image for every user, add `assets/orbit-background.webp` to the repository. The browser smoke runner now waits for an explicit PASS/FAIL using Playwright with installed Chrome, rather than dumping the DOM after virtual time; tests exercise the background texture and toggle.

## 0.1.66 — Living Landscapes
Original procedural tree geometry, geographic forest tiles, independent vegetation LOD and expanded viewing tilt. See rendering controls for forest quality, density and lighting. Detailed imports allow a requested 45 m minimum range, subject to clearance; viewing tilt extends to 175° while eye orbit remains capped at 68°.

The forest engine generates bounded latitude-band tiles from source biomes and a stable world seed; batched GPU placement evaluates the same displacement as terrain, filters waterways and caches the result. Three real mesh levels per species, two variants, shrubs, rocks and logs are instanced with bounded counts. Near forests use a focused terrain/vegetation depth shadow map and leaf backlighting, with optional wind and photographed material detail. A regional canopy remains at distance; cards are a fallback on unsupported hardware. Geometry is original procedural art, not downloaded high-poly models. Ground placement approximates mesh interpolation; performance and art quality still require real hardware feedback.

Close trees include irregular foliage sprays with cutout detail, and nearby ground blends toward moss/leaf litter instead of retaining a distant overhead canopy texture. Stationary forest batches are reused, and tile generation proceeds even when other animated effects are disabled. Browser validation now checks that actual mesh instances affect rendered pixels and saves a synthetic close-forest preview.

The optional high-quality mesh pack is now bundled (36 meshes; 1.7 MB compressed), baked offline from Daniel Greenheck's MIT-licensed EZ-Tree pinned revision dcf309bd86bd521083d9c70f01f2de45fdc7c457. The runtime uses our native WebGL instancing, original needle/leaf opacity masks and existing photos. A validated binary loader, procedural fallback and explicit triangle caps bound memory and render work. License notice: assets/vegetation/EZ-TREE-LICENSE.txt. Rebuild via scripts/bake-forest.mjs and the development-only bake workflow.

Final visual pass: fuller leaf masks and a denser shared-skeleton bake, individual fern fronds and grass blades at close range, and day/night-aware tree lighting. The camera can look almost vertically up (175° from nadir) without shifting its eye beyond the original safe orbit cap. Forest diagnostics expose actual instance and triangle counts. The offline bake workflow is limited to the development branch; the published runtime requires no external asset service.

## 0.1.67 — Forest LOD and flowing rivers

Local terrain blends detailed foreground trees into simpler crowns and distant stands. The forest retains a bounded triangle budget while extending across the visible landscape.

Zoom into Satellite terrain on a world with imported vector rivers to see shaped banks, gravel shallows, and current flowing along the source-to-mouth path. Channel geometry fades with terrain resolution, and distant views use the existing atlas river layer. **Animated water** controls the current and reduced-motion mode freezes it. Channel depth, stage, and flow speed are rendering estimates derived from the imported centerlines and terrain.

## 0.1.68 — River animation

**Animated water** keeps the current moving in Performance mode at a reduced frame rate. Broader downstream detail carries motion into wider 3D views. Reduced-motion preferences still pause the effect.

## 0.1.69 — Terrain-driven drainage

Imported river guides are rerouted in a worker over terrain sampled with the landscape shader. The search favors low passes and keeps each routed channel’s water elevation level or downhill through confluences. Closed basins on the route fill to a spill point and use the atlas’s irregular shorelines, freshwater shallows, and reflections. These lakes follow the sampled terrain and scale with the view.

The River Editor works with the original guide nodes. Routes and lakes rebuild when opening an imported world or applying guide edits. Sampling spacing varies with the size of each river’s catchment. On browsers without offscreen WebGL, routing uses the regional terrain estimate.

## 0.1.72 — Resource atlas

Select **Resources** in Surface for a muted, cloud-free globe with political borders and labels (state fills are suppressed in this mode). Choose natural resources; brighter areas indicate higher relative synthetic potential, and overlaps blend. The inspector reports selected fields on a 0–100 relative scale, not physical reserves. Related minerals share seeded simplified regional provinces, weighted by elevation, biome and land/water classification. This is fictional regional potential, not tectonic modeling. Different source resolutions may change fields.

Full JSON imports preserve original goods definitions and assigned cell centers, including custom goods and unknown IDs. Filters under **Original Azgaar deposits** start unchecked whenever you open a world. Enable a filter to show that good’s source cell locations as outlined dots. Disable Generated potential for a source-only view. Older terrain caches remain usable; reimport Full JSON to recover goods. Goods are saved in a separate IndexedDB store. Generated fields are lazy 512×256 rasters, combined into one texture; neither changes terrain or politics. Resource view stays orbital. Extraction sites, editing, depletion and full economic production/trade are outside this milestone.

## 0.1.73 — Distinct resource distributions

Generated deposits use resource-specific positions, sizes and outlines. Related minerals still favor some of the same broad geological regions. Patch sizes use the imported planet radius in kilometres, including Damia’s roughly 8,032 km radius. Rubies, sapphires, amethyst and opal have separate layers. The catalogue adds nickel, zinc, lead, bauxite, natural gas, gypsum, phosphate and obsidian.

Fish have a light presence across mapped waters. Productive shelves and lakes are stronger. Forest biomes and local variation shape timber, while lowlands, wetlands, and rivers enrich widespread clay. The atlas shows relative potential and keeps original Azgaar deposit markers in their own layer. Generated fields are built on demand in a worker at 1024 × 512. Separate land and water masks keep the translucent overlays aligned with the rendered shoreline.

## 0.1.74 — Resource painter

In Resources, choose the brush next to a resource. Click the globe for an irregular patch or drag to paint a continuous stroke. Zoom in for smaller patches. Paint fades at the edges, and additional passes build up the color. Alt-drag to orbit while painting, and press Escape to leave brush mode. Undo paint stroke removes the last stroke. Paint is saved locally for each world and follows the resource filters, independently of generated potential.

## 0.1.75 — Mobile zoom

Pinch with two fingers on the globe to zoom in or out. One finger still drags the globe or taps to inspect. Starting a pinch cancels any in-progress edit gesture so it cannot commit a mark or move a label.

## 0.1.76 — World project management

The launcher supports independent worlds, editable names and descriptions, automatic atlas thumbnails, duplication, archival, deletion and portable backup. Changes to planet settings, river guides, geology, label placement and resource paint autosave after completed edits. Save or Ctrl/Command+S commits pending changes. Manage → Checkpoints keeps up to five named snapshots of authored work, plus recovery points from autosave and the last restore. Restoring remains available when all five named slots are in use. Copies and checkpoints share immutable foundations in IndexedDB.

### Project storage and portable archives

A project has a versioned manifest, a foundation and independently saved authored modules. For new Azgaar imports the foundation contains the original Full JSON, including topology, and any original Rivers GeoJSON. The optional map layer files live in a separate project row, so copies can update them independently. A worker rebuilds the runtime geometry from those files on open. The map raster is a replaceable cache. The bundled overview and migrated old caches use a raster foundation, since the old cache could not reconstruct the original topology. The app leaves the old storage intact and migrates the latest detailed save and any independently recoverable overview edits. If you have the original Azgaar export, Manage → Copy with original source makes a separate project with its topology and the recovered edits. The committed world records keep their resource generation version.

A `.world` file is a compressed ZIP. It carries the manifest, foundation, attached GeoJSON layers, planetary settings, edited rivers, paint, label positions, geology, authored studio data, and thumbnail. Derived rendering textures and the local checkpoint history stay outside the portable file. The archive worker checks structure, size, checksums, and format versions. An imported file gets a fresh local project ID after its foundation is validated. The current limits are 384 MiB per file and 640 MiB for the expanded archive. Creating a project from Azgaar limits the combined source files to 576 MiB, leaving room for authored edits. Browser storage availability varies and an exported copy is a portable backup. After the app shell caches over HTTPS or localhost, you can reopen the library and export projects offline.

The archive uses [fflate 0.8.2](https://github.com/101arrowz/fflate/tree/v0.8.2) for offline ZIP compression and decompression, distributed with its [MIT license](src/vendor/fflate-LICENSE.txt).

## 0.1.77 — Generative Rules

Open **Resources → Filters → Generative Rules** to adjust frequency, size and richness. Under **Advanced**, choose an individual resource and enable custom rules to override the world defaults. **Regeneration mode** lets you apply rules and keep your paint, reroll locations and keep your paint, or reroll locations and clear every painted stroke. Original Azgaar deposits are kept in every mode. **Regenerate resources** opens a confirmation before replacing generated fields or clearing paint. **Load previous rules** restores generation settings during the same atlas session. Applied rules and layout seeds save with the project and travel in its `.world` archive.

Fish potential blends the ocean depth input across neighboring cells into broad shelf gradients. Lake potential and shoreline masking continue to follow the imported geography.

## 0.1.78 — World inspector

In the atlas, select a nation or visible settlement to open the inspector. Hover over territory for its name. Selection works on Satellite, Elevation, Biomes and Resources, including when the general border overlay is off. Click the 3D terrain to inspect the nation at the estimated surface location. Selection keeps the current camera view. **Focus on globe** frames the entity, and **Esc** closes the inspector.

Nation overviews link to their capitals and a searchable settlement list. Settlement overviews link to their nations and show available imported population, characteristics and affiliations. The back button returns to the previous entity and restores its tab and filters. The inspector can be collapsed, resized on desktop and scrolled independently. Mobile layouts dock it beneath the map.

The inspector uses stable Azgaar entity IDs. Population uses the source scaling factors when available, and settlement geography comes from the surface. Older project caches may lack population settings or named affiliations. Overview includes estimated territory area and population density when population is available. Geography adds land-area-weighted biomes, elevation range, sea access, and links to states that share a land border. Estimates use the atlas grid and respond to changes in planet radius and display units. Unmapped areas can appear as ocean. Population breakdowns, economic analytics, and authored lore are future milestones.

The **Resources** tab reports original Azgaar sites, intersecting manual paint strokes, and generated land potential within the selected state's mapped territory. Generated percentages estimate the share of owned land with potential around 10/100 or higher. Resource rows enable the corresponding map layer while keeping the state selected.
