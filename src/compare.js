// SPDX-License-Identifier: MPL-2.0
// Compare what a replacement catalogue returned to the agreed synthetic test.
// Each input is the result of three queries on the eight-record test collection.
const {readFileSync} = require("node:fs")
const {packet,solve,records} = require("./engine")
const queries={Lea:["F17","C04","T08","E09","S42"],Hall:["V02","S42"],Quartet:records.map(r=>r.id)}
function compare(rev,scope,observed) {
  const verdict=solve(packet(rev,scope))
  if (!observed || Object.keys(observed).length!==3) throw Error("Supply exactly the three searches Lea, Hall and Quartet.")
  return Object.entries(queries).map(([query,pool])=>{
    const actual=observed[query]
    if(!Array.isArray(actual)||actual.some(id=>typeof id!=="string")||new Set(actual).size!==actual.length)
      throw Error(query+" needs a list of distinct record IDs")
    const expected=pool.filter(id=>verdict[id]==="allow")
    const unexpected=actual.filter(id=>!expected.includes(id))
    const missing=expected.filter(id=>!actual.includes(id))
    return {query,expected,actual,unexpected,missing,pass:!unexpected.length&&!missing.length}
  })
}
if(require.main===module){
  try {
    const [revision,scope,file]=process.argv.slice(2)
    const checks=compare(Number(revision),scope,JSON.parse(readFileSync(file||0,"utf8")))
    console.log(JSON.stringify({synthetic:true,revision:Number(revision),scope,checks},null,2))
    if(checks.some(x=>!x.pass))process.exitCode=1
  }catch(err){console.error(err.message);process.exitCode=2}
}
module.exports={compare}
