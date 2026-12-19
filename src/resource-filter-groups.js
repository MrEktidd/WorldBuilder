// Group controls are presentation only. ResourceView owns the selected IDs,
// painting, and the single refresh that follows an actual layer change.
export class ResourceFilterGroups {
 constructor(container,selection){
  this.container=container;
  this.selection=selection;
  this.collapsed=new Set();
  this.groups=[];
 }
 render(resources,renderRows,changeGroup){
  const buckets=new Map();
  for(const resource of resources){
   if(!buckets.has(resource.group))buckets.set(resource.group,[]);
   buckets.get(resource.group).push(resource);
  }
  this.groups=[...buckets].map(([name,records],index)=>{
   const section=document.createElement('section');
   section.className='resource-group';
   section.dataset.resourceGroup=name;
   const header=document.createElement('div');
   header.className='resource-group-header';
   const bulk=document.createElement('input');
   bulk.type='checkbox';
   bulk.className='resource-group-check';
   bulk.setAttribute('aria-label','Show all '+name+' resources');
   bulk.title='Show or hide all '+name+' resources';
   bulk.onchange=()=>changeGroup(records,bulk.checked);
   const toggle=document.createElement('button');
   toggle.className='resource-group-toggle';
   toggle.type='button';
   toggle.setAttribute('aria-label',name);
   const label=document.createElement('strong');
   label.textContent=name;
   const count=document.createElement('span');
   count.className='resource-group-count';
   const chevron=document.createElement('span');
   chevron.className='resource-group-chevron';
   chevron.setAttribute('aria-hidden','true');
   chevron.textContent='⌄';
   toggle.append(label,count,chevron);
   header.append(bulk,toggle);
   const body=document.createElement('div');
   body.id='resource-group-body-'+index;
   body.className='resource-filters';
   toggle.setAttribute('aria-controls',body.id);
   const layout=()=>{
    body.hidden=this.collapsed.has(name);
    toggle.setAttribute('aria-expanded',String(!body.hidden));
   };
   toggle.onclick=()=>{
    if(this.collapsed.has(name))this.collapsed.delete(name);
    else this.collapsed.add(name);
    layout();
   };
   renderRows(body,records);
   layout();
   section.append(header,body);
   return {section,records,bulk,count,rows:[...body.querySelectorAll('input[type=checkbox]')]};
  });
  this.container.replaceChildren(...this.groups.map(group=>group.section));
  this.sync();
 }
 sync(){
  for(const {records,bulk,count,rows} of this.groups){
   let shown=0;
   records.forEach((resource,index)=>{
    const checked=this.selection.has(resource.id);
    rows[index].checked=checked;
    if(checked)shown++;
   });
   bulk.checked=shown===records.length;
   bulk.indeterminate=shown>0&&shown<records.length;
   count.textContent=shown+' of '+records.length+' shown';
  }
 }
}
