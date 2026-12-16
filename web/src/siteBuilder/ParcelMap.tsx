import {useContext,useEffect,useMemo,useRef,useState} from "react";
import L from "leaflet";
import "leaflet.markercluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import {supabase} from "./client";
import "./ParcelMap.css";

import {ParcelSelection,type Point} from "./parcelSelection";
const groups:Record<string,string>={
  "1_CITADEL_KEN_GRIFFIN":"Citadel & Ken Griffin",
  "2_ALL_ONGOING_LAND_GRABS":"Development activity",
  "3_RELATED_GROUP_AND_ROSS":"Related Group & Ross",
  "4_TERRA_AND_JDS_DEVELOPMENT":"Terra & JDS Development",
  "5_CRESCENT_HEIGHTS_GALBUT":"Crescent Heights & Galbut",
  SEGREGATED_FORECLOSURES_AND_CONDOS:"Foreclosures & condos"
};

function MapCanvas({points,selected,choose}:{points:Point[];selected?:Point;choose:(p:Point)=>void}){
  const host=useRef<HTMLDivElement>(null);
  const map=useRef<L.Map|null>(null);
  const markers=useRef(new Map<string,L.Marker>());
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    const el=host.current!;
    const instance=L.map(el,{scrollWheelZoom:false,maxZoom:19,zoomControl:false}).setView([25.79,-80.16],12);
    map.current=instance;
    L.control.zoom({position:"topright"}).addTo(instance);
    const tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
      maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
    tiles.on("tileerror",()=>setOffline(true)).on("tileload",()=>setOffline(false)).addTo(instance);
    const observer=new ResizeObserver(()=>instance.invalidateSize());
    observer.observe(el);
    return ()=>{observer.disconnect();instance.remove();map.current=null};
  },[]);
  useEffect(()=>{
    const instance=map.current!;
    const layer=L.markerClusterGroup({maxClusterRadius:34,showCoverageOnHover:false,
      iconCreateFunction:c=>L.divIcon({className:"pm-count",html:String(c.getChildCount()),iconSize:[34,34]})});
    const index=markers.current;
    for(const point of points){
      const marker=L.marker([point.lat,point.lng],{title:point.title,icon:L.divIcon({className:"pm-dot",iconSize:[18,18]})});
      marker.on("click",()=>choose(point));
      index.set(point.id,marker);
      layer.addLayer(marker);
    }
    instance.addLayer(layer);
    if(points.length) instance.fitBounds(layer.getBounds(),{padding:[36,36],maxZoom:16,animate:false});
    return ()=>{instance.removeLayer(layer);index.clear()};
  },[points,choose]);
  useEffect(()=>{
    if(!selected)return;
    const instance=map.current!;
    const marker=markers.current.get(selected.id);
    if(!marker)return;
    instance.setView(marker.getLatLng(),Math.max(instance.getZoom(),18),{animate:false});
    const highlight=L.circleMarker(marker.getLatLng(),{radius:18,color:"#be401c",weight:3,interactive:false}).addTo(instance);
    return ()=>{highlight.remove()};
  },[selected,points]);
  return <div className="pm-canvas">
    <div ref={host} role="region" aria-label="Location map" />
    {offline && <span>Some map tiles are unavailable. Browse the location list.</span>}
  </div>
}

export default function ParcelMap({heading,height}:{heading:string;height:number}){
  const [points,setPoints]=useState<Point[]>([]);
  const [message,setMessage]=useState("Loading locations…");
  const [search,setSearch]=useState("");
  const [group,setGroup]=useState("");
  const {selected,choose}=useContext(ParcelSelection);
  useEffect(()=>{
    let active=true;
    async function load(){
      const result=await supabase?.from("feed_sources").select("cards").eq("id","parcel-map").maybeSingle();
      if(!active)return;
      const items=result?.data?.cards;
      if(!Array.isArray(items)||!items.length){setMessage("Map data is unavailable for this site.");return}
      setPoints(items);
      setMessage("");
    }
    void load();
    return ()=>{active=false};
  },[]);
  const filtered=useMemo(()=>{
    const query=search.trim().toLowerCase().replace(/-/g,"");
    return points.filter(p=>(!group||group===p.group)&&
      [p.title,p.address,p.folio,p.id].join(" ").toLowerCase().replace(/-/g,"").includes(query));
  },[points,group,search]);
  function reset(){choose(undefined);setSearch("");setGroup("");setPoints(current=>[...current])}
  return <section className="pm" aria-label={heading}>
    <div className="pm-tools">
      <h2>{heading}</h2>
      <input type="search" aria-label="Search locations" placeholder="Address, name or folio" value={search}
        onChange={e=>{choose(undefined);setSearch(e.target.value)}}/>
      <select aria-label="Location group" value={group} onChange={e=>{choose(undefined);setGroup(e.target.value)}}>
        <option value="">All groups</option>
        {Object.entries(groups).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
      <button onClick={reset}>Reset</button>
    </div>
    {message?<p role="status">{message}</p>:<div className="pm-body" style={{height}}>
      <MapCanvas points={filtered} selected={selected} choose={choose}/>
      <aside>
        {selected?<div className="pm-detail">
          <button onClick={()=>choose(undefined)}>← Back to results</button>
          <small>{groups[selected.group]}</small>
          <h3>{selected.title}</h3><p>{selected.address}</p>
          <small>Folio</small><p>{selected.folio}</p>
          {selected.related && <p role="status">{selected.related.photos.length} photos · {selected.related.stories.length} stories · {selected.related.filings.length} filing reviews</p>}
          <small>Coordinates</small><p>{selected.lat}, {selected.lng}</p>
          <a href={`https://www.openstreetmap.org/?mlat=${selected.lat}&mlon=${selected.lng}#map=18/${selected.lat}/${selected.lng}`} target="_blank" rel="noreferrer">Open in OpenStreetMap ↗</a>
        </div>:<>
          <strong role="status">{filtered.length} of {points.length} locations</strong>
          {!filtered.length && <p>Try another search or reset the filters.</p>}
          {filtered.map(p=><button key={p.id} onClick={()=>choose(p)}>{p.title}<span>{p.address} · {p.folio}</span></button>)}
        </>}
      </aside>
    </div>}
    <footer>Source · MiamiFiles, December 2026. Markers show supplied locations. Parcel boundaries are unavailable.</footer>
  </section>
}
