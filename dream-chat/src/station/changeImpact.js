// Used by the Windows reader and the host. All offsets and lengths refer to
// the literal draft. Segmentation is a reading aid and never authorizes a write.
const sentences=new Intl.Segmenter('en',{granularity:'sentence'})
function groups(text){
  const seen=new Map()
  for(const part of sentences.segment(text)){
    const line=part.segment.trim()
    if(line)seen.set(line,(seen.get(line)||0)+1)
  }
  return seen
}

export function repeatImpact(original,proposed){
  const a=groups(original),b=groups(proposed)
  const changes=[],lost=[]
  for(const sentence of new Set([...a.keys(),...b.keys()])){
    const before=a.get(sentence)||0,after=b.get(sentence)||0
    if(before===after||Math.max(before,after)<2)continue
    const item={sentence,before,after}
    if(after===0)lost.push(item)
    else changes.push(item)
  }
  return {lostGroups:lost.length,changes:[...lost,...changes]}
}

function count(text,phrase){
  let n=0
  for(let at=text.indexOf(phrase);at>=0;at=text.indexOf(phrase,at+phrase.length))n++
  return n
}
export function validWatch(phrase){
  return typeof phrase==='string'&&phrase.length>0&&phrase.length<=320&&phrase.trim().length>0&&phrase.isWellFormed()
}
export function validKeeper(phrase,count){
  return validWatch(phrase)&&!/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/.test(phrase)&&
    Number.isSafeInteger(count)&&count>=0&&count<=320
}
export function literalCounts(original,proposed,phrase){
  if(!validWatch(phrase))throw Error('Enter a nonblank phrase of up to 320 characters.')
  return {before:count(original,phrase),after:count(proposed,phrase)}
}
