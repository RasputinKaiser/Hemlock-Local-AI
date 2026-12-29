'use strict';
// A rejected proposal only. No access to model, prompt, evaluation labels or file system.
// A strict JSON object from the host is input. An empty list grants no permission.
const keys = (obj,names) => obj !== null && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===names.length && names.every(k=>Object.hasOwn(obj,k))
function inspectRejectedSpan(command, earliest, latest) {
  if(!Number.isInteger(earliest)||!Number.isInteger(latest)||earliest<0||earliest>latest||latest>447) throw new Error('range')
  if(!keys(command,['command','input'])||command.command!=='model.spans')return null
  const violations=[]
  const issue=(option,field,why,extra={})=>violations.push({option,field,why,...extra})
  const a=command.input?.options
  if(!keys(command.input,['options'])||!Array.isArray(a)||a.length<1||a.length>3)
    issue(null,'input.options','Submit one to three options as an array.',{received:Array.isArray(a)?a.length:null})
  else {
    const first=new Map()
    a.forEach((item,i)=>{
      if(!keys(item,['index','text','margin','prediction'])) {
        issue(i,'option','Include only index, text, margin and prediction.')
        return
      }
      const {text,index,margin,prediction}=item
      const bounded=Number.isInteger(index)&&index>=earliest&&index<=latest
      if(!bounded)issue(i,'index','Use an integer in the editable interval.',{min:earliest,max:latest})
      if(typeof text!=='string'||text.length>48||!/^(?: ?[A-Za-z]+)(?: [A-Za-z]+)*$/.test(text)||/[\r\n]/.test(text))
        issue(i,'text','Use English letters and single spaces. At most 48 characters. A leading space is allowed.')
      else {
        const count=text.trim().split(' ').length
        if(count>4)issue(i,'text','Too many words.',{words:count,max:4})
        if(bounded){
          const id=index+'|'+text
          if(first.has(id))issue(i,'text','Same position and words as a previous option. Changing only margin does not make it distinct.',{duplicateOf:first.get(id)})
          else first.set(id,i)
        }
      }
      if(!Number.isFinite(margin)||margin<.35||margin>1.5)issue(i,'margin','Use a number from 0.35 through 1.5.')
      if(typeof prediction!=='string'||!prediction.trim()||Array.from(prediction).length>280)
        issue(i,'prediction','Include a short, nonempty forecast under 200 characters.')
    })
  }
  if(!violations.length)return null
  return {schema:'hemlock.span.feedback.v1',rejected:true,violations,
    advice:'No changes were made. Replace the invalid options. One option is sufficient. A short phrase still needs a token check. You can also decline.'}
}
module.exports={inspectRejectedSpan}
if(require.main===module){
  const fs=require('node:fs')
  const b=fs.readFileSync(0)
  if(b.length>18000)throw new Error('limit')
  const {value,earliest,latest}=JSON.parse(b)
  process.stdout.write(JSON.stringify(inspectRejectedSpan(value,earliest,latest)))
}
