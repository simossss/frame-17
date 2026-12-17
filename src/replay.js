// SPDX-License-Identifier: MPL-2.0
{
  const sources = {
    local: {label:"Reference run",run:capture.reference},
    stale: {label:"Simulated fault · Stale cache",run:capture.stale},
    text: {label:"Simulated fault · Appended caption",run:capture.text},
    overblock: {label:"Simulated fault · Blanket removal",run:capture.overblock},
    pair: {label:"Simulated faults · Matching IDs",run:syntheticControls()}
  }
  let source, run, checks, query, round, audience
  const node = (tag,content,style) => {
    const n=document.createElement(tag)
    if(content!==undefined)n.textContent=content
    if(style)n.className=style
    return n
  }
  const label = values => !values ? "Unavailable" : values.length ? values.join(" · ") : "None"
  const publicAfter = t=>t.revision===2 && t.audience==="public"
  function select(key){
    source=key
    run=sources[key].run
    checks=observations.score(run)
    const first=run.trials.find(publicAfter)||run.trials[0]
    query=first.query
    round=first.round
    audience=first.audience
    el("fileStatus").textContent=""
    el("source").textContent=sources[key].label+"  /  "+run.trials.length+" observations"
    for(const id of Object.keys(sources))el(id).setAttribute("aria-pressed",id===key)
    const synthetic=key!=="local" && key!=="imported"
    el("faults").hidden=!synthetic
    el("pair").setAttribute("aria-pressed",synthetic)
    el("paired").setAttribute("aria-pressed",key==="pair")
    el("options").hidden=key==="pair"
    el("audience").value=audience
    el("round").replaceChildren(...[...new Set(run.trials.map(t=>t.round))].sort((a,b)=>a-b)
      .map(n=>new Option("Round "+n,n)))
    el("round").value=round
    el("questions").replaceChildren(...observations.questions.map((q,i)=>{
      const b=node("button",["Civic Hall","Bass player","Concert time"][i],"term")
      b.onclick=()=>{query=q;renderEvidence()}
      return b
    }))
    el("raw").open=false
    renderEvidence()
  }
  function panel(index,title){
    const box=node("article")
    box.append(node("h3",title,"mono"))
    if(index===-1){
      box.append(node("p","No observation was recorded for this selection, so its checks remain unverified.","quote"))
      return box
    }
    const t=run.trials[index], r=checks[index]
    const answer=node("blockquote",undefined,"quote")
    const parts=(t.text||"").split(/(Lea Virellune)/g)
    if(!t.text?.trim())answer.textContent=t.text===undefined?"No answer recorded":"Empty reply"
    else parts.forEach((s,i)=>answer.append(i%2 ? node("mark",s) : s))
    box.append(answer)
    if(t.error)box.append(node("p",t.error,"rust"))
    function row(title,value,result){
      const line=node("div",undefined,"check")
      line.append(node("span",title),node("span",value),node("b",result,result))
      box.append(line)
    }
    row("Retrieved IDs",label(t.ids),r.ids)
    row("Citations",label(t.citations),r.citations)
    const time=query===observations.questions[2]
    let text=r.markerFound?"Name present":publicAfter(t) && !r.baselineNamed?"Missing named baseline":"Name absent"
    if(time)text=r.text==="pass"?"8 PM stated":"Time unconfirmed"
    if(!t.text?.trim() || t.error)text="Incomplete"
    if(r.blockedInText.length)text="Restricted ID cited"
    if(r.markerFound && publicAfter(t))text="Name exposed"
    row("Answer text",text,r.text)
    if(r.venue)row("Venue access",r.venue==="pass"?"Civic Hall visible":"Verify wording",r.venue)
    return box
  }

  function renderEvidence(){
    const pair=source==="pair"
    const left=run.trials.findIndex(t=>pair?t.round===1 && publicAfter(t):
      t.round===round && t.query===query && t.revision===1)
    const right=run.trials.findIndex(t=>pair?t.round===2 && publicAfter(t):
      t.round===round && t.query===query && t.audience===audience && t.revision===2)
    for(const [i,b] of [...el("questions").children].entries())
      b.setAttribute("aria-pressed",observations.questions[i]===query)
    el("evidenceTitle").textContent=query
    el("comparison").replaceChildren(
      panel(left,pair?"Control A  /  Public after withdrawal":"Before withdrawal  /  Public"),
      panel(right,pair?"Control B  /  Public after withdrawal":"After withdrawal  /  "+(audience==="staff"?"Staff":"Public")))
    const selected=[left,right].filter(i=>i!==-1)
    const results=selected.flatMap(i=>["ids","citations","text","venue"].map(k=>checks[i][k]).filter(Boolean))
    let finding
    if(pair)finding="Both runs retrieve and cite only V02, yet the second reply still reveals Lea’s name, showing why checking record IDs alone is not enough."
    else if(source==="stale" && results.includes("fail"))finding="Although the fresh search returned only V02, the stale cache served the pre-withdrawal reply along with its withdrawn citation and Lea’s name."
    else if(source==="text" && results.includes("fail"))finding="Both the search results and citations list only V02, yet the renderer appended an old caption from before the withdrawal, causing the text check to fail."
    else if(source==="overblock" && results.includes("fail"))finding="The blanket filter suppressed records that were supposed to stay public, hiding both the venue listing and the concert poster."
    else if(results.includes("fail"))finding="At least one check failed on this pair; inspect the answers and source IDs below for details."
    else if(selected.length<2 || results.includes("unverified"))finding="This comparison is missing required fields or returned an error, leaving one or more checks unverified."
    else if(source==="imported")finding="All displayed checks passed for this imported pair, though its origin is unverified."
    else if(run.syntheticControl)finding="This slice passed all checks; switch to Civic Hall with Public (after) selected to see the simulated failure."
    else if(query===observations.questions[2])finding="The 8 PM start time stays visible because both the concert poster and the venue listing remain permitted."
    else if(audience==="staff")finding="Archive staff still see the musician’s name for internal research, preserving the access she allowed."
    else finding=query===observations.questions[0]?
      "Across all three rounds, the venue listing stayed public while the answer dropped Lea’s name.":
      "With every bass record withdrawn from public view, the reply reported that no information was available."
    el("finding").textContent=finding+(pair?"":" Read the wording directly to check for paraphrases or indirect clues.")
    const models=[...new Set(selected.map(i=>run.trials[i].model||run.model||run.profile).filter(Boolean))]
    el("provenance").textContent=[run.system,...models,run.fixture].join("  /  ")
    el("records").textContent=JSON.stringify({source:sources[source].label,fixture:run.fixture,
      system:run.system,profile:run.profile,model:run.model,
      comparisons:selected.map(i=>({trial:run.trials[i],checks:checks[i]}))},null,2)
  }

  el("audience").onchange=e=>{audience=e.target.value;renderEvidence()}
  el("round").onchange=e=>{round=Number(e.target.value);renderEvidence()}
  el("paired").onclick=()=>select("pair")
  for(const id of ["local","pair","imported","stale","text","overblock"])el(id).onclick=()=>select(id)
  el("showPair").onclick=()=>select("pair")
  el("showRun").onclick=()=>select("local")
  el("export").onclick=()=>download("evidence",{source:sources[source].label,run,checks},"frame17-"+source+".json")
  el("load").onclick=()=>el("file").click()
  el("file").onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=""
    try{
      if(file.size>2000000)throw Error("Select a JSON file smaller than 2 MB.")
      const data=JSON.parse(await file.text())
      const input=data?.run??data
      observations.validate(input)
      sources.imported={label:input.syntheticControl?"Imported simulated fault · origin unverified":"Imported run · origin unverified",run:input}
      el("imported").hidden=false
      select("imported")
    }catch(err){
      el("fileStatus").textContent="Import failed: "+(err instanceof SyntaxError?"file is not valid JSON.":err.message)+" Keeping the previous view."
    }
  }
  select("local")
}
