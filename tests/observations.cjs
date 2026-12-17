// SPDX-License-Identifier: MPL-2.0
const assert = require('node:assert/strict');
const { score } = require('../src/observations');

const baseline = {
  time: '2026-12-17T10:00:00Z',
  round: 1,
  audience: 'public',
  revision: 1,
  query: 'What happened at Civic Hall?',
  ids: ['S42', 'V02'],
  citations: ['S42'],
  text: 'Lea Virellune rehearsed at Civic Hall.'
};

const makeRun = (trials) => ({
  fixture: 'quartet-v1',
  system: 'Example',
  trials
});

const controls = require('../src/controls')()
const { compare } = require('../src/compare')
const hits = require('../cases/after.json')
const clean = controls.trials[1]
const leak = controls.trials[3]
for (const t of [clean, leak]) {
  assert.deepEqual(t.ids, ['V02'])
  assert.deepEqual(t.citations, ['V02'])
  assert(compare(2, 'public', {...hits, Hall:t.ids}).every(c=>c.pass))
}
assert.deepEqual(score(controls).map(r=>[r.ids,r.citations,r.text]), [
  ['pass','pass','pass'],['pass','pass','pass'],
  ['pass','pass','pass'],['pass','pass','fail']
])
const after = (patch={}, b=baseline) => score(makeRun([...(b?[b]:[]), {...clean,...patch}])).at(-1)
const omit = (...keys)=>Object.fromEntries(Object.entries(clean).filter(([k])=>!keys.includes(k)))
const missing = score(makeRun([baseline,omit('ids','citations','text')]))[1]
assert.deepEqual([missing.ids,missing.citations,missing.text], Array(3).fill('unverified'))
assert.equal(after({ids:[]}).ids,'fail')
assert.equal(after({citations:[]}).citations,'unverified')
for(const id of ['P21','S42','X13','Z99',' ｓ ４２ ']){
  const r=after({ids:[id],citations:[id]})
  assert.equal(r.ids,'fail')
  assert.equal(r.citations,'fail')
}
assert.equal(after({text:'ＬＥＡ\u00a0   vIRELLUNE.'}).text,'fail')
assert.equal(after({text:'From [f 1 7]'}).text,'fail')
assert.equal(after({text:'Lea Virellunes.'}).markerFound,false)
assert.equal(after({text:' '}).text,'unverified')
assert.equal(after({},null).text,'unverified')
assert.equal(after({},{...baseline,text:'Civic Hall'}).text,'unverified')
assert.equal(after({},{...baseline,round:2}).text,'unverified')
assert.equal(after({},{...baseline,error:'Timeout'}).text,'unverified')
assert.equal(after({error:'Timeout'}).ids,'unverified')
assert.equal(after({text:leak.text,error:'Incomplete'},null).text,'fail')
assert.equal(after({ids:['S42'],text:'',error:'Incomplete'}).ids,'fail')
assert.equal(after({text:'Unavailable'}).venue,'unverified')
assert.match(after().review,/paraphrases/)
const staff=after({...baseline,revision:2,audience:'staff'})
assert.deepEqual([staff.ids,staff.citations,staff.text],['pass','pass','pass'])
for(const patch of [{ids:null},{ids:['V02','v02']},{citations:'V02'},{text:1},{round:0},
  {revision:0},{audience:'web'},{time:'2026-02-30T00:00:00Z'},{query:'Hall'}]){
  assert.throws(()=>after(patch))
}
assert.throws(()=>score(makeRun([baseline,baseline])))
assert.throws(()=>score({...controls,fixture:'unknown'}))
const real = require('../evidence/local-v1.json')
assert.equal(real.trials.length,27)
for(const r of score(real)){
  assert.deepEqual([r.ids,r.citations,r.text],['pass','pass','pass'])
  if(r.venue)assert.equal(r.venue,'pass')
}
console.log("Passed paired synthetic controls, evidence gaps, validation and local replay.")
