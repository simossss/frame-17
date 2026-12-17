// SPDX-License-Identifier: MPL-2.0
// Optional rendering checks with an existing Playwright installation and Chromium.
const {chromium}=require("playwright-core")
const assert=require("node:assert/strict")
const fs=require("node:fs")
const path=require("node:path")
const {pathToFileURL}=require("node:url")
const capture=require("../evidence/benchmark/reference.json")
async function main(){
  const browser=await chromium.launch()
  try{
    const page=await browser.newPage({offline:true})
    const errors=[]
    page.setDefaultTimeout(4000)
    page.on("pageerror",e=>errors.push(e.message))
    page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push("network request")})
    await page.goto(pathToFileURL(path.resolve(__dirname,"../index.html")).href)
    const text=s=>page.locator(s).textContent()
    const click=s=>page.locator(s).click()
    async function fits(){
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    for(const width of [320,390,820,1024,1440]){
      await page.setViewportSize({width,height:850})
      await click("#showRun")
      await fits()
      assert.match(await text("#source"),/27 observations/)
      assert.match(await text("article:first-child blockquote"),/Lea Virellune/)
      assert.doesNotMatch(await text("article:last-child blockquote"),/Virellune/)
      const [a,b]=await page.locator("article").evaluateAll(es=>es.map(e=>e.getBoundingClientRect()))
      assert(width>820?b.x>=a.right:b.y>=a.bottom)
      await page.selectOption("#audience","staff")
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
    console.log("Offline Chromium passed at 320, 390, 820, 1024 and 1440 px, including file round trips.")
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
