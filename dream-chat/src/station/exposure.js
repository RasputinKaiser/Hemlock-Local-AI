// Evaluate host layout coordinates, without reading CSS or changing geometry.
// A visible tile remains fully interactive while an overlapping app needs
// to come forward first. This protects controls hidden under another window.
const visible=window=>window && ["normal","maximized"].includes(window.state);
export function coveredByFront(windows,id){
 const target=windows[id];
 if(!visible(target))return false;
 const a=target.bounds;
 return Object.values(windows).some(other=>{
   if(!visible(other)||other===target||other.zOrder<=target.zOrder)return false;
   if(target.state==="maximized"||other.state==="maximized")return true;
   const b=other.bounds;
   return a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 });
}
