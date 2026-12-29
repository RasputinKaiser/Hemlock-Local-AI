import test from "node:test";
import assert from "node:assert/strict";
import { dockApps, nextWindowInCycle, windowCycleOrder } from "./workspaceNavigation.js";
import { WINDOW_DEFINITIONS, createWindowState, keyboardPlacement, focusWindow, reflowWindow, setWindowState } from "./windowManager.js";

test("cycling reaches all three visible windows despite z-order updates", () => {
  let w = Object.fromEntries(["center","chat","artifact","settings"].map((id) => [id, createWindowState(id, {state:id==="settings"?"minimized":"normal"})]));
  w = focusWindow(w, "artifact");
  let active = "artifact";
  const seen = new Set([active]);
  for(let i=0;i<3;i++) {
    active = nextWindowInCycle(w,active);
    seen.add(active);
    w = focusWindow(w,active);
    assert.equal(windowCycleOrder(w)[0],active);
  }
  assert.deepEqual([...seen].sort(),["artifact","center","chat"]);
  assert.equal(active,"artifact");
});

test("pinned launchers stay together and keep their order when other apps open", () => {
  const w = { map:{state:"normal"}, activity:{state:"minimized"} };
  const ids=dockApps(WINDOW_DEFINITIONS,w).map(([id])=>id);
  assert.deepEqual(ids.slice(0,4),["center","chat","artifact","settings"]);
  assert.deepEqual(ids.slice(4).sort(),["activity","map"]);
});

test("switching tiled sides, minimizing, and resizing preserve the floating rectangle", () => {
  const roomy={width:1321,height:782};
  const original=createWindowState("chat",{state:"normal",canvas:roomy,bounds:{x:112,y:73,width:730,height:510}});
  const left=keyboardPlacement(original,"half-left",roomy);
  const right=keyboardPlacement(left,"half-right",roomy);
  assert.equal(left.bounds.width,right.bounds.x);
  assert.equal(right.bounds.x+right.bounds.width,roomy.width);
  const resized={width:1433,height:802};
  const hidden=reflowWindow(setWindowState(right,"minimized",roomy),resized);
  const restored=setWindowState(hidden,"normal",resized);
  assert.equal(restored.bounds.x+restored.bounds.width,resized.width);
  assert.equal(restored.bounds.height,resized.height);
  const floated=keyboardPlacement(restored,"restore",resized);
  assert.deepEqual(floated.bounds,original.bounds);
  assert.equal(floated.snapTarget,null);
});

test("tile does not silently become an overlapping non-half window", () => {
  const small={width:900,height:800};
  const item=createWindowState("center",{state:"normal",canvas:small});
  assert.equal(keyboardPlacement(item,"half-left",small),item);
  assert.equal(keyboardPlacement(item,"half-right",small),item);
});
