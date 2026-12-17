// SPDX-License-Identifier: MPL-2.0
const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict")
const html=fs.readFileSync(__dirname+"/index.html","utf8"),js=html.split("<script>")[1].split("</script>")[0]
const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],{classList:{toggle:(_,on)=>{ids[m[1]].conceal=on}},setAttribute:()=>{}}]))
ids.scope.value="public";ids.mode.value="root"
const env={document:{getElementById:id=>ids[id]}}
vm.runInNewContext(js,env)
const score=n=>assert.ok(ids.results.innerHTML.includes(n+"/8"))
const hits=n=>assert.ok(ids.hits.textContent.startsWith(n+" shown"))
score(8);hits(5)
ids.change.onclick();score(4);hits(4);assert.equal(ids.plate.conceal,true)
ids.hall.onclick();hits(2);assert.match(ids.list.innerHTML,/Civic Hall/);ids.fix.onclick();hits(1);score(8)
ids.lea.onclick();hits(0);ids.quartet.onclick();hits(2)
for(const [mode,n,h] of [['stale',3,7],['root',4,6],['all',5,0],['now',8,2]]){
  ids.mode.value=mode;ids.mode.onchange();score(n);hits(h)
}
ids.example.onclick();ids.score.onclick();assert.match(ids.feedback.textContent,/3\/8/)
ids.scope.value='staff';ids.scope.onchange();assert.equal(ids.answer.value,'');hits(7);assert.equal(ids.plate.conceal,false)
ids.example.onclick();ids.score.onclick();assert.match(ids.feedback.textContent,/8\/8/)
ids.answer.value='{}';ids.score.onclick();assert.match(ids.feedback.textContent,/eight/)
ids.change.onclick();hits(5);score(8)
const receipts=[]
vm.runInNewContext('download=(name,obj)=>receipts.push(obj);',Object.assign(env,{receipts}))
ids.receipt.onclick();assert.equal(receipts[0].total,8);assert.equal(receipts[0].checks[0].observed.length,5)
console.log('Passed simulated UI transitions, searches, scoring, input validation and receipt checks.')
