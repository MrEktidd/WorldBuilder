import test from 'node:test';
import assert from 'node:assert/strict';
import {boundaryOwnerIds,importPoliticalDetails,stateAt} from '../src/politics-model.js';
import {WorldEntities} from '../src/world-entities.js';

test('Full JSON import preserves sparse political IDs and uses land ownership for borders and picking', async () => {
  const points = [[0, 0], [20, 0], [40, 0], [60, 0], [80, 0], [100, 0],
    [0, 20], [20, 20], [40, 20], [60, 20], [80, 20], [100, 20]];
  const cells = [7, 7, 512, 512, 9].map((state, index) => ({
    i: 100 + index,
    state,
    h: index === 3 ? 10 : 35,
    v: [index, index + 1, index + 7, index + 6],
    p: [10 + 20 * index, 10]
  }));
  const data = {
    info: {mapName: 'Test atlas', width: 100, height: 20},
    mapCoordinates: {lonW: -50, lonT: 100, latN: 10, latT: 20},
    settings: {populationRate: 1000, urbanization: 2},
    pack: {
      vertices: points.map(p => ({p})),
      cells,
      states: [{i: 0}, {i: 512, name: 'East', center: 102, color: '#307bd9'},
        {i: 7, name: 'West', capital: 1002, color: '#c37b34', rural: 4, urban: 2.5}, {i: 9, removed: true}],
      burgs: [{i: 0}, {i: 1002, name: 'Westport', x: 15, y: 10, cell: 100, population: 2.5},
        {i: 1003, removed: true}]
    }
  };

  globalThis.self = {};
  let response;
  globalThis.postMessage = message => { if (!message.progress) response = message; };
  try {
    await import('../src/import-worker.js');
    await self.onmessage({data: [{name: 'Test Full.json', text: async () => JSON.stringify(data)}]});
    assert.ok(response.surface, response.error);
    const {politics} = response.surface;
    assert.deepEqual(politics.states.map(state => state.id), [512, 7]);
    assert.equal(stateAt(politics, -30, 0).source.color, '#c37b34');
    assert.equal(stateAt(politics, 0, 0).id, 512);
    assert.equal(stateAt(politics, 20, 0), null, 'water does not inherit political ownership');
    assert.equal(stateAt(politics, 40, 0), null, 'removed states are excluded');
    assert.deepEqual(politics.burgs.map(({id, stateId, position, capital}) => ({id, stateId, position, capital})),
      [{id: 1002, stateId: 7, position: [-35, 0], capital: true}]);
    assert.equal(politics.populationScale, 2000);
    const entities = new WorldEntities(politics);
    assert.equal(entities.population(entities.get('state:7')),9000);
    assert.equal(entities.population(entities.get('burg:1002')),5000);
    assert.equal(entities.capital(entities.get('state:7').record).id,1002);
    assert.equal(entities.population(entities.get('state:512')),null);

    const verticalEdges = [];
    for (let index = 0; index < politics.boundaries.length; index += 4) {
      if (politics.boundaries[index] === politics.boundaries[index + 2]) verticalEdges.push(politics.boundaries[index]);
      if (politics.boundaries[index] === -10 && politics.boundaries[index + 2] === -10) {
        assert.deepEqual(boundaryOwnerIds(politics,index).sort((a,b)=>a-b),[7,512]);
        assert.deepEqual(boundaryOwnerIds({...politics,boundaryOwners:undefined},index).sort((a,b)=>a-b),[7,512]);
      }
    }
    assert.equal(verticalEdges.filter(lon => lon === -10).length, 1, 'the shared border is drawn once');
    assert.ok(!verticalEdges.includes(-30), 'adjacent cells in one state have no interior border');

    await self.onmessage({data: [{name: 'Rivers.geojson', text: async () =>
      JSON.stringify({type: 'FeatureCollection', worldbuilderLayer: 'rivers', features: []})}]});
    assert.equal(stateAt(response.surface.politics, -30, 0).id, 7, 'rivers-only import retains the political model');
  } finally {
    delete globalThis.self;
    delete globalThis.postMessage;
  }
});

test('current Azgaar population settings provide separate urban and rural scales', () => {
  const model = {states:[],burgs:[]};
  importPoliticalDetails(model,{
    options:{map:{units:{population:{scale:1200,urbanization:{rate:1.5}}}}}
  },{cultures:[{i:1,name:'Valley kin'},{i:2,name:'Removed',removed:true}],religions:[]});
  assert.equal(model.ruralPopulationScale,1200);
  assert.equal(model.populationScale,1800);
  assert.equal(new WorldEntities(model).affiliation('cultures',1),'Valley kin');
  assert.equal(new WorldEntities(model).affiliation('cultures',2),null);
});
