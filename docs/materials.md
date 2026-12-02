# Photographic terrain materials
The five bundled JPEG diffuse textures are CC0. The first three were copied byte-for-byte from [RCForge's documented scenery collection](https://github.com/adithya-s-k/RCForge/blob/560365528303906b1db96b312e90ffcebbe2da08/public/scenery/README.md). Their SHA-1 Git blob IDs match the pinned source files. The two newer layers were resized from Poly Haven’s 1K diffuse images to 512×512. All five are served from this repository, not from third-party hosts, and loaded once as you zoom into Satellite view with photographic materials enabled. Each image is reduced to a 512×512 normalized luminance layer with mipmaps, shared by the satellite atlas and 3D terrain. Each renderer blends two scales of detail into the terrain palette. Procedural material color remains the foundation, preserving the world's geography and biome colors. A neutral fallback remains available if decoding/loading fails. No map data is uploaded.

| Bundled file | Original | License | Git blob SHA |
| --- | --- | --- | --- |
| turf-color.jpg | [Grass 004](https://ambientcg.com/a/Grass004), Lennart Demes / ambientCG | [CC0](https://docs.ambientcg.com/license/) | 5c67d6e5193c2596a3cd70c633e86ccfe072eb5e |
| mountain-rock-color.jpg | [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02), Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | 970b3db52d5ca65730cad8e10590b58da011efab |
| dry-ground-color.jpg | [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks), Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | c7723a85d0f5ca86242332c546b6d27048cc73ad |
| cliff-face.jpg | [Cliff Side](https://polyhaven.com/a/cliff_side), James Ray Cock, Jenelle van Heerden and Dario Barresi / Poly Haven | [CC0](https://polyhaven.com/license) | 3d30580aeda2a131594867b1e7e0c319ebdaa077 |
| alpine-snow.jpg | [Snow Field Aerial](https://polyhaven.com/a/snow_field_aerial), Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | 96f5bb6da09a13658d609ad5f7d869585be25e13 |

These are material photographs, not satellite imagery of the fictional planet. Physical material scale is illustrative until the world's radius and local geographic resolution are defined.
