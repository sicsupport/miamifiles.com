import {saveFeed} from "./local-feeds.mjs";
import { SaxesParser } from "saxes";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const clean = value => value.replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
function articleLink(raw, base) {
  if (!raw) return;
  try {
    const url = new URL(raw, base);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { return; }
}

export function parseFeed(xml, source) {
  const parser = new SaxesParser();
  const cards = [], seen = new Set(), stack = [];
  let entry, depth, field;
  parser.on("doctype",()=>{throw Error("DOCTYPE unsupported")});
  parser.on("opentag",tag=>{
    const name = tag.name.split(":").pop().toLowerCase();
    stack.push(name);
    if (stack.length===1 && !["rss","rdf","feed"].includes(name)) throw Error("Expected RSS or Atom");
    if (!entry && ["item","entry"].includes(name)) {
      entry = {};
      depth = stack.length;
    } else if (entry && stack.length===depth+1) {
      field = name;
      if(name==="link" && tag.attributes.href) {
        if(!tag.attributes.rel || tag.attributes.rel==="alternate") entry.link=tag.attributes.href;
        field=undefined;
      }
    }
  });
  function append(text) {
    if(entry && ["title","description","summary","content","encoded","link","pubdate","published","updated","guid","id"].includes(field))
      entry[field]=(entry[field]??"")+text;
  }
  parser.on("text",append);
  parser.on("cdata",append);
  parser.on("closetag",()=>{
    if(entry && stack.length===depth+1) field=undefined;
    if(entry && stack.length===depth) {
      const title=clean(entry.title||"");
      const link=articleLink(entry.link?.trim(),source.url);
      const key=link || entry.guid || entry.id || title;
      const date=new Date(entry.pubdate||entry.published||entry.updated);
      const meta=Number.isFinite(date.getTime()) ? source.name+" · "+date.toISOString().slice(0,10) : source.name;
      const body=clean(entry.description||entry.summary||entry.content||entry.encoded||"").slice(0,600);
      if(title && !seen.has(key) && cards.length<50) cards.push({title,body,meta,link});
      seen.add(key);
      entry=undefined;
    }
    stack.pop();
  });
  parser.write(xml).close();
  if(!cards.length) throw Error("No usable entries");
  return cards;
}

async function download(url) {
  if(url==="sample.xml") return readFile(new URL("./sample.xml",import.meta.url),"utf8");
  const address=new URL(url);
  if(address.protocol!=="https:" || address.username || address.password) throw Error("Use a public HTTPS feed");
  const response=await fetch(address,{redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw Error("HTTP "+response.status);
  const chunks=[];
  let size=0;
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>4*1024*1024) throw Error("Feed exceeds 4 MiB");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function refresh(){
  const sources=JSON.parse(await readFile(new URL("../src/siteBuilder/subscriptions.json",import.meta.url),"utf8"));
  let failed=false;
  const ids=new Set();
  for(const source of sources){
    try{
      if(!/^[a-z0-9-]+$/.test(source.id)||ids.has(source.id)) throw Error("Invalid or duplicate subscription ID");
      ids.add(source.id);
      const cards=parseFeed(await download(source.url),source);
      await saveFeed("rss-"+source.id,cards);
      console.log(source.id,cards.length,"items");
    }catch(error){
      failed=true;
      console.error(source.id,error.message,"Previous snapshot retained");
    }
  }
  return failed;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const watch=process.argv.includes("--watch");
  do{
    const failed=await refresh();
    if(!watch) process.exitCode=Number(failed);
    else await wait(15*60*1000);
  }while(watch);
}
