// Public, recorded development examples only. Keep forecasts, outcomes and quality separate.
export const runs={
  base:['Original','No edit'],
  target:['Target edit','Two rows at full strength'],
  'case-branch':['Case revision','A second adjustment to the target edit'],
  'qwen-half':['Qwen’s choice','Maple with a half-strength edit chosen by Qwen'],
  reverse:['Reversed edit','Same direction with the sign reversed'],
  sham:['Sham edit','A different direction of matched size']
}
export const titles={oar:'The crossing',bench:'The station',tins:'The grocer',chalk:'Chalk in rain'}
export const refrain={oar:'She let go.',bench:'The bench was empty.'}
export const metrics=[
  ['pairWins','Two choices','Correct between just two possible tokens',16],
  ['projectedWins','Preview','First-token predictions on fixed inputs',16],
  ['actualWins','Recorded first token','Correct with the whole vocabulary available',16],
  ['stops','Immediate stops','The model ended before writing a word',16],
  ['naturalEnds','Natural endings','Generation stopped before the cap',4],
  ['inRange','Within length','130 to 200 words by the recorded count',4],
  ['structural','Structure','Drafts passing the recorded structural check',4]
]
export function changes(a,b){
  if(a===b)return null
  // Compare the displayed Unicode strings. These are not tokenizer positions.
  let start=0
  while(start<a.length&&start<b.length&&a[start]===b[start])start++
  if(start>0&&/[\ud800-\udbff]/.test(a[start-1]))start--
  return start
}
export function pieces(text,line,at){
  const marks=[]
  if(line)for(let i=text.indexOf(line);i!==-1;i=text.indexOf(line,i+line.length))marks.push([i,i+line.length])
  const stops=[...new Set([0,text.length,...marks.flat(),...(at===null?[]:[at])])].sort((a,b)=>a-b)
  return stops.map((start,i)=>({value:text.slice(start,stops[i+1]??start),start,
    repeated:marks.some(([a,b])=>a<=start&&start<b),first:at===start})).filter(s=>s.value||s.first)
}
export function wordRange(n){
  return n<130?(130-n)+' short':n>200?(n-200)+' over':'In range'
}
export function ending(x){
  return x.stop==='eos'?'natural stop':'token limit'
}
export function description(id,x){
  const lines=x.copies===null?'':', '+x.copies+' exact '+(x.copies===1?'copy':'copies')+
    (x.placement?', placement matches':', placement missed')
  return x.words+' words, '+ending(x)+lines
}
export function nameFor(c){
  return 'maple-'+c.from+'-vs-'+c.to+'.md'
}
export function report(data){
  const {overview:c,identity,stories}=data
  const a=runs[c.from][0],b=runs[c.to][0]
  const section=(label,key)=>{
    const item=identity[key]
    return ['### '+label,item.source,'','Model SHA-256  '+item.modelSha256,
      'Candidate SHA-256  '+item.candidateSha256,'Receipt SHA-256  '+item.receiptSha256,'']
  }
  const delta=(key,label)=>label+' — '+(c[key].length?c[key].join(', '):'none')
  return ['# Maple · '+a+' and '+b,'',c.scope,'',runs[c.from][1]+' compared with '+runs[c.to][1]+'.',
    '','## First tokens and full drafts','',
    ...metrics.map(([key,title,desc,n])=>'- '+title+' — '+c.left[key]+'/'+n+' → '+c.right[key]+'/'+n+'. '+desc+'.'),
    '',delta('won','Newly correct first tokens'),delta('lost','New misses'),delta('identicalText','Identical drafts'),'',
    '## Reading checks','',
    ...stories.flatMap(p=>['### '+titles[p.id],'- '+a+' — '+description(p.id,p.left),'- '+b+' — '+description(p.id,p.right),'']),
    'The crossing needs two consecutive copies of “She let go.” The station needs “The bench was empty.” at the start and end. Literal counts are case sensitive. The original word counter splits on punctuation. Natural stopping alone does not establish a complete story.',
    '','## Recorded sources','',...section(a,'left'),...section(b,'right'),
    ...identity.sources.map(([file,pin])=>file+'  '+pin),''].join('\n')
}
