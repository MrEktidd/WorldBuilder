import {validResourceGeneration} from './resource-rules.js';
import {generateField, RESOURCES, W, H} from './resource-model.js?v=0.1.77-r4';

const resources = new Map(RESOURCES.map(resource => [resource.id, resource]));
let surface, ecologySurface, coast;

self.onmessage = ({data}) => {
 if (data.surface) {
  ({surface, coast} = data);
  ecologySurface=data.ecologyPlanet?{...surface,planet:data.ecologyPlanet}:surface;
  return;
 }
 const {id,generation} = data;
 try {
  if(!validResourceGeneration(generation))throw Error('Unsupported resource generation rules.');
  const resource=resources.get(id);
  const field = generateField(resource?.kind==='wild'?ecologySurface:surface, resource, W, H, coast,generation);
  self.postMessage({id, field}, [field.buffer]);
 } catch {
  self.postMessage({id, error: true});
 }
};
