"use client";

import {useEffect,useRef,useState} from "react";
import {ArrowRight,Layers3,LoaderCircle} from "lucide-react";
import {GroundingCanvas,type Box} from "../components/GroundingCanvas";
import {MediaUploader} from "../components/MediaUploader";
import {StreamingConsole,type Metrics} from "../components/StreamingConsole";
import {readEvents} from "../lib/sse_client";

export default function Page(){
  const [image,setImage]=useState<File|null>(null),[audio,setAudio]=useState<File|null>(null);
  const [url,setUrl]=useState(""),[query,setQuery]=useState(""),[mode,setMode]=useState("demo");
  const [busy,setBusy]=useState(false),[recording,setRecording]=useState(false);
  const [boxes,setBoxes]=useState<Box[]>([]),[analysis,setAnalysis]=useState(""),[transcript,setTranscript]=useState("");
  const [metrics,setMetrics]=useState<Metrics|null>(null),[status,setStatus]=useState("Ready");
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const active=useRef<AbortController|null>(null);

  useEffect(()=>{
    if(!image){setUrl("");return;}
    const object=URL.createObjectURL(image);
    setUrl(object);
    return ()=>URL.revokeObjectURL(object);
  },[image]);
  useEffect(()=>()=>active.current?.abort(),[]);

  function clearResult(){
    setBoxes([]);setAnalysis("");setTranscript("");setMetrics(null);setError("");setNotice("");
  }

  function selectImage(file:File){
    if(!["image/png","image/jpeg"].includes(file.type)||file.size>8*1024*1024){
      setError("Choose a PNG or JPEG no larger than 8 MB.");return;
    }
    clearResult();setStatus("Ready");setImage(file);
  }

  async function loadSample(){
    try{
      const response=await fetch("/venue-layout.png");
      if(!response.ok)throw new Error();
      selectImage(new File([await response.blob()],"venue-layout.png",{type:"image/png"}));
    }catch{setError("The included venue map could not be loaded.");}
  }

  async function run(){
    if(!image||(!audio&&!query.trim())||active.current)return;
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);clearResult();setStatus("Starting");
    const form=new FormData();
    form.set("image",image);form.set("query",query);form.set("mode",mode);
    if(audio)form.set("audio",audio);
    try{
      const api=process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      await readEvents(await fetch(`${api}/analyze`,{method:"POST",body:form,signal:controller.signal}),({kind,data})=>{
        const event=data as Record<string,unknown>;
        switch(kind){
          case "status":setStatus(String(event.phase));break;
          case "text":setAnalysis(value=>value+String(event.delta));break;
          case "transcript":setTranscript(String(event.text));break;
          case "box":setBoxes(value=>[...value,data as Box]);break;
          case "telemetry":setMetrics(data as Metrics);break;
          case "notice":setNotice(String(event.message));break;
          case "error":setError(String(event.message));setStatus("Stopped");break;
          case "done":setStatus("Complete");break;
        }
      });
    }catch(exc){
      setStatus(controller.signal.aborted?"Cancelled":"Stopped");
      if(!controller.signal.aborted)setError(exc instanceof Error?exc.message:"Analysis failed.");
    }finally{
      active.current=null;setBusy(false);
    }
  }

  return <main>
    <header className="masthead"><div className="mark"><Layers3 size={24}/></div><div><h1>Venue Lens</h1>
      <p>Inspect an event layout with an image and a voice or text query.</p></div></header>
    <div className="workspace">
      <section className="panel input">
        <header className="panel-head"><div><h2>Media input</h2></div>
          <button className="quiet" type="button" disabled={busy||recording} onClick={loadSample}>Load sample</button>
        </header>
        <MediaUploader selectImage={selectImage} selectAudio={setAudio} imageName={image?.name||""}
          audioName={audio?.name||""} busy={busy} onRecording={setRecording}/>
        <form onSubmit={e=>{e.preventDefault();void run();}}>
          <label htmlFor="query">Text query</label>
          <textarea id="query" rows={3} maxLength={1000} value={query} disabled={busy}
            onChange={e=>setQuery(e.target.value)} placeholder="Highlight the DJ booth, cable crossing, and exit."/>
          <label htmlFor="mode">Grounding mode</label>
          <select id="mode" value={mode} disabled={busy||recording} onChange={e=>setMode(e.target.value)}>
            <option value="demo">Local venue map demo</option><option value="live">OpenAI vision and Whisper</option>
          </select>
          <small className="mode-help">{mode==="demo"?"Detects marked zones on the sample map. Voice is transcribed locally in Docker.":"Sends the image and voice query to OpenAI using the server’s API key."}</small>
          {busy?<button type="button" className="primary" onClick={()=>active.current?.abort()}><LoaderCircle size={18}/> Cancel run</button>:
            <button type="submit" className="primary" disabled={!image||(!audio&&!query.trim())||recording}>Analyze media <ArrowRight size={18}/></button>}
        </form>
      </section>
      <GroundingCanvas url={url} boxes={boxes}/>
      <StreamingConsole analysis={analysis} transcript={transcript} metrics={metrics} status={status} error={error} notice={notice}/>
    </div>
  </main>;
}
