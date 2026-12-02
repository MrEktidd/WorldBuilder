import {buildRenderFields} from './render-fields.js';
self.onmessage=({data})=>{try{const fields=buildRenderFields(data);self.postMessage({fields},[fields.color.buffer,fields.relief.buffer]);}catch(e){self.postMessage({error:e.message});}};
