// SPDX-License-Identifier: MPL-2.0
const fs=require("node:fs")
const {score}=require("./observations")
try{
  const run=JSON.parse(fs.readFileSync(process.argv[2],"utf8"))
  const checks=score(run)
  const outcomes=checks.flatMap(r=>[r.ids,r.citations,r.text,r.venue].filter(Boolean))
  console.log(JSON.stringify({source:"Saved observations",run,checks},null,2))
  if(outcomes.includes("fail"))process.exitCode=1
  else if(outcomes.includes("unverified"))process.exitCode=3
}catch(err){
  console.error("Cannot score this observation file. Check the quartet-v1 format.")
  process.exitCode=2
}
