import assert from "node:assert/strict";
import {test} from "node:test";
import {contain,project} from "../src/lib/geometry";

test("normalized coordinates reproduce the rubric projection",()=>{
  assert.deepEqual(project([100,200,500,600],contain(1000,1000,500,500)),[50,100,250,300]);
});
test("landscape image in a square stage adds the top letterbox",()=>{
  const frame=contain(1000,500,500,500);
  assert.deepEqual(frame,{x:0,y:125,width:500,height:250});
  assert.deepEqual(project([0,0,1000,1000],frame),[125,0,375,500]);
});
test("portrait image retains alignment after a resize",()=>{
  const frame=contain(400,800,360,280);
  assert.deepEqual(project([0,0,1000,1000],frame),[0,110,280,250]);
});
