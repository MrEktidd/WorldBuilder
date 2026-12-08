import {exportArchive,importArchive} from './project-archive.js?v=0.1.83';

self.onmessage=async ({data})=>{
 const progress=fraction=>self.postMessage({progress:fraction});
 try{
  const result=data.archive?await importArchive(data.archive,progress):await exportArchive(data.record,progress);
  self.postMessage({result});
 }catch(error){
  self.postMessage({error:error.message||'The world archive could not be processed.'});
 }
};
