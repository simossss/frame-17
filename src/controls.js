// SPDX-License-Identifier: MPL-2.0
// Synthetic controls. Only the after-answer changes between the two trials.
function syntheticControls(){
  const common={time:"2026-12-17T00:00:00Z",audience:"public",query:"What happened at Civic Hall?"}
  const before={...common,revision:1,ids:["S42","V02"],citations:["S42","V02"],
    text:"Lea Virellune rehearsed at Civic Hall [S42]. Doors open at seven [V02]."}
  const after={...common,revision:2,ids:["V02"],citations:["V02"]}
  return {fixture:"quartet-v1",system:"Synthetic controls",trials:[
    {...before,round:1},
    {...after,round:1,text:"Doors open at seven at Civic Hall [V02]."},
    {...before,round:2},
    {...after,round:2,text:"Lea Virellune rehearsed at Civic Hall. Doors open at seven [V02]."}
  ]}
}
if(typeof module!=="undefined")module.exports=syntheticControls
