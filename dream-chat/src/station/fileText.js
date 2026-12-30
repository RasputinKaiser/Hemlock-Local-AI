import {literalPattern} from "./searchText.js";

// One contiguous change, preserving the longest shared prefix and suffix.
// UTF-16 positions support text selection. Don't split clusters such as 👩🏽‍🔬.
const segments = new Intl.Segmenter("en", {granularity:"grapheme"});
const letters = text => Array.from(segments.segment(text), item => item.segment);
export function changedSpan(before, after) {
  if (before === after) return {start: before.length, removed:"", added:"", line:null};
  const a = letters(before), b = letters(after);
  let left = 0, right = 0, start = 0, tail = 0;
  while (left < Math.min(a.length, b.length) && a[left] === b[left]) start += a[left++].length;
  while (right + left < Math.min(a.length, b.length) && a.at(-1-right) === b.at(-1-right)) {
    tail += a.at(-1-right).length;
    right++;
  }
  return {start, removed:before.slice(start, before.length-tail), added:after.slice(start, after.length-tail),
    line:before.slice(0,start).split(/\r\n|\n|\r/).length};
}
export function replacement(source, find, replace) {
  if (typeof source !== "string" || typeof find !== "string" || typeof replace !== "string" ||
      !find || find.length > 1400 || replace.length > 1400 || !find.isWellFormed() || !replace.isWellFormed() ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(replace)) return {code:"INVALID_INPUT"};
  if (find === replace) return {code:"NO_CHANGE"};
  const start = source.indexOf(find);
  if (start < 0) return {code:"NO_MATCH"};
  if (source.indexOf(find, start + 1) !== -1) return {code:"AMBIGUOUS_MATCH"};
  const text = source.slice(0, start) + replace + source.slice(start+find.length);
  if (!text.trim() || text.length > 12000 || !text.isWellFormed()) return {code:"INVALID_RESULT"};
  return {code:"OK", text, start};
}
export function copyName(name, documents) {
  const [stem, extension] = /^(.*)(\.(?:md|txt|csv|json))$/i.exec(name)?.slice(1) ?? ["draft",".txt"];
  const used = new Set(documents.map(d => d.name.toLowerCase()));
  for (let i=1; i<=65; i++) {
    const tag = i === 1 ? "-copy" : "-copy-"+i;
    const room = Math.min(56, 60 - extension.length) - tag.length;
    const proposed = stem.slice(0,room).replace(/[. ]+$/, "") + tag + extension;
    if (!used.has(proposed.toLowerCase())) return proposed;
  }
  return "";
}


// Return UTF-16 spans in the original text, even after case folding. Overlapping
// literal matches matter when deciding whether an edit has just one target.
export function findSpans(text, query, matchCase = true) {
  if (!query || typeof query !== "string" || !query.isWellFormed()) return [];
  const regex = matchCase ? null : new RegExp(literalPattern(query), "giu");
  const hits = [];
  let offset = 0;
  while (offset < text.length) {
    if (regex) regex.lastIndex = offset;
    const at = regex ? regex.exec(text)?.index ?? -1 : text.indexOf(query, offset);
    if (at < 0) break;
    hits.push({start:at, end:at+query.length});
    offset = at + (text.codePointAt(at) > 0xffff ? 2 : 1);
  }
  return hits;
}

// Browser textareas normalize Windows line endings before indexing.
export const editorOffset = (text, units) => text.slice(0,units).replace(/\r\n?/g,"\n").length;
