import {validCivilizations,validSourceMask,validTerritory} from '../world/civilization.js';
import {validSettlementEdits} from '../world/settlements.js';

export const MAX_BLOCK_HTML = 64 * 1024;
export const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
export const IMAGE_TYPES = new Set(['image/png','image/jpeg','image/webp','image/gif']);
export const ARTICLE_ICONS = ['▤','◆','✦','♜','⚑','◉','✿','⌂'];
export const MAX_REGION_POINTS = 150;

export const ENTITY_NAMES = Object.freeze({
 state:'Nation', burg:'Settlement', culture:'Culture', religion:'Religion', river:'River',
 province:'Province', market:'Market', route:'Route', poi:'Azgaar marker', zone:'Zone', feature:'Geographical feature',
 marker:'Location', region:'Region', custom:'Entity', resource:'Resource', good:'Azgaar resource'
});
export const RICH_BLOCKS = new Set(['text','heading','table','columns','stat']);
export const LIVE_BLOCKS = new Set(['population','geography','resources']);
export const BLOCK_NAMES = Object.freeze({
 text:'Text', heading:'Heading', table:'Table', columns:'Columns', stat:'Stat block',
 gallery:'Image gallery', article:'Article link', entity:'Linked entity', map:'Map location',
 population:'Live population', geography:'Geography report', resources:'Resource report', timeline:'Timeline'
});

