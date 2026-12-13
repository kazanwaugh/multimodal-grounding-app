"use client";

import {useEffect,useRef} from "react";
import {Activity,MessageSquareText} from "lucide-react";
import Markdown from "react-markdown";

export type Metrics={transcription_ms:number|null;ttft_ms:number|null;total_ms:number|null};
export function StreamingConsole({analysis,transcript,metrics,status,error,notice}:{
  analysis:string;transcript:string;metrics:Metrics|null;status:string;error:string;notice:string;
}) {
  const log=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[analysis]);
  return <section className="panel console">
    <header className="panel-head"><div><h2><MessageSquareText size={18}/> Live analysis</h2><small role="status">{status}</small></div></header>
    <div className="transcript"><small>Voice transcript</small><p>{transcript||"Appears here after audio is transcribed."}</p></div>
    <div className="stream" ref={log}><Markdown>{analysis||"Analysis will stream here."}</Markdown></div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="metrics"><Activity size={17}/>
      {[["Audio",metrics?.transcription_ms],["First text",metrics?.ttft_ms],["Total",metrics?.total_ms]].map(([name,value])=>
        <span key={name}><small>{name}</small><b>{typeof value==="number"?value+" ms":"—"}</b></span>)}
    </div>
  </section>;
}
