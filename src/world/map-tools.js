// Switching tools goes through one place so an active drag or draft is
// cancelled before the next tool receives the globe.
export class MapTools {
 constructor(cancel){this.cancel=cancel;}
 activate(tool,prepare){
  if(!this.cancel(tool))return false;
  this.tool=tool;
  return prepare?.()??true;
 }
 release(tool){
  if(this.tool===tool)this.tool=null;
 }
}
