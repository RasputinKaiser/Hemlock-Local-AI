// Public, bounded reasons shared by the Windows host and renderer. Only the
// rejecting branch records a code. Logs and model strings cannot mint one.
const reasons={
  shape:["Unexpected reply format","The reply used the wrong JSON fields.",
    'A task needs one object. A report uses {"final":"text"}. A tool request uses "command" and "input".'],
  finalType:["Wrong answer type","The model's final answer needs quoted text.",
    "Hemlock keeps the original type. Even a numeric answer must be a string in the final field."],
  finalText:["Invalid answer length","The final text was empty or too long.",
    "Ask for a short, nonempty report of up to 1,200 characters."],
  syntax:["Invalid JSON","The reply was not a single JSON action.",
    "Extra prose, code fences and XML tags can prevent parsing. Check the raw reply."],
  duplicate:["Duplicate JSON field","The same JSON key occurred twice in one object.",
    "Hemlock rejected both interpretations. Each field must occur only once."],
  complexity:["JSON limit reached","The JSON reply exceeded the size or nesting limit.",
    "Use at most 8,192 UTF-8 bytes and 24 levels of nesting."],
  unknownTool:["Unrecognized tool","The requested command is outside the desktop tool list.",
    "Check the tool name in the raw reply. A wider grant cannot add an unknown command."],
  scope:["Outside task access","The requested tool was outside this task’s scope.",
    "Check the assigned tools and subagent limits. Permission to read a file does not allow a write."],
  empty:["No visible reply","The model stopped without returning text.",
    "Check the raw reply before drawing a conclusion about the task."],
  limit:["Reply cut short","The model reached the reply token limit.",
    "Try a shorter question or a smaller passage. Any visible fragment is incomplete."],
  interrupted:["Incomplete reply","The model did not report a normal stop.",
    "Check the last call and the local session before starting a new task."],
  turns:["No final report","The task exhausted its turns before returning a final report.",
    "Check recorded changes before trying again. Earlier actions can still have taken effect."],
  childWrite:["Read-only subagent","Child edits are disabled for this task.",
    "A read-only child can inspect data. Its parent must propose any permitted change."],
  delegate:["Delegation unavailable","This task cannot start another group of subagents.",
    "Only an authorized parent can delegate, once per task."],
  assignment:["Invalid assignment","The subagent request could not be accepted.",
    "Check the number of children, model names and task descriptions. Each child needs its own assignment."]
};
export function reasonFor(code){
 if(typeof code!=="string"||!Object.hasOwn(reasons,code))return null;
 const [title,message,hint]=reasons[code];
 return {title,message,hint};
}
export function replyFailure(t){
 const f=t.failure;
 if(t.phase!=="failed"||!f||typeof f!=="object"||Array.isArray(f)||
    Object.keys(f).length!==2||!Object.hasOwn(f,"code")||!Object.hasOwn(f,"call")||
    !Array.isArray(t.turns)||!Number.isSafeInteger(f.call)||f.call<1||f.call!==t.turns.length)return null;
 const reason=reasonFor(f.code),finish=t.turns.at(-1)?.finish;
 if(!reason||t.error!==reason.message)return null;
 if(f.code==="limit"?finish!=="length":f.code==="interrupted"?
    finish==="length"||finish==="stop":finish!=="stop")return null;
 return {code:f.code,call:f.call};
}