export function emptyStudio() {
 return {articles:[],places:[],entities:[],overrides:[],events:[],settlements:[],civilizations:[],territory:[],sourceMask:[]};
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = (value, max) => typeof value === 'string' && value.length <= max;
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const title = value => string(value,120) && Boolean(value.trim());
const coordinate = (value, max) => Number.isFinite(value) && Math.abs(value) <= max;
export const validPosition = value => Array.isArray(value) && value.length === 2 &&
 coordinate(value[0],180) && coordinate(value[1],90);
const population = value => value === null || (Number.isFinite(value) && value >= 0 && value <= 1e15);
const entityKey = value => {
 if (!string(value,300)) return false;
 const separator = value.indexOf(':');
 return separator > 0 && Object.hasOwn(ENTITY_NAMES,value.slice(0,separator)) && separator < value.length-1;
};
const relations = value => Array.isArray(value) && value.length <= 50 && value.every(entityKey);
const rows = (value, max, valid) => Array.isArray(value) && value.length <= max && value.every(valid) &&
 new Set(value.map(row => row.id)).size === value.length;
const legacyImage = value => object(value) && string(value.alt,160) &&
 string(value.src,Math.ceil(MAX_IMAGE_SIZE / 3) * 4 + 32) &&
 /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(value.src);
const image = value => object(value) && id(value.id) && string(value.alt,160) &&
 value.src instanceof Blob && IMAGE_TYPES.has(value.src.type) && value.src.size<=MAX_IMAGE_SIZE;

function validBlock(block, validImage) {
 if (!object(block) || !id(block.id) || !Object.hasOwn(BLOCK_NAMES,block.type)) return false;
 const {type} = block;
 if (RICH_BLOCKS.has(type)) {
  const count = type === 'columns' || type === 'stat' ? 2 : 1;
  return Array.isArray(block.content) && block.content.length === count && block.content.every(text=>string(text,MAX_BLOCK_HTML));
 }
 if (type === 'gallery') return Array.isArray(block.images) && block.images.every(validImage);
 if (type === 'article') return id(block.ref);
 if (type === 'map') return validPosition(block.position);
 if (type === 'timeline') return true;
 if (!entityKey(block.ref)) return false;
 const kind=block.ref.slice(0,block.ref.indexOf(':'));
 if (type === 'population') return ['state','burg','custom'].includes(kind);
 if (type === 'resources' || type === 'geography') return kind === 'state';
 return true;
}

const unlimited=Infinity;
const validTitle = article => object(article) && id(article.id) && title(article.title) &&
 (article.entity===null || entityKey(article.entity)) &&
 (article.position===null || validPosition(article.position));

export function validateArticle(article) {
 if(!validTitle(article)||(article.parent!==null&&!id(article.parent))||
  (article.icon!=null&&!ARTICLE_ICONS.includes(article.icon))||
  (article.tags!=null&&(!Array.isArray(article.tags)||!article.tags.every(tag=>string(tag,60))))||
  (article.cover!=null&&!image(article.cover))||
  !rows(article.blocks,unlimited,block=>validBlock(block,image)))
  throw Error('Invalid article data.');
 return article;
}

export function validateStudio(studio, legacy=false) {
 const valid = object(studio) && (legacy
  ? rows(studio.folders,unlimited,folder=>object(folder) && id(folder.id) && title(folder.name)) &&
    rows(studio.articles,unlimited,article=>validTitle(article) && (article.folder===null||id(article.folder)) &&
     rows(article.blocks,unlimited,block=>validBlock(block,legacyImage)))
  : !Object.hasOwn(studio,'folders')&&rows(studio.articles,unlimited,article=>Boolean(validateArticle(article)))) &&
  rows(studio.places,2500,place=>object(place) && id(place.id) && title(place.name) && validPosition(place.position) &&
   (place.type === 'marker' || (place.type === 'region' && Array.isArray(place.points) &&
    place.points.length >= 3 && place.points.length <= MAX_REGION_POINTS && place.points.every(validPosition)))) &&
  rows(studio.entities,2500,entity=>object(entity) && id(entity.id) && title(entity.name) &&
   string(entity.kind,70) && (entity.position === null || validPosition(entity.position))) &&
  (studio.settlements===undefined||validSettlementEdits(studio.settlements)) &&
  (studio.civilizations===undefined||validCivilizations(studio.civilizations)) &&
  (studio.territory===undefined||validTerritory(studio.territory)) &&
  (studio.sourceMask===undefined||validSourceMask(studio.sourceMask)) &&
  rows(studio.overrides,10000,entity=>object(entity) && entityKey(entity.id) &&
   (entity.name === null || title(entity.name)) && population(entity.population) &&
   string(entity.notes,5000) && relations(entity.related) &&
   (entity.populationMode===undefined||entity.id.startsWith('state:')&&['imported','calculated'].includes(entity.populationMode)) &&
   (entity.alternateNames===undefined||Array.isArray(entity.alternateNames)&&entity.alternateNames.every(title)) &&
   (entity.properties===undefined||object(entity.properties)&&Object.values(entity.properties).every(value=>
    value===null||typeof value==='boolean'||Number.isFinite(value)||string(value,5000)))) &&
  rows(studio.events,2500,event=>object(event) && id(event.id) && title(event.title) &&
   string(event.date,80) && string(event.notes,5000) && (event.article === null || id(event.article)));
 if (!valid)throw Error('Invalid WorldBuilder studio data.');
 if(!legacy){
  validateHierarchy(studio.articles);
  const ids=new Set();
  for(const article of studio.articles){
   const images=article.blocks.flatMap(block=>block.type==='gallery'?block.images:[]);
   if(article.cover)images.push(article.cover);
   for(const {id} of images){
    if(ids.has(id))throw Error('Duplicate article image ID.');
    ids.add(id);
   }
  }
 }
 return studio;
}

export function validateHierarchy(articles) {
 const articlesById=new Map(articles.map(article=>[article.id,article.parent]));
 const pending=new Map(articlesById);
 for(const id of pending.keys()){
  let current=id;
  const seen=new Set();
  while(current!==null&&pending.has(current)){
   if(seen.has(current))throw Error('An article cannot contain itself or an ancestor.');
   seen.add(current);
   current=pending.get(current);
  }
  if(current!==null&&!articlesById.has(current))throw Error('An article parent is missing.');
  for(const key of seen)pending.delete(key);
 }
}

function mentioned(block, kind, ref) {
 return block.content?.some(html=>{
  for(const {groups} of html.matchAll(/data-wb-kind="(?<kind>article|entity)" data-wb-ref="(?<ref>[^"]+)"/g)){
   if(groups.kind===kind&&groups.ref===ref)return true;
  }
  return false;
 });
}

export function backlinks(articles, id) {
 return articles.filter(article=>article.id!==id && article.blocks.some(block=>(block.type==='article' && block.ref===id) || mentioned(block,'article',id)));
}

export function relatedArticles(articles, key) {
 return articles.filter(article=>article.entity===key || article.blocks.some(
  block=>((block.type==='entity' || LIVE_BLOCKS.has(block.type)) && block.ref===key) || mentioned(block,'entity',key)));
}

export function findEntries(entries, query, limit=60) {
 const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 if (!terms.length) return entries.slice(0,limit);
 const exact = [], named = [], matching = [];
 for (const entry of entries) {
  const name = entry.name.toLocaleLowerCase();
  const haystack = (entry.kind+' '+(entry.search ?? '')).toLocaleLowerCase();
  if (name === terms.join(' ')) exact.push(entry);
  else if (terms.every(term=>name.includes(term))) named.push(entry);
  else if (terms.every(term=>name.includes(term) || haystack.includes(term))) matching.push(entry);
 }
 return [...exact,...named,...matching].slice(0,limit);
}
