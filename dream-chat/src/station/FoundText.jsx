import React from "react";
import {checkedHit} from "./searchText.js";

export function FoundText({row,field,hit,anchor}){
 const text=row[field];
 if(hit?.field!==field||!checkedHit(row,hit))return text;
 return <>{text.slice(0,hit.start)}<mark ref={anchor} tabIndex={anchor?-1:undefined}>{text.slice(hit.start,hit.end)}</mark>{text.slice(hit.end)}</>;
}
