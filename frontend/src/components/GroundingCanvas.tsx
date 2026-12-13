"use client";

import { useEffect,useId,useRef,useState } from "react";
import {Eye,EyeOff,ScanLine} from "lucide-react";
import {contain,project,type Coords} from "../lib/geometry";

export type Box={label:string;box_2d:Coords;severity:"LOW"|"MED"|"HIGH"};
const colors={LOW:"#65d9aa",MED:"#ffe08a",HIGH:"#ff9787"};
type Size={width:number;height:number};

export function GroundingCanvas({url,boxes}:{url:string;boxes:Box[]}) {
  const clipId=useId();
  const frame=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState<Size>({width:1,height:1});
  const [natural,setNatural]=useState<(Size & {url:string})|null>(null);
  const [visible,setVisible]=useState(true),[hover,setHover]=useState<number|null>(null);
  useEffect(()=>{
    const node=frame.current;
    if(!node)return;
    const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  const image=natural?.url===url && size.width>0 && size.height>0
    ?contain(natural.width,natural.height,size.width,size.height):null;
  return <section className="panel ground">
    <header className="panel-head"><div><h2><ScanLine size={19}/> Visual grounding</h2><small>{boxes.length} {boxes.length===1?"region":"regions"}</small></div>
      <button type="button" className="quiet" onClick={()=>setVisible(!visible)} aria-pressed={visible}>
        {visible?<Eye size={17}/>:<EyeOff size={17}/>} {visible?"Hide boxes":"Show boxes"}
      </button>
    </header>
    <div className="stage" ref={frame}>
      {url?<img key={url} src={url} alt="Uploaded inspection image" onLoad={e=>setNatural({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight,url})}/>
       :<div className="stage-empty"><ScanLine size={44}/><p>Upload an image to inspect it here.</p></div>}
      {image && visible && <svg className="overlay" width={size.width} height={size.height} aria-label="Grounded image annotations">
        <defs><clipPath id={clipId}><rect x={image.x} y={image.y} width={image.width} height={image.height}/></clipPath></defs>
        <g clipPath={`url(#${clipId})`}>
          {boxes.map((box,index)=>{
            const [y,x,y2,x2]=project(box.box_2d,image);
            const active=hover===index, labelWidth=Math.min(box.label.length*7.0+18,image.width);
            const labelX=Math.max(image.x,Math.min(x,image.x+image.width-labelWidth));
            const labelY=y-image.y>=22 ? y-22 : y;
            return <g key={index} className="annotation" tabIndex={0}
                aria-label={`${box.label}, ${box.severity} severity, coordinates ${box.box_2d.join(", ")}`}
                onMouseEnter={()=>setHover(index)} onMouseLeave={()=>setHover(null)}
                onFocus={()=>setHover(index)} onBlur={()=>setHover(null)}>
              <rect x={x} y={y} width={x2-x} height={y2-y} stroke={colors[box.severity]}
                fill={colors[box.severity]} fillOpacity={active?.28:.10} strokeWidth={active?4:2.5}/>
              <rect x={labelX} y={labelY} width={labelWidth} height={22} rx={3} fill={colors[box.severity]}/>
              <text x={labelX+8} y={labelY+15} fill="#0d2026" fontSize={12} fontWeight={700}>{box.label}</text>
            </g>;
          })}
        </g>
      </svg>}
    </div>
    <div className="region-list" aria-label="Detected regions">
      {boxes.map((box,index)=><button type="button" key={index} className={hover===index?"chip active":"chip"}
        onMouseEnter={()=>setHover(index)} onMouseLeave={()=>setHover(null)} onFocus={()=>setHover(index)} onBlur={()=>setHover(null)}>
        <span style={{background:colors[box.severity]}}/>{box.label} <small>{box.severity} · [{box.box_2d.join(", ")}]</small>
      </button>)}
    </div>
  </section>;
}
