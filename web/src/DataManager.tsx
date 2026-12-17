import {useEffect,useState,type FormEvent} from "react";
import {supabase} from "./siteBuilder/database";
import "./DataManager.css";

const db=supabase!;
const sections={
  "parcel-map":"Properties & parcels",developers:"Developers",photos:"Photographs",
  stories:"Development & analysis",news:"News & articles",filings:"Filing reviews",subscriptions:"RSS subscriptions"
};
type Source=keyof typeof sections;
type Item={title:string;id?:string;address?:string;folio?:string;folios?:string[];lat?:number;lng?:number;
  group?:string;developer?:string;meta?:string;body?:string;image?:string;media?:string;link?:string;
  related?:Record<string,string[]>;enabled?:boolean};
type Draft={id:string;version:string;source:Source;item:Item;position_index:number|null;original:Item|null};
type Row={item:Item;index:number|null;draft?:Draft};
type Library=Partial<Record<Source,Item[]>>;
const groups:Record<string,string>={
  "1_CITADEL_KEN_GRIFFIN":"Citadel & Ken Griffin","2_ALL_ONGOING_LAND_GRABS":"Development activity",
  "3_RELATED_GROUP_AND_ROSS":"Related Group & Ross","4_TERRA_AND_JDS_DEVELOPMENT":"Terra & JDS Development",
  "5_CRESCENT_HEIGHTS_GALBUT":"Crescent Heights & Galbut",SEGREGATED_FORECLOSURES_AND_CONDOS:"Foreclosures & condos"
};
const digits=(value:string)=>value.replace(/-/g,"");
function fail(e:unknown){return e instanceof Error?e.message:String((e as {message?:string})?.message||"Request failed")}
function cleanUrl(value:string){
  if(!value)return "";
  const url=new URL(value);
  if(url.protocol!=="https:"||url.username||url.password) throw Error("Enter an HTTPS link without credentials.");
  return url.href;
}
async function readLibrary(){
  const [feeds,drafts]=await Promise.all([
    db.from("feed_sources").select("id,cards").in("id",Object.keys(sections)),
    db.from("content_drafts").select("*").order("updated_at",{ascending:false})
  ]);
  if(feeds.error||drafts.error) throw feeds.error||drafts.error;
  return {library:Object.fromEntries(feeds.data!.map(f=>[f.id,f.cards])) as Library,drafts:drafts.data as Draft[]};
}

function Photo({item}:{item:Item}){
  const [src,setSrc]=useState("");
  useEffect(()=>{
    let active=true;
    const path=item.media||item.image;
    if(path) void db.storage.from(item.media?"editor-media":"feed-images").createSignedUrl(path,3600)
      .then(({data})=>{if(active&&data)setSrc(data.signedUrl)});
    return ()=>{active=false};
  },[item.media,item.image]);
  return src?<img src={src} alt={item.title}/>:null;
}

