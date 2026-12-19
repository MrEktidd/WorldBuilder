// Yield to a real paint before expensive setup, with a fallback for a
// background browser tab where requestAnimationFrame may be suspended.
function paintOpportunity(){
 return new Promise(resolve=>{
  let frame=0,paint=0;
  const finish=()=>{
   clearTimeout(fallback);
   cancelAnimationFrame(frame);
   cancelAnimationFrame(paint);
   resolve();
  };
  const fallback=setTimeout(finish,120);
  frame=requestAnimationFrame(()=>{paint=requestAnimationFrame(finish);});
 });
}

export class WorldCreation {
 constructor(dialog,stage){
  this.dialog=dialog;
  this.stage=stage;
  dialog.addEventListener('cancel',event=>event.preventDefault());
 }
 progress(message){
  if(this.dialog.open&&message&&this.stage.textContent!==message)
   this.stage.textContent=message;
 }
 async run(operation){
  if(this.dialog.open)throw Error('World creation is already in progress.');
  this.stage.textContent='Applying map settings…';
  this.dialog.showModal();
  try{
   await paintOpportunity();
   const result=await operation();
   this.progress('Opening the atlas…');
   await paintOpportunity();
   return result;
  }finally{
   this.dialog.close();
  }
 }
}
