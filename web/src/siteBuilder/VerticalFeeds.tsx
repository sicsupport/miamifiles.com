import {createContext, useContext, type ReactNode} from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import "./VerticalFeeds.css";
import {supabase} from "./client";
import subscriptions from "./subscriptions.json";

type Card = { title:string; meta?:string; body:string; image?:string; link?:string };
type Column = { heading:string; source?:string; rss?:string; cards?:Card[] };
type Props = { columns:Column[]; visible:number; seconds:number };

function Carousel({column,visible,seconds}:{column:Column; visible:number; seconds:number}) {
  const [remote,setRemote]=useState<Card[]|null>(null);
  const [index,setIndex]=useState(0);
  const [paused,setPaused]=useState(false);
  const [hover,setHover]=useState(false);
  const [detail,setDetail]=useState<Card>();
  const rail=useRef<HTMLDivElement>(null);
  const modal=useRef<HTMLDialogElement>(null);
  const subscription=subscriptions.find(s=>s.id===column.rss);
  const path=subscription ? "rss-"+subscription.id : column.source;
  const cards=path ? remote : column.cards;
  const last=Math.max(0,(cards?.length??0)-visible);
  useEffect(()=>{
    if(!path) return;
    const controller=new AbortController();
    async function load(){
      try {
        const db=supabase;
        if(!db || !path) throw Error("Missing feed connection");
        const {data,error}=await db.from("feed_sources").select("cards")
          .eq("id",path).abortSignal(controller.signal).single();
        if(error || !Array.isArray(data?.cards)) throw Error("Feed unavailable");
        const items=data.cards.map((card:Card)=>({
          ...card,
          image:card.image ? db.storage.from("feed-images").getPublicUrl(card.image).data.publicUrl : undefined
        }));
        if(!controller.signal.aborted) setRemote(items);
      } catch { if(!controller.signal.aborted) setRemote(previous=>previous??[]); }
    }
    void load();
    const timer=column.rss ? setInterval(load, 15*60*1000) : undefined;
    return ()=>{controller.abort();clearInterval(timer)};
  },[path,column.rss]);
  const move=useCallback((i:number)=>{
    const el=rail.current;
    if(el) el.scrollTo({top:Math.max(0,Math.min(last,i))*el.clientHeight/visible});
  },[last,visible]);
  useEffect(()=>{
    if(seconds<3 || paused || hover || detail || !last || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer=setTimeout(()=>move(index>=last?0:index+1),seconds*1000);
    return ()=>clearTimeout(timer);
  },[seconds,paused,hover,detail,last,index,move]);
  return <section className="vf-column" aria-label={column.heading}
    onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}
    onFocusCapture={e=>{if(seconds>=3 && !(e.target as HTMLElement).closest(".vf-play"))setPaused(true)}}>
    <header><h2>{column.heading}</h2>
      <small>{cards?.length ? index+1+" / "+cards.length : ""}</small>
      {seconds>=3 && <button className="vf-play" onClick={()=>setPaused(!paused)}>{paused?"Play":"Pause"}</button>}
      <button aria-label="Previous card" disabled={!index} onClick={()=>move(index-1)}>↑</button>
      <button aria-label="Next card" disabled={index>=last} onClick={()=>move(index+1)}>↓</button>
    </header>
    <div ref={rail} className="vf-rail" onScroll={({currentTarget:t})=>setIndex(Math.round(t.scrollTop*visible/t.clientHeight))}
      onKeyDown={e=>{
        if(e.key==="ArrowUp" || e.key==="ArrowDown"){
          e.preventDefault();
          const next=Math.min((cards?.length??1)-1,Math.max(0,Array.from(e.currentTarget.children).indexOf(e.target as Element)+(e.key==="ArrowUp"?-1:1)));
          (e.currentTarget.children[next] as HTMLElement)?.focus({preventScroll:true});
          move(next);
        }
      }}>
      {!cards?.length && <p>{cards===null?"Loading…":"No cards available"}</p>}
      {cards?.map((card,i)=><button key={i} className="vf-card" style={{height:100/visible+"%"}}
        onClick={()=>{setDetail(card);modal.current?.showModal()}}>
        {card.image && <img loading="lazy" alt="" src={card.image}/>}
        <small>{card.meta}</small><strong>{card.title}</strong>
        <span>{card.body}</span><b>View details ↗</b>
      </button>)}
    </div>
    <dialog ref={modal} onClose={()=>setDetail(undefined)}>
      <button onClick={()=>modal.current?.close()}>Close ×</button>
      <small>{detail?.meta}</small><h2>{detail?.title}</h2>
      {detail?.image && <img alt={detail.title} src={detail.image}/>}
      <p>{detail?.body}</p>
      {detail?.link?.startsWith("https://") && <a href={detail.link} target="_blank" rel="noreferrer">Open source ↗</a>}
    </dialog>
  </section>
}

export function VerticalFeeds({columns,visible,seconds}:Props){
  const setHeading = useContext(HeadingContext);
  const heading = columns[0]?.heading;
  useEffect(()=>{setHeading?.(heading);return ()=>setHeading?.("")},[setHeading,heading]);
  return <FeedGroup columns={columns} visible={visible} seconds={seconds}/>;
}

function FeedGroup({columns,visible,seconds}:Props){
  const [selected,select]=useState(0);
  const active=Math.min(selected,columns.length-1);
  return <div className="vf"><nav aria-label="Choose feed">
    {columns.map((c,i)=><button key={i} aria-pressed={active===i} onClick={()=>select(i)}>{c.heading}</button>)}
  </nav><div className="vf-grid">
    {columns.map((column,i)=><div key={i+":" +column.source+":"+column.rss} className={i===active?"vf-active":i===(active+1)%columns.length?"vf-next":""}>
      <Carousel column={column} visible={visible} seconds={seconds}/>
    </div>)}
  </div></div>
}

const HeadingContext = createContext<((heading:string)=>void)|null>(null);

export function FeedLayout({slots,editing}:{slots:ReactNode[];editing:boolean}){
  const [selected,select]=useState(0);
  const [left,setLeft]=useState("");
  const [middle,setMiddle]=useState("");
  const [right,setRight]=useState("");
  const setters=[setLeft,setMiddle,setRight];
  const headings=[left,middle,right];
  return <div className={editing?"vf vf-layout vf-edit":"vf vf-layout"}>
    <nav aria-label="Choose feed">
      {headings.map((heading,i)=><button key={i} aria-pressed={selected===i}
        onClick={()=>select(i)}>{heading || "Column "+(i+1)}</button>)}
    </nav>
    <div className="vf-grid">
      {slots.map((slot,i)=><div key={i} className={i===selected?"vf-active":i===(selected+1)%3?"vf-next":""}>
        <HeadingContext.Provider value={setters[i]}>{slot}</HeadingContext.Provider>
      </div>)}
    </div>
  </div>
}
