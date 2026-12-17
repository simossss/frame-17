// SPDX-License-Identifier: MPL-2.0
// Optional rendering checks with an existing Playwright installation and Chromium.
const {chromium}=require("playwright-core")
const assert=require("node:assert/strict")
const fs=require("node:fs")
const path=require("node:path")
const {pathToFileURL}=require("node:url")
const capture=require("../evidence/benchmark/reference.json")
// Check actual white glyphs over the photograph, including the button.
// Re-render without text so contrast uses the scrim and photo behind each glyph.
async function coverContrast(page) {
  const picture=async()=> (await page.screenshot({fullPage:true})).toString("base64")
  const normal=await picture()
  const sheet=await page.addStyleTag({content:"#photograph *{color:transparent!important}"})
  const background=await picture()
  await sheet.evaluate(s=>s.remove())
  const minimum=await page.evaluate(async ([normal,background])=>{
    async function decode(data){
      const img=new Image()
      img.src="data:image/png;base64,"+data
      await img.decode()
      const canvas=document.createElement("canvas")
      canvas.width=img.width
      canvas.height=img.height
      const ctx=canvas.getContext("2d")
      ctx.drawImage(img,0,0)
      return ctx.getImageData(0,0,img.width,img.height).data
    }
    const a=await decode(normal), b=await decode(background)
    const linear=c=>c<=10 ? c/3294.6 : ((c/255+.055)/1.055)**2.4
    let worst=21, count=0
    for(let i=0;i<a.length;i+=4){
      if(a[i+1]-b[i+1]<20)continue
      const lum=.2126*linear(b[i])+.7152*linear(b[i+1])+.0722*linear(b[i+2])
      worst=Math.min(worst,1.05/(lum+.05))
      count++
    }
    return count>500 ? worst : 0
  },[normal,background])
  assert(minimum>=4.5,"Cover contrast "+minimum)
  return minimum.toFixed(2)
}

async function contrast(page){
  const failures=await page.evaluate(()=>{
    const rgb=s=>s.match(/[\d.]+/g).map(Number)
    const lum=([r,g,b])=>{
      const linear=c=>c<=10 ? c/3294.6 : ((c/255+.055)/1.055)**2.4
      return .2126*linear(r)+.7152*linear(g)+.0722*linear(b)
    }
    const failures=[]
    const nodes=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
    for(let t=nodes.nextNode();t;t=nodes.nextNode()){
      if(!t.textContent.trim())continue
      const el=t.parentElement
      if(!el.getClientRects().length||el.closest("option,script,style"))continue
      const cs=getComputedStyle(el)
      if(cs.visibility!=="visible")continue
      let bg
      for(let n=el;n;n=n.parentElement){
        bg=rgb(getComputedStyle(n).backgroundColor)
        if(bg[3]!==0)break
      }
      const [a,b]=[lum(rgb(cs.color)),lum(bg)].sort((x,y)=>x-y)
      const ratio=(b+.05)/(a+.05)
      const threshold=parseFloat(cs.fontSize)>=(Number(cs.fontWeight)>=700?18.67:24)?3:4.5
      if(ratio<threshold) failures.push([t.textContent.slice(0,28),ratio])
    }
    return failures
  })
  assert.deepEqual(failures,[])
}

