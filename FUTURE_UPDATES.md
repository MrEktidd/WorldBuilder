# Future updates

A living backlog for WorldBuilder, informed by community feedback and playtesting. Items are proposals, not committed releases or timelines. WorldBuilder remains a local-first worldbuilding and map-authoring tool; simulation and gameplay belong in World Sim.

## New-user onboarding

- [ ] **Don't have a world? Make one!** Add a clearly visible action on the WorldBuilder launcher linking to [Azgaar's Fantasy Map Generator](https://azgaar.github.io/Fantasy-Map-Generator/).
- Explain the quick workflow: create a map in Azgaar, export Full JSON (or Cells GeoJSON, with optional matching companion layers), return to WorldBuilder, and select **Create from Azgaar**.
- Make **Explore Damia** an obvious alternative for someone who wants to try WorldBuilder without their own map.
- Keep existing projects and import actions prominent. Check that the flow works on desktop and mobile without taking the user away from unsaved work.

## CSV data export

- [ ] Add human-readable CSV exports to World Data and relevant inspectors:
  - Entire world (export each relevant entity type as a separate CSV, optionally bundled).
  - Individual nation (nation summary and associated settlements/other relevant records).
  - Individual settlement (current settlement record and optionally associated data).
- Read the same resolved data used by World Data/inspectors: authored changes and current names take precedence over imported originals. Make export scope and included fields explicit.
- Design a reusable, data-driven export registry with stable IDs and clear column headers/units; avoid separate implementations per entity.
- Generate downloads locally; respect source/override semantics, properly escape CSV values and protect spreadsheet users against formula injection. Test commas, quotation marks, newlines, Unicode, deleted entities, and empty selections.

## Polar geography and map fitting

- [ ] Investigate community-reported difficulty importing landmasses that extend to the geographic poles (e.g. Antarctica-like continents). Existing **Fit planet to map** leaves ocean buffers at the poles to avoid extreme distortion; that is useful for many worlds but not every map.
- Provide an explicit, previewable fit mode or adjustable polar coverage setting that allows land to reach the poles when desired while retaining the existing ocean-buffer fit as the default.
- Preserve imported source geometry and coordinate alignment for settlements, rivers, routes, markers, zones, resources and authored locations. Use the same geographic transform for previews and the final globe.
- Test full-pole, partial-polar, ordinary continent and seam-crossing maps; inspect globe rendering, picking and close-zoom distortion. Existing projects must not be silently refitted or altered.
- Document tradeoffs where a planar map cannot fit a sphere without distortion.

## Backlog workflow

Record new community requests here, clarify desired outcomes, then group related work into a release plan. Prefer reusable UI and data-driven systems, with desktop-first usability, performance, and save compatibility. Mark items complete only when implementation and relevant tests are verified.
