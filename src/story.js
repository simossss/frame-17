// SPDX-License-Identifier: MPL-2.0
// The saved reply is an experiment intervention outside the catalogue.
const byId = id => document.getElementById(id)
const pages = ["photograph", "request", "discovery", "trail", "evidence"]
const map = byId("map")
const sources = new Map(records.map(r => [r.id, r.from || []]))
sources.set("cache", CACHE_HERE)
const publicPolicy = solve(packet(2, "public"))
const entries = {
  F17: [1,1,"Photograph","photo-node","", "The archive can keep the negative for research. Withdrawing public permission also changes what the public may see in every record derived from it."],
  C04: [3,1,"Crop","photo-node","", "The cropped portrait is a separate file. It inherits the photograph’s restrictions even if the archive gives it a different filename."],
  T08: [2,2,"Caption","sheet","It", "The Italian caption names the musician and links directly to the photograph. The crop and caption are separate branches."],
  E09: [3,2,"Translation","sheet","En", "The English translation still names her. Its link to the Italian caption leads back to the original photograph."],
  P21: [3,3,"Poster","sheet","8\nPM", "The concert poster has its own permission. It supplies the concert time and contributes to both the search preview and the venue listing."],
  S42: [4,2,"AI preview","snippet","", "The preview draws on the crop, translation and concert poster. One restricted source is enough to withhold the whole preview."],
  V02: [4,3,"Venue listing","snippet","", "The listing comes from the poster alone. Visitors can still learn that the Civic Hall concert starts at 8 PM."],
  cache: [5,2,"Saved answer","snippet","", "The earlier AI answer cited the preview and the venue listing. In our simulation, the cache reused that answer even after the preview was withdrawn."]
}
let active = "cache"
function draw(){
  if (!map.offsetWidth) return
  const paths = []
  const origin = map.getBoundingClientRect()
  const lineage = new Set()
  function visit(id){
    if (lineage.has(id)) return
    lineage.add(id)
    sources.get(id).forEach(visit)
  }
  visit(active)
  const stacked = getComputedStyle(map).gridTemplateColumns.split(" ").length === 3
  for (const id of Object.keys(entries)) {
    for (const parent of sources.get(id)) {
      const a = byId(parent).getBoundingClientRect(), b = byId(id).getBoundingClientRect()
      const x = (stacked ? a.x+a.width/2 : a.right) - origin.x
      const y = (stacked ? a.bottom : a.y+a.height/2) - origin.y
      const u = (stacked ? b.x+b.width/2 : b.left) - origin.x
      const v = (stacked ? b.top : b.y+b.height/2) - origin.y
      const path = document.createElementNS("http://www.w3.org/2000/svg","path")
      const mid = stacked ? (y+v)/2 : (x+u)/2
      const curve = stacked ? [x,mid,u,mid] : [mid,y,mid,v]
      path.setAttribute("d", "M"+x+","+y+" C"+curve.join(",")+" "+u+","+v)
      path.setAttribute("fill","none")
      path.setAttribute("stroke", lineage.has(id) ? "var(--red)" : "#858585")
      path.setAttribute("stroke-width",lineage.has(id) ? 2 : 1)
      if (id === "cache") path.setAttribute("stroke-dasharray","4 4")
      paths.push(path)
    }
  }
  byId("lines").replaceChildren(...paths)
}
function trace(id){
  active = id
  for (const button of map.querySelectorAll("button"))
    button.setAttribute("aria-pressed", button.id === id)
  const policy = publicPolicy[id]
  const state = policy === "block" ? "Withheld from public view" : "Still public"
  byId("caption").textContent = entries[id][2]+" · "+(id==="cache" ? "Simulated failure" : state)
  byId("description").textContent = entries[id][5]
  draw()
}
for (const [id,[x,y,label,style,glyph]] of Object.entries(entries)){
  const button=document.createElement("button")
  button.id=id
  button.style.setProperty("--x",x)
  button.style.setProperty("--y",y)
  const title=document.createElement("span")
  title.textContent=label
  button.append(title)
  button.className=style
  button.dataset.glyph=glyph
  button.onclick=()=>{
    trace(id)
    const detail=byId("description").getBoundingClientRect()
    const room=button.getBoundingClientRect().top-12
    if(detail.bottom>innerHeight && room>0)
      scrollBy(0,Math.min(room,detail.bottom-innerHeight+16))
  }
  map.append(button)
}
trace(active)
new ResizeObserver(draw).observe(map)

const search = byId("search")
function reveal(show){
  byId("hint").hidden = show
  byId("reply").hidden = !show
  search.setAttribute("aria-expanded",show)
  search.disabled = show
}
search.onclick = () => {
  reveal(true)
  document.querySelector("blockquote").focus({preventScroll:true})
}
function navigate(){
  const index=Math.max(0,pages.indexOf(location.hash.slice(1)))
  byId("inside").hidden=index===0
  pages.forEach((id,i)=>{byId(id).hidden=i!==index})
  byId("previous").href="#"+pages[Math.max(0,index-1)]
  if(index<2) reveal(false)
  if(index===3) trace("cache")
  byId(pages[index]).querySelector("h1,h2").focus({preventScroll:true})
  scrollTo(0,0)
}
window.addEventListener("hashchange", navigate)
navigate()
