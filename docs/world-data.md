# World data in Alpha 0.1.84

## Data model and source support

The project stores the original files as its foundation. The import worker derives a terrain raster and a versioned cell cache from those files. The raster continues to serve the atlas terrain pipeline. The cell cache exposes source IDs, shared vertices, polygon and adjacency offsets, source columns, and a spatial index. The application derives area on the reference sphere from source polygons. Changing the planet radius changes physical areas and density.

Full JSON contains packed cells and a separate climate grid, with the packed cell’s `g` field identifying its climate sample. Available columns include elevation, biome, feature and river IDs, rural population, settlement and cultural affiliations, area in source units, suitability, development, prosperity, markets, goods, and route links. Fields vary with the exporter version. An absent numeric column or value is unknown. Affiliation ID zero is unassigned where the exporter uses that convention. Some IDs, including feature IDs, can validly start at zero. Precipitation is displayed in Azgaar’s source scale. [Azgaar Full JSON exporter](https://github.com/Azgaar/Fantasy-Map-Generator/blob/master/src/services/io/export-json.ts)

Cells GeoJSON provides polygon geometry, optional neighbors, numeric affiliations, and exported population. Azgaar’s exported GeoJSON population already includes urban population. The importer retains the counts and numeric references even when the file lacks named records or population scaling metadata. Exported elevation keeps its source units in the cell inspector. [Azgaar GIS export](https://github.com/Azgaar/Fantasy-Map-Generator/blob/master/docs/wiki/GIS-data-export.md)

Rivers GeoJSON continues to provide editable river guides. A raster-only or bundled world can use settlement editing. Cell inspection and the cultural, religious, and density layers require source cells. A recovered raster with political ownership can also use the Political view.

## Resolved entities

`WorldEntities` registers imported, authored, and calculated entries. Existing IDs such as `state:7` and `burg:12` stay valid. New settlements use `burg:wb-<uuid>`. The registry exposes the original record, an authored overlay, resolved properties, related entity IDs, and article IDs. A generic entity can use a custom type, and additional structured types can be registered independently of the article model.

Settlement position and label placement are stored independently. An authored settlement’s allegiance changes its nation listing without changing ownership of the surrounding cells. Imported settlements are hidden by a reversible removal record. An authored settlement can also be restored with its original ID. A capital change across existing settlements is one undoable transaction. When restoring a removed capital to a nation that already has one, the existing capital keeps its assignment and the restore action reports that choice.

Imported national totals use Azgaar’s rural population multiplier and its separate urbanization multiplier. Authored national totals remain fixed. When a nation is configured to calculate its total, imported rural population is added to the resolved population of its affiliated settlements. An unknown component yields an unknown total. The density theme shows imported rural population for Full JSON and the exported combined population for Cells GeoJSON. Territory in this release reflects the imported source.

## Local storage and archives

The IndexedDB database opens at version 3 with the existing stores and records preserved. The Studio module uses version 3, adding settlement patches to the existing Studio metadata. Archives with older Studio versions are read and upgraded, including the existing migration for nested articles and embedded images. The archive format remains version 1. Original source files and authored modules travel in the archive. Source-based projects rebuild derived cell caches after import.

When opening an older source-backed project, the app derives the missing cell cache in a worker and attaches it to the existing terrain cache. If indexing fails, the project opens using the existing terrain cache with a status message. The cell cache is optional, versioned, and derived. Save, duplication, and checkpoints use the same transactional Studio edits as articles.

## Limits and validation

The analytical layers use a shared 2048 × 1024 derived cell raster, with a worker recoloring it when the theme or highlighted group changes. Cell picking uses polygon geometry independently of that display resolution. Cell boundaries use one canvas, a spatial query at close zoom, and a draw budget. The selected cell can be outlined at wider zooms. The existing orbital and terrain renderers handle their original views.

A synthetic 200,000-cell test exercises the shared-vertex cache, 1,000 lookups, and thematic raster creation. The cache uses about 22 MiB for that fixture, excluding the original file, JSON parsing, terrain textures, and browser overhead. A separate Chromium benchmark used a 142.6 MiB synthetic Full JSON file with 300,000 cells. The worker import took 4.9 s, compared with 3.9 s in 0.1.83. The cell cache occupied 53.1 MiB of typed arrays. The project and raster cache read took 0.47 s, compared with 0.20 s in 0.1.83. The run also measured 12.5 ms for 1,000 picks, 0.49 s to build the density raster, 3.8 ms for a settlement save transaction, and 6.3 s to produce a 19.2 MiB archive. These timings measure one synthetic workload and exclude terrain startup and GPU frame rates.

Cell geometry and source classification can vary with the exporter. There is no territory painting, development visualization, or calculation of new economic data in this release.
