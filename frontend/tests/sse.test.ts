import assert from "node:assert/strict";
import {test} from "node:test";
import {EventAssembler} from "../src/lib/sse_client";

test("frames split one character at a time across LF and CRLF",()=>{
  const a=new EventAssembler();
  const events=Array.from('event: text\r\ndata: {"delta":"hello"}\r\n\r\nevent: done\ndata: {}\n\n').flatMap(c=>a.push(c));
  assert.deepEqual(events,[{kind:"text",data:{delta:"hello"}},{kind:"done",data:{}}]);
  a.finish();
});
test("rejects an unfinished or unbounded event",()=>{
  const a=new EventAssembler();
  a.push('event: box');
  assert.throws(()=>a.finish(),/incomplete/);
  assert.throws(()=>new EventAssembler().push("a".repeat(65537)),/permitted size/);
});
