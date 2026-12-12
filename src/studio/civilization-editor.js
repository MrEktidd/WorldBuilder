import {$,button,node} from './dialog.js';
import {GROUPS,readGeographicId} from '../world/civilization.js';
import {settlementEdit,settlementId} from '../world/settlements.js';
import {thematicColor} from '../world/thematic-data.js';

const field=(label,name,value,max=120)=>({label,name,value,max});
const choices=(label,name,value,items)=>({label,name,value:value??'',choices:items});
const NONE=['','None'];

export class CivilizationEditor {
 constructor(studio){
  this.studio=studio;
  $('studio-new-civilization').onclick=()=>this.choose();
 }
 choose(position){
  const menu=node('div','studio-actions civilization-choices');
  for(const [type,name] of Object.entries(GROUPS))
   menu.append(button('Create '+name.toLowerCase(),()=>this.open(type,null,position)));
  this.studio.dialog.show('Create civilization',menu);
 }
 open(kind,key,position){
  const studio=this.studio, {directory}=studio.api.sources();
  const entry=studio.entry(key), record=entry?.record, source=record?.source??record??{};
  const previous=directory.civilizations.get(key), legacy=directory.override(key);
  const id=key??kind+':wb-'+crypto.randomUUID();
  const national=kind==='state';
  const selectedArticle=studio.data.articles.find(article=>article.entity===key);
  const capital=record&&national?directory.capital(record):null;
  const catalog=(type,current)=>[NONE,...studio.entries.filter(row=>row.type===type||type==='burg'&&row.id==='burg:'+current)
   .filter(row=>type!=='burg'||!row.record.capital||row.record.id===current)
   .map(row=>[row.record.id??row.record.i,row.name]).sort((a,b)=>a[1].localeCompare(b[1]))];
  const population=directory.populationDetails(entry??{type:kind,record:{id:id.split(':')[1],source:{}}});
  const fields=[
   {...field('Name','name',entry?.name),required:true},
   ...(national?[field('Short name','shortName',previous?.shortName??record?.name,60),
    field('Government','form',source.form??source.formName,80)]:[]),
   field('Classification','classification',source.classification??source.type,80),
   {label:'Map color',name:'color',type:'color',value:thematicColor(kind,record?.id??record?.i??id,source.color)}
  ];
  if(national){
   fields.push(choices('Capital settlement','capital',capital?.id,catalog('burg',capital?.id)),
    choices('Primary culture','culture',source.culture,catalog('culture')),
    choices('State religion','religion',source.religion,catalog('religion')),
    choices('Population basis','populationMode',previous?.populationMode??legacy?.populationMode??(record?'imported':'calculated'),
     [['calculated','Calculated'],['manual','Manual'],['imported','Imported'],['unknown','Unknown']]),
    {label:'Population',name:'population',type:'number',value:previous?.population??legacy?.population??population.value??''},
    field('Founding date','founded',source.founded),field('Flag or emblem (symbol)','flag',source.flag,32));
  }
  if(kind==='province')fields.push(choices('Nation','state',source.state,catalog('state')),
   choices('Administrative seat','capitalSettlement',source.capitalSettlement??source.burg,[NONE,
    ...studio.entries.filter(row=>row.type==='burg').map(row=>[row.record.id,row.name])]));
  fields.push({...field('Description','description',source.description??legacy?.notes,5000),type:'textarea'},
   {...field('Custom properties (one key=value per line)','properties',Object.entries(source.properties??{})
    .map(pair=>pair.join('=')).join('\n'),5000),type:'textarea'},
   choices('Associated article','article',selectedArticle?.id,[NONE,
    ...studio.data.articles.filter(article=>!article.entity||article.entity===key).map(article=>[article.id,article.title])]));
  studio.dialog.form(entry?'Edit '+GROUPS[kind].toLowerCase():'Create '+GROUPS[kind].toLowerCase(),fields,values=>{
   const {article,capital:capitalValue,properties,...inputs}=values;
   if(!inputs.name.trim())throw Error('Enter a name.');
   const patch={...previous,...inputs,id};
   if(position&&!entry)patch.position=position;
   patch.properties=Object.fromEntries(properties.split('\n').filter(line=>line.trim()).map(line=>{
    const equals=line.indexOf('=');
    if(equals<1)throw Error('Write custom properties as key=value.');
    return [line.slice(0,equals).trim(),line.slice(equals+1).trim()];
   }));
   if(national){
    patch.culture=readGeographicId(inputs.culture);
    patch.religion=readGeographicId(inputs.religion);
    patch.population=inputs.population===''?null:Number(inputs.population);
    if(patch.populationMode==='imported'&&patch.population!==null&&patch.population!==directory.population(entry??{type:kind,record:{id:id.split(':')[1],source:{}}},true))
     patch.populationMode='manual';
    if(patch.populationMode==='manual'&&patch.population===null)throw Error('Enter a manual population.');
   }
   if(kind==='province'){
    patch.state=readGeographicId(inputs.state);
    patch.capitalSettlement=readGeographicId(inputs.capitalSettlement);
   }
   const change={civilizations:[...(studio.data.civilizations??[]).filter(row=>row.id!==id),patch]};
   if(national&&String(capital?.id??'')!==capitalValue){
    let edits=studio.data.settlements??[];
    if(capitalValue){
     edits=settlementEdit(edits,settlementId(capitalValue),{stateId:readGeographicId(id.split(':')[1]),capital:true},capital?.id);
    }else if(capital)edits=settlementEdit(edits,capital.id,{capital:false});
    change.settlements=edits;
   }
   if((selectedArticle?.id??'')!==article){
    change.articles=studio.data.articles.map(row=>row.id===article?{...row,entity:id}:
     row.id===selectedArticle?.id?{...row,entity:null}:row);
   }
   if(studio.change(change)&&!entry){
    studio.dialog.dialog.close();
    studio.openEntity(studio.entry(id));
   }
  },entry?'Save':'Create '+GROUPS[kind].toLowerCase());
 }
}
