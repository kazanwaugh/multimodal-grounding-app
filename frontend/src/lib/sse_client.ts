export type WireEvent = {kind:string; data:unknown};

export class EventAssembler {
  private pending="";
  push(text:string):WireEvent[] {
    this.pending+=text;
    const output:WireEvent[]=[];
    let separator=this.pending.match(/\r?\n\r?\n/);
    while(separator && separator.index!==undefined) {
      const raw=this.pending.slice(0,separator.index);
      this.pending=this.pending.slice(separator.index+separator[0].length);
      if(raw.length>65536)throw new Error("An analysis event exceeded the permitted size.");
      const lines=raw.split(/\r?\n/);
      const kind=lines.find(item=>item.startsWith("event:"))?.slice(6).trim();
      const body=lines.filter(item=>item.startsWith("data:")).map(item=>item.slice(5).trimStart()).join("\n");
      if(kind && body)output.push({kind,data:JSON.parse(body)});
      separator=this.pending.match(/\r?\n\r?\n/);
    }
    if(this.pending.length>65536)throw new Error("An analysis event exceeded the permitted size.");
    return output;
  }

  finish() {
    if(this.pending.trim())throw new Error("The last event arrived incomplete.");
  }
}

export async function readEvents(response:Response, handle:(event:WireEvent)=>void) {
  if(!response.ok){
    const payload=await response.json().catch(()=>({}));
    throw new Error(typeof payload.detail==="string"?payload.detail:"Please check the image and prompt.");
  }
  if(!response.body)throw new Error("The server did not return an analysis stream.");
  const reader=response.body.getReader(), decoder=new TextDecoder(), assembler=new EventAssembler();
  let terminal=false;
  try {
    for(;;){
      const {value,done}=await reader.read();
      for(const event of assembler.push(decoder.decode(value,{stream:!done}))) {
        terminal ||= event.kind==="done" || event.kind==="error";
        handle(event);
      }
      if(done)break;
    }
    assembler.finish();
    if(!terminal)throw new Error("The connection closed before analysis finished.");
  } finally {
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
