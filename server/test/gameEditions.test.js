const test = require('node:test');
const assert = require('node:assert/strict');
const {normalize,parse,save,discover} = require('../services/gameEditions.service');
const Game = require('../models/game.model');
const Edition = require('../models/edition.model');
const xbox = {provider:'xbox',product_id:'9P2G4PSMPBR7',name:'Resident Evil 4 Gold Edition'};

test('edition matching preserves sequels and rejects DLC suffixes',()=>{
  for(const name of ['Gold Edition','Digital Deluxe Edition','Ultimate Edition','Game of the Year Edition']) {
    assert.equal(parse('Resident Evil 4 - '+name).base,'residentevil4');
  }
  assert.notEqual(parse('Resident Evil 4 - Separate Ways').base,'residentevil4');
  assert.notEqual(parse('Resident Evil 4 (2005)').base,'residentevil4');
});
test('product links are rebuilt and store identities are independent',()=>{
  assert.equal(normalize({...xbox,product_id:'../bad'}),null);
  const a=normalize({...xbox,store_url:'https://example.com',cover:'https://example.com/img'});
  assert.match(a.store_url,/www\.xbox\.com/);
  assert.equal(a.cover,'');
  assert.equal(new Edition({...a,game_id:'0123456789abcdef01234567'}).validateSync(),undefined);
  assert.notEqual(a.slug,normalize({...xbox,provider:'steam',product_id:'sub/994065'}).slug);
});
test('repeated saves use the same per-game upsert filter',async t=>{
  const writes=[];
  t.mock.method(Game,'exists',async()=>true);
  t.mock.method(Edition,'updateOne',async(...args)=>writes.push(args));
  for(const id of ['one','one','two']) await save({params:{id},body:{items:[xbox]}},{json(){}},e=>{throw e});
  assert.deepEqual(writes[0][0],writes[1][0]);
  assert.notDeepEqual(writes[0][0],writes[2][0]);
  assert.equal(writes[0][2].upsert,true);
});
test('Sony product page survives failed search providers and unrelated products are ignored',async()=>{
  const id='UP1234-PPSA12345_00-1234567890123456';
  const url='https://store.playstation.com/en-us/product/'+id;
  const cache={concept:{__typename:'Concept',id:'1'},p:{__typename:'Product',name:'Example Ultimate Edition',id,platforms:['PS5']},other:{__typename:'Product',name:'Example - DLC',id}};
  const result=await discover({title:'Example',stores:[{url}]},async input=>{
    if(String(input)!==url) throw new Error('offline');
    return new Response('<script type="application/json">'+JSON.stringify({cache})+'</script>');
  });
  assert.deepEqual(result.items.map(x=>x.product_id),[id]);
});

test('toggle saved editions without importing or deleting records',async t=>{
  const id='0123456789abcdef01234567';
  t.mock.method(Game,'exists',async()=>true);
  const writes=t.mock.method(Edition,'updateMany',async()=>({matchedCount:1}));
  for(const visible of [false,true]) {
    const body={items:[],visibility:[{id,visible}]};
    await save({params:{id:'game'},body},{json(){}},e=>{throw e});
    assert.deepEqual(writes.mock.calls.at(-1).arguments,[
      {game_id:'game',_id:{$in:[id]},isDeleted:false},{$set:{show_in_comparison:visible}}
    ]);
  }
});
