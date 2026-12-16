import {localDatabase,saveFeed} from "./local-feeds.mjs";
const db=localDatabase();
const {data:files,error}=await db.storage.from("feed-originals").list("data");
if(error) throw error;
const maps=files.filter(file=>file.name.endsWith(".geojson"));
if(maps.length!==1) throw Error("Expected one GeoJSON file in local feed-originals/data");
const {data,error:downloadError}=await db.storage.from("feed-originals").download("data/"+maps[0].name);
if(downloadError) throw downloadError;
const collection=JSON.parse(await data.text());
const sources={};
for(const file of files.filter(f=>f.name.endsWith(".json"))){
  const result=await db.storage.from("feed-originals").download("data/"+file.name);
  if(result.error) throw result.error;
  Object.assign(sources, JSON.parse(await result.data.text()));
}
const photos=sources.verified_featured_street_photos_chronological_oldest_first;
const stories=sources.cards_chronological_oldest_first;
const filings=[...sources.case_1_citadel_griffin_parcel_audits,...sources.miami_beach_questioned_filings_and_roll_audits];
const ids=new Set();
const points=collection.features.map(({geometry,properties:p})=>{
  const [lng,lat]=geometry.coordinates;
  if(geometry.type!=="Point" || !Number.isFinite(lat)|| !Number.isFinite(lng) ||
    Math.abs(lat)>90 || Math.abs(lng)>180 || !p.record_id || ids.has(p.record_id)) throw Error("Invalid or duplicate map record");
  ids.add(p.record_id);
  const folios=[p.folio_13digit,...(p.assemblage_folios_13digit??[])];
  if(!folios.every(f=>/^\d{13}$/.test(f))) throw Error("Invalid map folio");
  const matches=item=>folios.includes(item.folio_13digit);
  const related={
    photos:photos.filter(matches).map(item=>item.photo_id+".webp"),
    stories:stories.filter(matches).map(item=>item.headline),
    filings:filings.filter(matches).map(item=>item.property_name)
  };
  return {folios,related,id:p.record_id,lat,lng,title:p.title,address:p.address,folio:p.folio_formatted,group:p.subtab};
});
if(!points.length) throw Error("No locations");
await saveFeed("parcel-map",points);
console.log("Local map points:",points.length);
