// SPDX-License-Identifier: MPL-2.0
const {packet,solve,grade,promptFor}=require("./engine")
const fs=require("node:fs")
const [mode,revision,scope,file]=process.argv.slice(2)
try{
  if(!["packet","prompt","reference","grade"].includes(mode))throw Error("Usage: node drill.js packet|prompt|reference|grade 1|2 public|staff [response.json]")
  const data=packet(Number(revision),scope)
  if(mode==="prompt")console.log(promptFor(data))
  else {
    const output=mode==="grade"?grade(data,JSON.parse(fs.readFileSync(file||0,"utf8"))):mode==="reference"?solve(data):data
    console.log(JSON.stringify(output,null,2))
    if(mode==="grade"&&output.wrong.length)process.exitCode=1
  }
}catch(error){console.error(error.message);process.exitCode=2}
