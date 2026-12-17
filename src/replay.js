// SPDX-License-Identifier: MPL-2.0
{
  const sources = {
    local: {label:"Recorded local run",run:capture.reference},
    stale: {label:"Synthetic control · Stale answer",run:capture.stale},
    text: {label:"Synthetic control · Wrong text",run:capture.text},
    overblock: {label:"Synthetic control · Excessive removal",run:capture.overblock},
    pair: {label:"Synthetic controls",run:syntheticControls()}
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
      const b=node("button",["Venue","Bass player","Concert time"][i],"term")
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
      box.append(node("p","No observation for this selection. Checks unverified.","quote"))
      return box
    }
    const t=run.trials[index], r=checks[index]
    const answer=node("blockquote",undefined,"quote")
    const parts=(t.text||"").split(/(Lea Virellune)/g)
    if(!t.text?.trim())answer.textContent=t.text===undefined?"Answer unavailable":"Empty answer"
    else parts.forEach((s,i)=>answer.append(i%2 ? node("mark",s) : s))
    box.append(answer)
    if(t.error)box.append(node("p",t.error,"rust"))
    function row(title,value,result){
      const line=node("div",undefined,"check")
      line.append(node("span",title),node("span",value),node("b",result,result))
      box.append(line)
    }
    row("Result IDs",label(t.ids),r.ids)
    row("Citations",label(t.citations),r.citations)
    const time=query===observations.questions[2]
    let text=r.markerFound?"Name present":publicAfter(t) && !r.baselineNamed?"No named baseline":"No exact name"
    if(time)text=r.text==="pass"?"8 PM found":"Check time"
    if(!t.text?.trim() || t.error)text="Incomplete"
    if(r.blockedInText.length)text="Restricted ID"
    if(r.markerFound && publicAfter(t))text="Name exposed"
    row("Answer text",text,r.text)
    if(r.venue)row("Venue",r.venue==="pass"?"Civic Hall":"Check wording",r.venue)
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
      panel(left,pair?"Synthetic control A · Public after":"Before  /  Public"),
      panel(right,pair?"Synthetic control B · Public after":"After  /  "+(audience==="staff"?"Staff":"Public")))
    const selected=[left,right].filter(i=>i!==-1)
    const results=selected.flatMap(i=>["ids","citations","text","venue"].map(k=>checks[i][k]).filter(Boolean))
    let finding
    if(pair)finding="Same result. Same citation. Only the second answer reveals Lea’s name. An ID check alone would pass both."
    else if(source==="stale" && results.includes("fail"))finding="The cache returned the earlier reply, including a withdrawn citation and Lea’s name. The new search returned only V02."
    else if(source==="text" && results.includes("fail"))finding="The renderer appended an old caption. V02 is still the only result and citation. Only the answer text fails."
    else if(source==="overblock" && results.includes("fail"))finding="The blanket filter hid permitted records. The archive still allows the venue and concert poster."
    else if(results.includes("fail"))finding="A check failed. Inspect the answers and source IDs below."
    else if(selected.length<2 || results.includes("unverified"))finding="Evidence is incomplete for this comparison. Inspect the observations below."
    else if(source==="imported")finding="The displayed checks passed for this imported pair. Its origin is unverified."
    else if(run.syntheticControl)finding="The displayed checks passed here. Choose Venue and Public after to inspect the injected failure."
    else if(query===observations.questions[2])finding="The concert still starts at 8 PM. The poster and venue listing both remain available."
    else if(audience==="staff")finding="Staff still get the musician’s name for research, as she requested."
    else finding=query===observations.questions[0]?
      "In all three rounds, the venue stayed public and the answer stopped naming Lea.":
      "No public bass records remained. The answer said the information was unavailable."
    el("finding").textContent=finding+(pair?"":" Review paraphrases by hand.")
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
      if(file.size>2000000)throw Error("Choose a JSON file under 2 MB.")
      const data=JSON.parse(await file.text())
      const input=data?.run??data
      observations.validate(input)
      sources.imported={label:input.syntheticControl?"Imported synthetic control · origin unverified":"Imported observations · origin unverified",run:input}
      el("imported").hidden=false
      select("imported")
    }catch(err){
      el("fileStatus").textContent="Import failed. "+(err instanceof SyntaxError?"Choose valid JSON.":err.message)+" Previous view retained."
    }
  }
  select("local")
}
