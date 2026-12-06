import {RESOURCE_GENERATION_VERSION} from './projects/project-schema.js';
import {generateField, RESOURCES, W, H} from './resource-model.js?v=0.1.73';

const resources = new Map(RESOURCES.map(resource => [resource.id, resource]));
let surface, coast, generation;

self.onmessage = ({data}) => {
 if (data.surface) {
  ({surface, coast, generation} = data);
  return;
 }
 const {id} = data;
 try {
  if(generation!==RESOURCE_GENERATION_VERSION)throw Error('Unsupported resource generation version.');
  const field = generateField(surface, resources.get(id), W, H, coast);
  self.postMessage({id, field}, [field.buffer]);
 } catch {
  self.postMessage({id, error: true});
 }
};