function Form({source,row,library,close,reload}:{source:Source;row:Row;library:Library;close:()=>void;reload:(message:string)=>Promise<void>}){
  const {item,draft,index}=row;
  const parcel=source==="parcel-map",rss=source==="subscriptions";
  const key=source==="photos"?item.image:item.title;
  const locations=library["parcel-map"]??[];
  const match=locations.find(p=>key&&p.related?.[source]?.includes(key));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [dirty,setDirty]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [preview,setPreview]=useState("");
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview]);
  useEffect(()=>{
    if(!dirty)return;
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  async function act(fn:()=>Promise<void>){
    setBusy(true);setError("");
    try{await fn()}catch(e){setError(fail(e))}finally{setBusy(false)}
  }
  function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const values=new FormData(e.currentTarget);
    const field=(name:string)=>String(values.get(name)??"").trim();
    void act(async()=>{
      const next:Item={...item,title:field("title"),id:item.id||crypto.randomUUID()};
      if(!next.title)throw Error("Enter a title.");
      if(parcel){
        const folio=digits(field("folio"));
        if(!/^\d{13}$/.test(folio))throw Error("Enter a 13-digit parcel folio.");
        Object.assign(next,{address:field("address"),lat:Number(field("lat")),lng:Number(field("lng")),
          folio:field("folio"),folios:[folio,...(item.folios?.slice(1)??[])],group:field("group"),related:item.related??{}});
      }else{
        next.link=cleanUrl(field("link"));
        if(rss) next.enabled=values.has("enabled");
        else{
          next.meta=field("meta");next.body=field("body");
          next.folio=field("folio");next.developer=field("developer");
          const file=values.get("file");
          if(file instanceof File && file.size){
            const ext=({"image/png":"png","image/jpeg":"jpg","image/webp":"webp"} as Record<string,string>)[file.type];
            if(!ext||file.size>8388608)throw Error("Choose JPEG, PNG or WebP up to 8 MB.");
            const bitmap=await createImageBitmap(file);bitmap.close();
            const path=crypto.randomUUID()+"."+ext;
            const result=await db.storage.from("editor-media").upload(path,file,{contentType:file.type});
            if(result.error)throw result.error;
            next.media=path;delete next.image;
          }
          if(source==="photos"&&!next.image&&!next.media)throw Error("Choose a photo.");
        }
      }
      const table=db.from("content_drafts");
      const result=draft?await table.update({item:next,version:crypto.randomUUID(),updated_at:new Date().toISOString()})
        .eq("id",draft.id).eq("version",draft.version).select("id").single()
        :await table.insert({source,position_index:index,original:index===null?null:item,item:next});
      if(result.error)throw Error(result.error.code==="23505"||result.error.code==="PGRST116"?"Another editor saved a draft. Reopen this record.":result.error.message);
      await reload("Draft saved. Open the draft to review and publish.");
    });
  }
  const folio=item.folio??match?.folio??"";
  return <form onSubmit={save} onChange={()=>{setDirty(true);setConfirm(false)}}>
    <fieldset disabled={busy}>
      <div className="dm-actions"><button type="button" onClick={()=>{if(!dirty||window.confirm("Discard unsaved changes?"))close()}}>← Back to list</button>
        <span>{draft?"Draft":index===null?"New record":"Published record"}</span></div>
      <label>{rss?"Source name":parcel?"Property name":source==="developers"?"Developer name":"Title"}
        <input name="title" defaultValue={item.title} required maxLength={500}/></label>
      {parcel?<><label>Street address<input name="address" required defaultValue={item.address}/></label>
        <div className="dm-pair"><label>Folio<input name="folio" required defaultValue={folio} placeholder="13 digits"/></label>
        <label>Map group<select name="group" defaultValue={item.group||"2_ALL_ONGOING_LAND_GRABS"}>
          {Object.entries(groups).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
        <div className="dm-pair">{(["lat","lng"] as const).map(k=><label key={k}>{k==="lat"?"Latitude":"Longitude"}
          <input type="number" name={k} min={k==="lat"?-90:-180} max={k==="lat"?90:180} step="any" required defaultValue={item[k]}/></label>)}</div>
      </>:<>
        <label>{rss?"Public feed URL":"Source or website URL"}<input type="url" name="link" required={rss} placeholder="https://" defaultValue={item.link}/></label>
        {rss?<label><input type="checkbox" name="enabled" defaultChecked={item.enabled??true}/> Enable article import</label>:<>
        <div className="dm-pair"><label>Property<select name="folio" defaultValue={folio}>
          <option value="">No property</option>
          {folio&&!locations.some(p=>p.folio===folio)&&<option value={folio}>{folio}</option>}
          {locations.map(p=><option value={p.folio} key={p.id}>{p.address} · {p.folio}</option>)}</select></label>
        {source!=="developers"&&<label>Developer<select name="developer" defaultValue={item.developer||""}><option value="">No developer</option>
          {library.developers?.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>}</div>
        <label>Display label or date<input name="meta" defaultValue={item.meta}/></label>
        <label>Description or analysis<textarea rows={6} name="body" defaultValue={item.body}/></label>
        <label>Photo · JPEG, PNG or WebP up to 8 MB<input name="file" type="file" accept="image/jpeg,image/png,image/webp"
          onChange={e=>{const f=e.target.files?.[0];setPreview(f?URL.createObjectURL(f):"")}}/></label>
        {preview?<img src={preview} alt="Selected upload"/>:<Photo item={item}/>}
        </>}
      </>}
      <div className="dm-actions"><button className="primary" disabled={!!draft&&!dirty}>Save draft</button>
        {draft&&!dirty&&<button type="button" onClick={()=>setConfirm(true)}>{rss?"Apply settings":"Publish"}</button>}</div>
      {confirm&&draft&&<div className="dm-confirm">
        <p>{rss?"Save this source to the private subscription list?":"This record and its image will be publicly readable. Both dev and production use this database."}</p>
        <button type="button" className="primary" onClick={()=>void act(async()=>{
          const result=await db.rpc("publish_content",{draft_id:draft.id,expected_version:draft.version});
          if(result.error)throw result.error;
          await reload(rss?"Subscription saved.":"Record published.");
        })}>{rss?"Confirm settings":"Confirm publish"}</button>
        <button type="button" onClick={()=>setConfirm(false)}>Cancel</button></div>}
      {error&&<p role="alert">{error}</p>}
    </fieldset>
  </form>
}

async function importNews(subscription:Item,library:Library,drafts:Draft[],file?:File){
  let xml:string;
  if(file){
    if(file.size>4194304)throw Error("File exceeds 4 MB.");
    xml=await file.text();
  }else{
    const url=cleanUrl(subscription.link||"");
    if(!url)throw Error("Missing subscription URL.");
    const response=await fetch(url,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(12000),referrerPolicy:"no-referrer"});
    if(!response.ok)throw Error("Publisher returned "+response.status);
    xml=await response.text();
  }
  if(xml.length>4194304||/<!DOCTYPE/i.test(xml)) throw Error("Unsupported feed.");
  const doc=new DOMParser().parseFromString(xml,"application/xml");
  if(doc.querySelector("parsererror"))throw Error("Invalid RSS or Atom XML.");
  const seen=new Set([...(library.news??[]),...drafts.filter(d=>d.source==="news").map(d=>d.item)].map(i=>i.link));
  const items=[];
  for(const entry of doc.querySelectorAll("item,entry")){
    const text=(selector:string)=>entry.querySelector(selector)?.textContent?.replace(/<[^>]*>/g," ").trim()||"";
    const title=text("title");
    const raw=entry.querySelector('link[rel="alternate"],link:not([rel])')?.getAttribute("href")||text("link");
    if(!title||!raw)continue;
    let link;
    try{link=cleanUrl(new URL(raw,subscription.link).href)}catch{continue}
    if(seen.has(link))continue;
    seen.add(link);
    items.push({source:"news",item:{id:crypto.randomUUID(),title:title.slice(0,500),meta:subscription.title,link,body:text("description,summary,content").slice(0,2000)}});
    if(items.length===50)break;
  }
  if(items.length){
    const result=await db.from("content_drafts").insert(items);
    if(result.error)throw result.error;
  }
  return items.length;
}

export default function DataManager(){
  const [section,setSection]=useState<Source>("parcel-map");
  const [library,setLibrary]=useState<Library>({});
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [edit,setEdit]=useState<Row>();
  const [query,setQuery]=useState("");
  const [onlyDrafts,setOnly]=useState(false);
  const [status,setStatus]=useState("Loading records…");
  const [busy,setBusy]=useState(true);
  const [ready,setReady]=useState(false);
  async function reload(message=""){
    setBusy(true);
    try{
      const data=await readLibrary();
      setDrafts(data.drafts);setLibrary(data.library);setStatus(message);setEdit(undefined);setReady(true);
    }catch(e){setStatus(fail(e));setReady(false)}
    finally{setBusy(false)}
  }
  useEffect(()=>{const timer=setTimeout(()=>void reload(),0);return ()=>clearTimeout(timer)},[]);
  const pending=drafts.filter(d=>d.source===section);
  const published=library[section]??[];
  const rows:Row[]=[
    ...pending.map(d=>({item:d.item,index:d.position_index,draft:d})),
    ...published.flatMap((item,index)=>pending.some(d=>d.position_index===index)?[]:[{item,index}])
  ];
  const results=rows.filter(r=>(!onlyDrafts||r.draft)&&JSON.stringify(r.item).toLowerCase().replace(/-/g,"").includes(query.trim().toLowerCase().replace(/-/g,"")));
  async function refresh(item:Item,file?:File){
    setBusy(true);
    try{
      const count=await importNews(item,library,drafts,file);
      await reload(count+" new article drafts in News & articles.");
    }catch(e){setStatus(fail(e)+". If the publisher blocks browser access, import an XML file.");setBusy(false)}
  }
  return <main className="dm">
    <div className="dm-title"><div><small>Sitebuilder</small><h1>Data Manager</h1></div>
      {!edit&&<button disabled={busy} onClick={()=>void reload()}>Refresh</button>}</div>
    {!edit&&<nav aria-label="Data sections">{(Object.keys(sections) as Source[]).map(k=>
      <button key={k} aria-pressed={section===k} disabled={busy} onClick={()=>{setSection(k);setQuery("");setOnly(false);setStatus("")}}>{sections[k]}</button>)}</nav>}
    <section><h2>{sections[section]}</h2>
      {status&&<p role="status">{status}</p>}
      {ready&&(edit?<Form source={section} row={edit} library={library} reload={reload} close={()=>setEdit(undefined)}/>:<>
        <div className="dm-actions">
          <input aria-label="Search records" type="search" placeholder="Search records" value={query} onChange={e=>setQuery(e.target.value)}/>
          <label><input type="checkbox" checked={onlyDrafts} onChange={e=>setOnly(e.target.checked)}/> Drafts ({pending.length})</label>
          <button disabled={busy} className="primary" onClick={()=>{setStatus("");setEdit({index:null,item:{title:""}})}}>+ Add record</button>
        </div>
        <p>{results.length} records · {section==="subscriptions"?"Import up to 50 new articles as drafts per source.":"Drafts stay private until you publish."}</p>
        <div className="dm-scroll"><table><thead><tr><th>Record</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{results.map(row=><tr key={row.draft?.id??row.index}>
          <td>{row.item.title}<span>{row.item.address||row.item.meta||row.item.link} {row.item.folio}</span></td>
          <td>{row.draft?<b>Draft</b>:section==="subscriptions"?(row.item.enabled?"Enabled":"Paused"):"Published"}</td>
          <td><button disabled={busy} onClick={()=>{setStatus("");setEdit(row)}}>{row.draft?"Review":"Edit"}</button>
            {section==="subscriptions"&&!row.draft&&row.item.enabled&&<>
              <button disabled={busy} onClick={()=>void refresh(row.item)}>Import articles</button>
              <label>Import XML<input type="file" disabled={busy} accept=".xml,.rss,.atom" onChange={e=>{const f=e.target.files?.[0];if(f)void refresh(row.item,f);e.target.value=""}}/></label>
            </>}
          </td></tr>)}</tbody></table></div>
        {!results.length&&<p>No records found.</p>}
      </>)}
    </section>
  </main>
}
