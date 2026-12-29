export function modelCatalog(value) {
  if (!Array.isArray(value)) throw new TypeError("Invalid model catalog");
  const seen = new Set();
  return value.filter(x => {
    if (!x || typeof x.id !== "string" || !/^[a-z][a-z0-9]{0,23}$/.test(x.id) ||
        typeof x.title !== "string" || !x.title.trim() || seen.has(x.id)) return false;
    seen.add(x.id);
    return true;
  }).map(({id,title,ready,dream})=>({id,title,ready:ready===true,dream:dream===true}));
}
export function modelOpenFeedback(error) {
  const message=typeof error?.message==="string"?error.message:"";
  if (/already|another local model|wait for/i.test(message)) return "Another model is opening. Wait for it to finish, then try again.";
  if (/not ready|not installed|not set up/i.test(message)) return "That model is not ready. Refresh Models or choose another model.";
  if (/timed? ?out|timeout/i.test(message)) return "The local runtime did not respond in time. Try again or choose another model.";
  return "Hemlock couldn’t open that model. Try again, or choose another model.";
}
export function projectFolderFeedback(result) {
  if (result === "opened") return {dismiss:true,text:""};
  if (result === "cancelled") return {dismiss:false,text:"No project folder changed."};
  return {dismiss:false,text:"Hemlock couldn’t open that folder. Check access or choose a different folder."};
}
