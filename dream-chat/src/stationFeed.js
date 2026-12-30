// A draft packet covers a whole burst of draft-only edits. Apply just its two
// fields. Anything more complicated needs an authoritative workspace snapshot.
export function stationFeed(read, show, failed) {
  let current=null, pending=null, loading=false, closed=false;
  function accept(message) {
    if(closed||!message)return;
    const v=message.version;
    if(!Number.isSafeInteger(v)||v<0){refresh();return}
    if(current&&current.version>v)return;
    if(message.kind==="drafts"){
      if(current&&current.version===v)return;
      if(!Number.isSafeInteger(message.base)||message.base<0||message.base>=v||!Array.isArray(message.drafts)){
        refresh();return;
      }
      if(!current||current.version<message.base){
        if(!pending||pending.version<v)pending=message;
        refresh();return;
      }
      current={...current,version:v,drafts:message.drafts};
    }else{
      if(!message.windows||!message.apps||!Array.isArray(message.drafts)){
        if(!loading)refresh();else failed();
        return;
      }
      current=message;
    }
    if(pending?.version<=current.version)pending=null;
    if(pending&&current.version>=pending.base){
      const next=pending;pending=null;
      accept(next);return;
    }
    show(current);
  }
  async function refresh(){
    if(closed||loading)return;
    loading=true;
    const requested=pending?.version??-1;
    let ok=false;
    try{
      const full=await read();
      if(closed)return;
      if(!full||full.kind==="drafts"||!Number.isSafeInteger(full.version)||!full.windows||!full.apps||!Array.isArray(full.drafts)){
        failed();return;
      }
      accept(full);ok=true;
    }catch{if(!closed)failed()}
    finally{loading=false}
    // A later gap may have arrived after the read began. Retry only if new
    // data arrived. A stale or disconnected host cannot cause a polling loop.
    if(ok&&pending&&!closed){
      if(pending.version>requested)return refresh();
      pending=null;
      failed();
    }
  }
  return {accept,refresh,close(){closed=true;current=null;pending=null}};
}
