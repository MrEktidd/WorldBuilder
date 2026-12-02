import {deriveRivers} from './river-model.js';
import {buildRiverAtlas} from './river-geometry.js?v=0.1.68';
self.onmessage=({data})=>{try{const {segments,alpha}=deriveRivers(data.model,data.width,data.height),atlas=buildRiverAtlas(segments);if(atlas.overflow)throw Error('River network is too dense for the current renderer; simplify the edited route or reduce its width.');self.postMessage({segments,alpha,atlas},[segments.buffer,alpha.buffer,atlas.grid.buffer,atlas.records.buffer]);}catch(e){self.postMessage({error:e.message});}};
