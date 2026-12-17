// SPDX-License-Identifier: MPL-2.0
// The saved reply is an experiment intervention outside the catalogue.
const byId = id => document.getElementById(id)
const pages = ["photograph", "request", "discovery", "trail", "evidence"]
const map = byId("map")
const sources = new Map(records.map(r => [r.id, r.from || []]))
sources.set("cache", CACHE_HERE)
const publicPolicy = solve(packet(2, "public"))
const entries = {
  F17: [1,1,"Photograph","photo-node","", "Archive staff can keep this negative for research, while revoking public access requires withdrawing every downstream record derived from it."],
  C04: [3,1,"Crop","photo-node","", "Although stored as a separate file under a new filename, this cropped portrait inherits the original photograph’s public restriction."],
  T08: [2,2,"Caption","sheet","It", "Written directly from the photograph on a separate branch from the crop, this Italian catalog caption still names the musician."],
  E09: [3,2,"Translation","sheet","En", "The English translation carries her name forward and traces back to the original photograph through the Italian caption."],
  P21: [3,3,"Poster","sheet","8\nPM", "Cleared under its own permission, the concert poster supplies the 8 PM start time to both the search preview and the venue listing."],
  S42: [4,2,"AI preview","snippet","", "Because this generated preview blends the crop, the translation, and the concert poster, a restriction on any single source withholds the entire record."],
  V02: [4,3,"Venue listing","snippet","", "Derived solely from the permitted concert poster, the venue listing stays online so visitors can still see that the Civic Hall concert starts at 8 PM."],
  cache: [5,2,"Cached answer","snippet","", "Generated before the withdrawal from both the preview and the venue listing, this cached reply was deliberately replayed after the preview was pulled."]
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
  const state = policy === "block" ? "Withheld from public view" : "Remains public"
  byId("caption").textContent = entries[id][2]+" · "+(id==="cache" ? "Simulated cache failure" : state)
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
