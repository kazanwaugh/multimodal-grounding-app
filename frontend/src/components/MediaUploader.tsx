"use client";

import {useEffect,useRef,useState} from "react";
import {AudioLines,FileImage,Mic,Square} from "lucide-react";

export function MediaUploader({selectImage,selectAudio,imageName,audioName,busy,onRecording}:{
  selectImage:(file:File)=>void;selectAudio:(file:File|null)=>void;imageName:string;audioName:string;busy:boolean;
  onRecording:(active:boolean)=>void;
}) {
  const [seconds,setSeconds]=useState(0),[recording,setRecording]=useState(false),[error,setError]=useState("");
  const recorder=useRef<MediaRecorder|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;stream.current?.getTracks().forEach(track=>track.stop());};},[]);
  useEffect(()=>{
    if(!recording)return;
    const timer=window.setInterval(()=>setSeconds(s=>s+1),1000);
    return ()=>window.clearInterval(timer);
  },[recording]);
  useEffect(()=>{if(seconds>=22&&recorder.current?.state==="recording")recorder.current.stop();},[seconds]);

  async function start(){
    setError("");
    try {
      if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)throw new Error();
      stream.current=await navigator.mediaDevices.getUserMedia({audio:true});
      const preferred=["audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/mp4"].find(t=>MediaRecorder.isTypeSupported(t));
      const active=new MediaRecorder(stream.current,preferred?{mimeType:preferred}:undefined);
      const pieces:Blob[]=[];
      recorder.current=active;
      active.ondataavailable=event=>{if(event.data.size)pieces.push(event.data);};
      active.onstop=()=>{
        stream.current?.getTracks().forEach(track=>track.stop());
        stream.current=null;
        if(!mounted.current)return;
        const type=active.mimeType || pieces[0]?.type || "audio/webm";
        const ext=type.includes("mp4")?"m4a":type.includes("ogg")?"ogg":"webm";
        if(pieces.length)selectAudio(new File(pieces,`voice-query.${ext}`,{type}));
        else setError("No audio was captured. Try recording again.");
        setRecording(false);onRecording(false);
      };
      active.start(250);setSeconds(0);setRecording(true);onRecording(true);
    } catch {
      stream.current?.getTracks().forEach(track=>track.stop());
      stream.current=null;
      setError("Microphone unavailable. Allow microphone access or choose an audio file.");
    }
  }

  return <div className="media">
    <label className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{
      e.preventDefault();const file=e.dataTransfer.files[0];if(file&&!busy&&!recording)selectImage(file);
    }}><FileImage size={23}/><span>{imageName || "Drop a PNG or JPEG, or choose a file"}</span>
      <input type="file" accept="image/png,image/jpeg" disabled={busy||recording} onChange={e=>{if(e.target.files?.[0])selectImage(e.target.files[0]);e.target.value="";}}/>
    </label>
    <div className="voice-row">
      <button type="button" className={recording?"record active":"record"} disabled={busy}
        onClick={()=>recording?recorder.current?.stop():start()}>
        {recording?<Square size={17}/>:<Mic size={18}/>} {recording?`Stop · 0:${String(seconds).padStart(2,"0")}`:"Record voice"}
      </button>
      <label className="quiet file-label"><AudioLines size={16}/> Choose audio
        <input type="file" accept="audio/*,.webm,.m4a" disabled={busy||recording} onChange={e=>{selectAudio(e.target.files?.[0]??null);e.target.value="";}}/>
      </label>
    </div>
    {audioName && <p className="audio-name">{audioName} <button type="button" className="link-btn" disabled={busy||recording} onClick={()=>selectAudio(null)}>Clear</button></p>}
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
