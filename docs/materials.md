# Photographic terrain materials
The first five JPEG diffuse textures are CC0. The first three were copied byte-for-byte from [RCForge's documented scenery collection](https://github.com/adithya-s-k/RCForge/blob/560365528303906b1db96b312e90ffcebbe2da08/public/scenery/README.md). Their SHA-1 Git blob IDs match the pinned source files. The two newer layers were resized from Poly Haven’s 1K diffuse images to 512×512. All photographs are served from this repository, not from third-party hosts, and loaded once as you zoom into Satellite view with photographic materials enabled. Each image is reduced to a 512×512 normalized luminance layer with mipmaps, shared by the satellite atlas and 3D terrain. Each renderer blends two scales of detail into the terrain palette. Procedural material color remains the foundation, preserving the world's geography and biome colors. A neutral fallback remains available if decoding/loading fails. No map data is uploaded.

| Bundled file | Original | License | Git blob SHA |
| --- | --- | --- | --- |
| turf-color.jpg | [Grass 004](https://ambientcg.com/a/Grass004), Lennart Demes / ambientCG | [CC0](https://docs.ambientcg.com/license/) | 5c67d6e5193c2596a3cd70c633e86ccfe072eb5e |
| mountain-rock-color.jpg | [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02), Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | 970b3db52d5ca65730cad8e10590b58da011efab |
| dry-ground-color.jpg | [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks), Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | c7723a85d0f5ca86242332c546b6d27048cc73ad |
| cliff-face.jpg | [Cliff Side](https://polyhaven.com/a/cliff_side), James Ray Cock, Jenelle van Heerden and Dario Barresi / Poly Haven | [CC0](https://polyhaven.com/license) | 3d30580aeda2a131594867b1e7e0c319ebdaa077 |
| alpine-snow.jpg | [Snow Field Aerial](https://polyhaven.com/a/snow_field_aerial), Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | 96f5bb6da09a13658d609ad5f7d869585be25e13 |

These are material photographs, not satellite imagery of the fictional planet. Physical material scale is illustrative until the world's radius and local geographic resolution are defined.

## Aerial forest imagery

Source imagery courtesy of USGS, USDA and The National Map, National Agriculture Imagery Program (NAIP). The sources are [public-domain orthoimagery](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip). The 512 × 512 materials were cropped to continuous canopy, converted to luminance, normalized against local lighting, and edge matched for tiling.

| Material | Source bounds (west, south, east, north in WGS84) |
| --- | --- |
| Cascade canopy, Washington | `-121.83834,47.44302,-121.83446,47.44598` |
| Appalachian canopy, North Carolina | `-84.00454,35.35652,-84.00066,35.35948` |

[USGS NAIP ImageServer](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer)

## Relief detail

3DEP elevation data courtesy of the U.S. Geological Survey, via the [Mapzen Terrain Tiles archive](https://registry.opendata.aws/terrain-tiles/). The atlas is a visual derivative. The builder crops, smooths, removes large-scale elevations, normalizes relief amplitude, rotates, and blends overlapping patches on periodic boundaries. It stores a mountain channel and a rolling-land channel in 12-bit levels packed into RGBA. The U.S. Geological Survey did not approve or endorse the modified result.

The [builder](../scripts/build-relief-detail.py) takes a directory of eight GeoTIFFs and an output path. Each raster comes from an Open Data `geotiff/10/x/y.tif` tile.

| Save as | Tile |
| --- | --- |
| `cascades.tif` | [10/167/353](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/167/353.tif) |
| `sierra.tif` | [10/172/396](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/172/396.tif) |
| `sawatch.tif` | [10/209/391](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/209/391.tif) |
| `tetons.tif` | [10/196/373](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/196/373.tif) |
| `smokies.tif` | [10/275/403](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/275/403.tif) |
| `adirondacks.tif` | [10/300/371](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/300/371.tif) |
| `bitterroot.tif` | [10/186/363](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/186/363.tif) |
| `blueridge.tif` | [10/276/404](https://elevation-tiles-prod.s3.amazonaws.com/geotiff/10/276/404.tif) |

## Weather coverage

Cloud imagery courtesy of NASA Goddard Space Flight Center and NASA Earth Observatory, from [Blue Marble: Clouds](https://visibleearth.nasa.gov/images/57747/blue-marble-clouds). The bundled `weather-clouds.jpg` derives from [the 2048 × 1024 cloud composite](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/cloud_combined_2048.jpg). It was converted to grayscale and the polar infrared strip was faded. The fictional planet uses the sky imagery as an opacity field with latitude-based drift and synthetic cloud depth.
