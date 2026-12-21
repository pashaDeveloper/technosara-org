import test from 'node:test';
import assert from 'node:assert/strict';
import {translateMissions,untranslatedMission} from '../src/pages/games/missionTranslation.js';
const run=(rows,request)=>translateMissions(rows,request,()=>true,()=>{});
test('retries a translation that returned the English title unchanged', async () => {
  let calls = 0;
  const [row] = await run([{title: 'VC Baby'}], async text => ++calls === 1 ? text : 'نوزاد وایس سیتی');
  assert.equal(row.title, 'نوزاد وایس سیتی');
  assert.equal(calls, 2);
});
test('numbered chapters, duplicate descriptions and Persian edits',async()=>{
  let calls=0;
  const rows=await run([{title:'Chapter 16',description:'Go home',sourcePage:'abc'},{title:'عنوان من',description:'Go home',chapter:'Act 2'}],async()=>{calls++;return 'به خانه برو';});
  assert.equal(calls,1);
  assert.equal(rows[0].title,'فصل ۱۶');
  assert.equal(rows[0].sourcePage,'abc');
  assert.equal(rows[1].title,'عنوان من');
  assert.equal(rows[1].chapter,'پرده ۲');
  assert.ok(!rows.some(untranslatedMission));
});
test('temporary errors retry and English fallback stays eligible',async()=>{
  let attempts=0;
  const rows=await run([{title:'Home',description:'Escape'}],async text=>{
    if(text==='Escape') return text;
    if(!attempts++) throw new Error();
    return 'خانه';
  });
  assert.equal(rows[0].title,'خانه');
  assert.ok(untranslatedMission(rows[0]));
  const done=await run(rows,async text=>{assert.equal(text,'Escape');return 'فرار';});
  assert.equal(done[0].description,'فرار');
});
test('switching games ignores late responses',async()=>{
  let active=true;
  await translateMissions([{title:'Escape'}],async()=>{active=false;return 'فرار';},()=>active,()=>assert.fail());
});
