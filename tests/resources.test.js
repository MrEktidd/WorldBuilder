import test from 'node:test';
import assert from 'node:assert/strict';
import {importGoods,generateField,compositeFields,RESOURCES,fieldAt} from '../src/resource-model.js';
const terrain=(type=1)=>({width:16,height:8,name:'Test',planet:{seed:'123'},data:Uint8Array.from({length:16*8*4},(_,i)=>[60,6,type,0][i%4])});
test('imports custom and unknown IDs without mutating source',()=>{
 const j={pack:{goods:[{i:42,name:'Moonstone',custom:true}],cells:[{i:7,good:42,p:[10,20]},{i:8,good:99,p:[20,30]},{i:9,good:0,p:[0,0]}]}};
 const a=importGoods(j,p=>p.map(x=>x*2));assert.equal(a.goods[0].custom,true);assert.equal(a.goods[1].i,99);
 assert.deepEqual(a.deposits,[{cellId:7,goodId:42,position:[20,40]},{cellId:8,goodId:99,position:[40,60]}]);assert.equal(j.pack.goods.length,1);
 assert.equal(importGoods({pack:{cells:[{}]}},p=>p),null);
});
test('fields are deterministic and regional; ocean minerals masked',()=>{
 const r=RESOURCES.find(r=>r.id==='copper'),s=terrain(),a=generateField(s,r,64,32);
 assert.deepEqual(a,generateField(s,r,64,32));assert.ok(a.some(x=>x>30));assert.ok(a.some(x=>x===0));
 assert.ok(generateField(terrain(0),r,64,32).every(x=>x===0));assert.ok(fieldAt(a,0,0,64,32)>=0);
});
test('empty and overlapping layers',()=>{
 assert.deepEqual([...compositeFields([],1,1)],[0,0,0,0]);assert.ok(compositeFields(RESOURCES.slice(0,2).map(resource=>({resource,field:Uint8Array.of(200)})),1,1)[3]>0);
});
