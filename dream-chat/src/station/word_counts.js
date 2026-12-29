// A repeatable English word count of the rendered string. Tokenizer IDs
// and completion status are independently reported evidence.
const words=new Intl.Segmenter("en",{granularity:"word"});
export function englishWords(text){
 let n=0;
 for(const x of words.segment(text))if(x.isWordLike)n++;
 return n;
}
export function lengthLabel(sample){
 const count=englishWords(sample.text),n=sample.tokens.length;
 return count+" English word"+(count===1?"":"s")+" · "+n+" emitted ID"+(n===1?"":"s")+" · "+
    ({limit:"token limit",eos:"EOS"}[sample.stop]||sample.stop||"stop unavailable");
}
