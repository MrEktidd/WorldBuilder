import {buildRenderFields} from './render-fields.js';
import {buildRiverAtlas} from './river-geometry.js';
import {buildLakeLevels} from './lake-levels.js';
self.onmessage=({data})=>{try{const fields=buildRenderFields(data);fields.riverAtlas=buildRiverAtlas(data.riverSegments);fields.lakes=buildLakeLevels(data);self.postMessage({fields},[fields.color.buffer,fields.relief.buffer,fields.climate.buffer,fields.coast.data.buffer,fields.temperature.data.buffer,fields.features.data.buffer,fields.riverAtlas.grid.buffer,fields.riverAtlas.records.buffer,fields.lakes.data.buffer]);}catch(e){self.postMessage({error:e.message});}};
