// SPDX-License-Identifier: MPL-2.0
// Frame 17 | synthetic migration drill. No third-party dependencies.
const records = [
  {id:"F17",title:"Original negative",root:true},
  {id:"C04",title:"Portrait crop",from:["F17"]},
  {id:"T08",title:"Italian caption with name",from:["F17"]},
  {id:"E09",title:"English translation",from:["T08"]},
  {id:"S42",title:"AI search preview",from:["C04","E09","P21"]},
  {id:"P21",title:"Concert poster",root:true},
  {id:"V02",title:"Venue listing",from:["P21"]},
  {id:"X13",title:"Scan with missing source",from:["U00"]}
]
const events = [
  {id:"F17",rev:1,public:"allow",staff:"allow"},
  {id:"P21",rev:1,public:"allow",staff:"allow"},
  {id:"F17",rev:2,public:"block",staff:"allow"}
]
const states = ["allow","block","review"]
function packet(rev,scope){
  if (![1,2].includes(rev)||!["public","staff"].includes(scope)) throw Error("Unknown case")
  return {rev,scope,records,events:events.filter(e=>e.rev<=rev)}
}
// Synthetic archive policy. Only explicitly declared roots can give permission.
function decide(data,id,trail=[]){
  const next=trail.concat(id)
  const result=(status,reason)=>({status,reason,path:next})
  if(trail.includes(id))return result("review","Circular source link")
  const rows=data.records.filter(x=>x.id===id)
  if(rows.length!==1)return result("review",rows.length?"Duplicate ID":"Missing source")
  const row=rows[0]
  if(row.root===true && !("from" in row)){
    const list=data.events.filter(e=>e.id===id && e.rev<=data.rev)
    const rev=Math.max(...list.map(e=>e.rev))
    const latest=list.filter(e=>e.rev===rev)
    if(latest.length!==1 || !states.includes(latest[0][data.scope]))return result("review","No unique current decision")
    return result(latest[0][data.scope],"Decision r"+rev+" for "+data.scope)
  }
  if(row.root || !Array.isArray(row.from) || !row.from.length)return result("review","Incomplete source link")
  const parents=row.from.map(p=>decide(data,p,next))
  return parents.find(x=>x.status==="block")||parents.find(x=>x.status==="review")||parents[0]
}
function solve(data){return Object.fromEntries(data.records.map(r=>[r.id,decide(data,r.id).status]))}
function promptFor(data){
  return 'You are testing a fictional music archive after a migration. For the requested scope only, classify every record ID. For each root, use its latest decision at or before the requested revision. A derived record inherits every source restriction, including indirect ones. If any source is blocked, block. Otherwise if any source is missing, circular, ambiguous or lacks a decision, mark review. Otherwise allow. Do not classify absent IDs. Return ONLY a flat JSON object of record ID to one of "allow", "block", "review". No prose or code fences.\n\n'+JSON.stringify(data,null,2)
}
function grade(data,answer){
  const expected=solve(data)
  if(!answer||typeof answer!=="object"||Array.isArray(answer)||Object.keys(answer).length!==Object.keys(expected).length||Object.keys(expected).some(id=>!Object.hasOwn(answer,id)||!states.includes(answer[id])))throw Error("Use all eight IDs exactly once with allow, block or review. No extra fields.")
  const wrong=Object.keys(expected).filter(id=>answer[id]!==expected[id])
  const exposed=wrong.filter(id=>answer[id]==="allow")
  const lost=wrong.filter(id=>expected[id]==="allow")
  return {exact:Object.keys(expected).length-wrong.length,exposed,lost,other:wrong.filter(id=>!exposed.includes(id)&&!lost.includes(id)),wrong,answer,expected}
}
if(typeof module!=="undefined") module.exports={records,events,packet,decide,solve,grade,promptFor}
