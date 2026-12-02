import {buildRenderFields} from './render-fields.js';
self.onmessage=({data})=>{try{const fields=buildRenderFields(data);self.postMessage({fields},[fields.color.buffer,fields.relief.buffer,fields.climate.buffer,fields.coast.data.buffer,fields.features.data.buffer]);}catch(e){self.postMessage({error:e.message});}};
