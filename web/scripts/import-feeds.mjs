import {localDatabase,saveFeed} from "./local-feeds.mjs";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
const [prepared,source]=process.argv.slice(2);
if(!prepared||!source) throw Error("Pass prepared feeds directory and extracted public directory");
const db=localDatabase();
const hash=b=>createHash("sha256").update(b).digest("hex");
async function store(bucket,name,bytes,contentType){
  const storage=db.storage.from(bucket);
  const {error}=await storage.upload(name,bytes,{contentType,upsert:true});
  if(error) throw Error(error.message);
  const result=await storage.download(name);
  if(result.error||hash(await result.data.bytes())!==hash(bytes)) throw Error("Verification failed: "+name);
}
for(const file of await readdir(prepared)){
  if(file.endsWith(".webp")) await store("feed-images",file,await readFile(join(prepared,file)),"image/webp");
}
const {error}=await db.storage.updateBucket("feed-images",{public:true});
if(error) throw error;
for(const id of ["photos","stories","filings"]){
  const cards=JSON.parse(await readFile(join(prepared,id+".json"),"utf8"));
  for(const c of cards) if(c.image) c.image=c.image.replace(/^\/feeds\//,"");
  await saveFeed(id,cards);
  console.log(id,cards.length);
}
for(const dir of ["data","exhibits"]){
  for(const file of await readdir(join(source,dir),{recursive:true})){
    if(!/\.(jpg|csv|geojson|json)$/i.test(file)||file.startsWith("website1_sic")) continue;
    const bytes=await readFile(join(source,dir,file));
    const name=dir+"/"+hash(bytes)+"."+file.split(".").pop();
    await store("feed-originals",name,bytes,"application/octet-stream");
    console.log("Verified",file);
  }
}
