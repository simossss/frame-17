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
      for(let i=0;i<36;i++){
        await page.keyboard.press("Tab")
        if(await page.locator(selector).evaluate(e=>e===document.activeElement))return
      }
      assert.fail("Keyboard could not reach "+selector)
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
      await fits()
      await page.keyboard.press("Tab")
      await page.keyboard.press("Tab")
      await enter("#showRun")
      await fits()
      assert.match(await text("#source"),/27 observations/)
      assert.match(await text("article:first-child blockquote"),/Lea Virellune/)
      assert.doesNotMatch(await text("article:last-child blockquote"),/Virellune/)
      const [a,b]=await page.locator("article").evaluateAll(es=>es.map(e=>e.getBoundingClientRect()))
      assert(width>820?b.x>=a.right:b.y>=a.bottom)
      await tabTo("#audience")
      await page.keyboard.press("s")
      assert.equal(await page.inputValue("#audience"),"staff")
      await page.selectOption("#round","3")
      await click("#questions button:nth-child(2)")
      assert.match(await text("article:last-child blockquote"),/Lea Virellune/)
      await click("#questions button:last-child")
      assert.match(await text("article:last-child blockquote"),/8 PM/)
      await click("#pair")
      assert.equal(await page.locator(".fail").count(),1)
      assert.match(await text("#source"),/Synthetic controls/)
      for(const [mode,count] of [["stale",2],["text",1],["overblock",1]]){
        await click("#"+mode)
        await fits()
        assert.match(await text("#source"),/Synthetic control/)
        assert.equal(await page.locator(".fail").count(),count)
        assert.equal(await text("article:last-child blockquote"),
          require("../evidence/benchmark/"+mode+".json").trials[3].text)
      }
      await click("#paired")
      await fits()
      await tabTo("#change")
      await page.keyboard.press("Enter")
      await tabTo("#hall")
      await page.keyboard.press("Enter")
      await fits()
      await click("#fix")
      assert.match(await text("#hits"),/1 shown/)
      await tabTo("#example")
      await page.keyboard.press("Enter")
      await page.keyboard.press("Shift+Tab")
      await page.keyboard.press("Enter")
      assert.match(await text("#feedback"),/correct/)
      await fits()
      await click("#change")
      console.log(width,"px · both pages · errors 0 · overflow 0 · external requests 0 · keyboard and contrast passed · cover minimum",ratio)
    }
    async function save(){
      const downloading=page.waitForEvent("download")
      await click("#export")
      return JSON.parse(fs.readFileSync(await (await downloading).path(),"utf8"))
    }
    async function load(data){
      await page.setInputFiles("#file",{name:"sample.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))})
    }
    const synthetic=await save()
    assert.equal(synthetic.checks[3].text,"fail")
    await click("#local")
    const report=await save()
    assert.deepEqual(report.run,capture)
    report.checks=[]
    await load(report)
    await page.waitForSelector("#imported[aria-pressed=true]")
    assert.match(await text("#source"),/Imported/)
    assert.equal((await save()).checks.length,27)
    const sample=structuredClone(capture)
    sample.trials[3].text="<i>Lea Virellune</i>"
    delete sample.trials[3].ids
    await load(sample)
    await page.waitForSelector("article .fail")
    assert.equal(await text("article:last-child blockquote"),sample.trials[3].text)
    assert.equal(await page.locator("article i").count(),0)
    assert.match(await text("article:last-child"),/unverified/)
    await load({fixture:"bad"})
    await page.waitForSelector("#fileStatus:not(:empty)")
    assert.match(await text("#fileStatus"),/Import failed/)
    assert.equal(await text("article:last-child blockquote"),sample.trials[3].text)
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