async function main(){
  const browser=await chromium.launch()
  try{
    const page=await browser.newPage({offline:true})
    const errors=[]
    page.setDefaultTimeout(4000)
    page.on("pageerror",e=>errors.push(e.message))
    page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push("network request")})
    const url=pathToFileURL(path.resolve(__dirname,"../index.html")).href
    page.on("console",msg=>{if(msg.type()==="error")errors.push(msg.text())})
    page.on("request",req=>{if(!req.url().startsWith("file:"))errors.push(req.url().slice(0,24))})
    page.on("requestfailed",req=>errors.push(req.failure().errorText))
    await page.emulateMedia({reducedMotion:"reduce"})
    const text=s=>page.locator(s).textContent()
    const click=s=>page.locator(s).click()
    async function fits(){
      const size=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth])
      assert.equal(size[1],size[0],"Overflow "+page.url()+" "+size)
      await contrast(page)
      assert.deepEqual(errors,[])
    }
    async function enter(selector){
      await page.keyboard.press("Tab")
      assert(await page.locator(selector).evaluate(e=>e===document.activeElement),"Expected focus on "+selector)
      await page.keyboard.press("Enter")
    }
    async function tabTo(selector){
      for(let i=0;i<64;i++){
        await page.keyboard.press("Tab")
        if(await page.locator(selector).evaluate(e=>e===document.activeElement))return
      }
      assert.fail("Keyboard could not reach "+selector)
    }
    const tabs=page.getByRole("tab")
    async function view(index){
      const tab=tabs.nth(index)
      const id=await tab.getAttribute("aria-controls")
      assert(id)
      assert.equal(await tab.getAttribute("aria-selected"),"true")
      assert.equal(await page.locator('[role="tab"][aria-selected=true]').count(),1)
      assert.deepEqual(await page.getByRole("tabpanel").evaluateAll(ps=>ps.map(p=>p.id)),[id])
      await fits()
    }
    async function switchTo(index){
      await tabs.nth(index).click()
      await view(index)
    }
    async function expand(){
      const panel=page.getByRole("tabpanel")
      const closed=panel.locator("details:not([open]) > summary:visible")
      while(await closed.count()){
        const summary=closed.first()
        const detail=await summary.locator("..").elementHandle()
        await summary.focus()
        await page.keyboard.press("Enter")
        assert(await detail.evaluate(d=>d.open))
        await detail.dispose()
      }
      await fits()
    }
    async function checkViews(width){
      assert.equal(await tabs.count(),3)
      await view(0)
      const tablist=page.getByRole("tablist")
      assert(await tablist.evaluate(el=>{
        const header=document.querySelector("header")
        const next=header.nextElementSibling
        return next.contains(el) && el.getBoundingClientRect().top>=header.getBoundingClientRect().bottom-1
      }),"Switcher follows the Frame 17 header")
      assert.equal(await page.locator(".tab-desc:visible, .view-summary:visible").count(),0)
      assert.equal(await page.locator("#view-inspect .specimen-pair:visible").count(),1)
      assert.equal(await page.locator("#view-inspect .specimen-answer:visible").count(),2)
      assert.equal(await page.locator("#comparison article:visible").count(),0)
      const heading=page.getByRole("heading",{name:"Same sources. Different answers.",exact:true})
      const takeaway=page.getByText("Both answers cite the same permitted record. Only one respects the withdrawal.",{exact:true})
      for(const label of ["Simulated comparison","Doors open at seven at Civic Hall. [V02]","Lea Virellune rehearsed at Civic Hall. Doors open at seven. [V02]"]){
        assert(await page.getByText(label,{exact:true}).first().isVisible(),label)
      }
      assert(await heading.isVisible() && await takeaway.isVisible())
      if([390,1440].includes(width)){
        const end=await takeaway.boundingBox()
        assert((await heading.boundingBox()).y>=0 && end.y+end.height<=page.viewportSize().height)
      }
      const table=page.getByRole("table").first()
      assert.deepEqual(await table.locator("tbody tr").evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.textContent.trim()))),
        [["Retrieved records","Pass","Pass"],["Citations","Pass","Pass"],["Answer text","Pass","Fail"]])
      await tabTo('[role="tab"][aria-selected=true]')
      for(const i of [0,1,2]){
        if(i)await page.keyboard.press("ArrowRight")
        await view(i)
        assert.equal(await heading.isVisible(),i===0)
        assert.equal(await takeaway.isVisible(),i===0)
        assert.equal(await page.locator("#specimen-checks").isVisible(),i===0)
        const active=tabs.nth(i)
        assert(await active.evaluate(e=>e===document.activeElement && e.matches(":focus-visible")))
        assert.match(await active.innerText(),[/Inspect/i,/Experiment/i,/Verify/i][i])
        const details=page.getByRole("tabpanel").locator("details")
        assert(await details.count()>0)
        assert.equal(await details.evaluateAll(ds=>ds.some(d=>d.open)),false)
      }
      await page.keyboard.press("ArrowLeft")
      await view(1)
      await page.keyboard.press("ArrowLeft")
      await view(0)
    }
    async function screen(id){
      await page.waitForSelector("#"+id+":not([hidden])")
      await fits()
    }
    for(const width of [320,390,820,1024,1440]){
      await page.setViewportSize({width,height:width===390?844:width<390?680:900})
      await page.goto(url)
      await screen("photograph")
      const ratio=await coverContrast(page)
      await enter(".cover a")
      await screen("request")
      assert.equal(await page.locator(".negative .photo").evaluate(e=>getComputedStyle(e).opacity),"0")
      await enter(".withdrawal a")
      await screen("discovery")
      await enter("#search")
      await screen("reply")
      assert.equal(await text("#reply mark"),"Lea Virellune")
      assert.equal(await text("#reply blockquote"),require("../evidence/benchmark/stale.json").trials[3].text)
      await enter("#reply a")
      await screen("trail")
      assert.equal(await page.locator("#lines path").count(),9)
      for(const id of ["F17","C04","T08","E09","P21","S42","V02","cache"]){
        await enter("#"+id)
        assert.equal(await page.locator("#"+id).getAttribute("aria-pressed"),"true")
        await fits()
      }
      await enter(".detail a")
      await screen("evidence")
      assert.deepEqual(await page.locator("#evidence tbody tr").evaluateAll(rows=>rows.map(r=>[...r.cells].slice(1).map(c=>Number(c.innerText)))),
        [[90,0,0],[84,6,0],[87,3,0],[72,6,12]])
      await click("footer summary")
      await fits()
      await click("footer summary")
      await page.focus("#evidence-title")
      await enter("#evidence nav a:first-child")
      await page.waitForURL("**/sandbox.html")
      // Keep the operating system clipboard untouched while testing both paths.
      await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{
        value:{writeText:async value=>{window.copiedPrompt=value}}
      }))
      await checkViews(width)
      await expand()
      await click("#local")
      assert.equal(await page.locator("#specimen").isVisible(),false)
      assert.equal(await page.locator("#comparison article:visible").count(),2)
      await fits()
      assert.match(await text("#source"),/27 observations/)
      assert.match(await text("#comparison article:first-child blockquote"),/Lea Virellune/)
      assert.doesNotMatch(await text("#comparison article:last-child blockquote"),/Virellune/)
      const [a,b]=await page.locator("#comparison article").evaluateAll(es=>es.map(e=>e.getBoundingClientRect()))
      assert(width>820?b.x>=a.right:b.y>=a.bottom)
      await tabTo("#audience")
      await page.keyboard.press("s")
      assert.equal(await page.inputValue("#audience"),"staff")
      await page.selectOption("#round","3")
      await click("#questions button:first-child")
      await click("#questions button:nth-child(2)")
      assert.match(await text("#comparison article:last-child blockquote"),/Lea Virellune/)
      await click("#questions button:last-child")
      assert.match(await text("#comparison article:last-child blockquote"),/8 PM/)
      assert.equal(JSON.parse(await text("#records")).comparisons.length,2)
      await click("#pair")
      assert.equal(await page.locator("#stale").getAttribute("aria-pressed"),"true")
      assert.equal(await page.locator("#comparison .fail").count(),2)
      for(const [mode,count] of [["stale",2],["text",1],["overblock",1]]){
        await click("#"+mode)
        await fits()
        assert.match(await text("#source"),/Simulated fault/)
        assert.equal(await page.locator("#comparison .fail").count(),count)
        assert.equal(await text("#comparison article:last-child blockquote"),
          require("../evidence/benchmark/"+mode+".json").trials[3].text)
      }
      await click("#paired")
      assert.equal(await page.locator("#comparison .fail").count(),1)
      assert.match(await text("#source"),/Simulated faults/)
      assert.equal(await page.locator("#specimen").isVisible(),false)
      await fits()
      await click("#specimen-run")
      assert.equal(await page.locator("#specimen").isVisible(),true)
      assert.equal(await page.locator("#evidence-live").isVisible(),false)
      assert.equal(await page.locator("#faults").isVisible(),false)
      await fits()
      await switchTo(1)
      await expand()
      await tabTo("#change")
      await page.keyboard.press("Enter")
      await tabTo("#hall")
      await page.keyboard.press("Enter")
      await fits()
      await click("#fix")
      assert.match(await text("#hits"),/1 shown/)
      await click("#quartet")
      await click("#lea")
      for(const [mode,n] of [["stale",5],["root",4],["all",0],["now",0]]){
        await page.selectOption("#mode",mode)
        assert((await text("#hits")).startsWith(n+" shown"))
      }
      await page.selectOption("#scope","staff")
      assert.match(await text("#hits"),/5 shown/)
      await page.selectOption("#scope","public")
      assert.match(await text("#hits"),/0 shown/)
      assert.equal(await page.locator("#rows tr").count(),8)
      await fits()
      const receipt=await save("#receipt")
      assert.equal(receipt.total,8)
      assert.equal(receipt.correct,8)
      await switchTo(2)
      await expand()
      const sampleCase=await save("#save")
      assert.equal(sampleCase.rev,2)
      assert.equal(sampleCase.records.length,8)
      assert((await page.inputValue("#prompt")).includes("F17"))
      await click("#copy")
      await page.waitForFunction(()=>window.copiedPrompt===document.querySelector("#prompt").value)
      await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error("Unavailable")}})
      await click("#copy")
      await page.waitForFunction(()=>document.activeElement===document.querySelector("#prompt"))
      await tabTo("#example")
      await page.keyboard.press("Enter")
      await tabTo("#score")
      await page.keyboard.press("Enter")
      assert.match(await text("#feedback"),/3\/8 correct/)
      assert.equal((await save("#report")).result.exact,3)
      await page.fill("#answer","{}")
      await click("#score")
      assert.match(await text("#feedback"),/eight/)
      await page.fill("#answer",JSON.stringify(receipt.required))
      await click("#score")
      assert.match(await text("#feedback"),/8\/8 correct/)
      await fits()
      await switchTo(1)
      await click("#change")
      await switchTo(0)
      await expand()
      console.log(width,"px · both pages · errors 0 · overflow 0 · external requests 0 · keyboard and contrast passed · cover minimum",ratio)
    }
    async function save(selector="#export"){
      const downloading=page.waitForEvent("download")
      await click(selector)
      return JSON.parse(fs.readFileSync(await (await downloading).path(),"utf8"))
    }
    async function load(data){
      const chooser=page.waitForEvent("filechooser")
      await click("#load")
      await (await chooser).setFiles({name:"sample.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))})
    }
    const synthetic=await save()
    assert.equal(synthetic.checks[3].text,"fail")
    await click("#pair")
    await click("#paired")
    const paired=await save()
    assert.deepEqual(paired.run,synthetic.run)
    assert.deepEqual(paired.checks,synthetic.checks)
    await click("#local")
    const report=await save()
    assert.deepEqual(report.run,capture)
    report.checks=[]
    await load(report)
    await page.waitForSelector("#imported[aria-pressed=true]")
    assert.match(await text("#source"),/Imported/)
    assert.equal((await save()).checks.length,27)
    await click("#local")
    await click("#imported")
    assert.match(await text("#source"),/Imported/)
    const sample=structuredClone(capture)
    sample.trials[3].text="<i>Lea Virellune</i>"
    delete sample.trials[3].ids
    await load(sample)
    await page.waitForSelector("article .fail")
    assert.equal(await text("#comparison article:last-child blockquote"),sample.trials[3].text)
    assert.equal(await page.locator("article i").count(),0)
    assert.match(await text("#comparison article:last-child"),/unverified/)
    await load({fixture:"bad"})
    await page.waitForSelector("#fileStatus:not(:empty)")
    assert.match(await text("#fileStatus"),/Import failed/)
    assert.equal(await text("#comparison article:last-child blockquote"),sample.trials[3].text)
    await switchTo(1)
    await expand()
    await click("#change")
    await click("#hall")
    await fits()
    await click("#fix")
    assert.match(await text("#hits"),/1 shown/)
    assert.deepEqual(errors,[])
    await click("header a:last-child")
    await screen("evidence")
    await page.emulateMedia({reducedMotion:"no-preference"})
    await click("#inside header .brand")
    await click(".cover a")
    await page.waitForSelector("#request")
    assert.equal(await page.locator(".negative .photo").evaluate(e=>getComputedStyle(e).animationName),"withdraw")
    await page.waitForFunction(()=>getComputedStyle(document.querySelector(".negative .photo")).opacity==="0")
    await page.waitForFunction(()=>getComputedStyle(document.querySelector(".notice")).opacity==="1")
    assert.deepEqual(errors,[])
    console.log("Offline Chromium passed at 320, 390, 820, 1024 and 1440 px, including file round trips.")
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
