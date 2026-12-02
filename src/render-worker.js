import {buildRenderFields} from './render-fields.js';
import {buildRiverAtlas} from './river-geometry.js';
self.onmessage=({data})=>{try{const fields=buildRenderFields(data);fields.riverAtlas=buildRiverAtlas(data.riverSegments);self.postMessage({fields},[fields.color.buffer,fields.relief.buffer,fields.climate.buffer,fields.coast.data.buffer,fields.features.data.buffer,fields.riverAtlas.grid.buffer,fields.riverAtlas.records.buffer]);}catch(e){self.postMessage({error:e.message});}};
