import {localDatabase,saveFeed} from "./local-feeds.mjs";
const db=localDatabase();
const {data:files,error}=await db.storage.from("feed-originals").list("data");
if(error) throw error;
const maps=files.filter(file=>file.name.endsWith(".geojson"));
if(maps.length!==1) throw Error("Expected one GeoJSON file in local feed-originals/data");
const {data,error:downloadError}=await db.storage.from("feed-originals").download("data/"+maps[0].name);
if(downloadError) throw downloadError;
const collection=JSON.parse(await data.text());
const ids=new Set();
const points=collection.features.map(({geometry,properties:p})=>{
  const [lng,lat]=geometry.coordinates;
  if(geometry.type!=="Point" || !Number.isFinite(lat)|| !Number.isFinite(lng) ||
    Math.abs(lat)>90 || Math.abs(lng)>180 || !p.record_id || ids.has(p.record_id)) throw Error("Invalid or duplicate map record");
  ids.add(p.record_id);
  return {id:p.record_id,lat,lng,title:p.title,address:p.address,folio:p.folio_formatted,group:p.subtab};
});
if(!points.length) throw Error("No locations");
await saveFeed("parcel-map",points);
console.log("Local map points:",points.length);
