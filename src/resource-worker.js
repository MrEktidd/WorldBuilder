import {generateField, RESOURCES, W, H} from './resource-model.js?v=0.1.73';

const resources = new Map(RESOURCES.map(resource => [resource.id, resource]));
let surface, coast;

self.onmessage = ({data}) => {
 if (data.surface) {
  ({surface, coast} = data);
  return;
 }
 const {id} = data;
 try {
  const field = generateField(surface, resources.get(id), W, H, coast);
  self.postMessage({id, field}, [field.buffer]);
 } catch {
  self.postMessage({id, error: true});
 }
};
