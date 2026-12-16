import {execFileSync} from "node:child_process";
import {createClient} from "@supabase/supabase-js";
import {fileURLToPath} from "node:url";

let client;
export function localDatabase(){
  if(client) return client;
  const root=fileURLToPath(new URL("../../",import.meta.url));
  const env=execFileSync("./node_modules/.bin/supabase",["status","-o","env"],{cwd:root,encoding:"utf8",stdio:["ignore","pipe","ignore"]});
  const key=env.match(/^SERVICE_ROLE_KEY="([^"]+)"/m)?.[1];
  if(!key || !env.includes('API_URL="http://127.0.0.1:54321"')) throw Error("Expected local MiamiFiles stack");
  client=createClient("http://127.0.0.1:54321",key,{auth:{persistSession:false,autoRefreshToken:false}});
  return client;
}
export async function saveFeed(id,cards){
  const {error}=await localDatabase().from("feed_sources").upsert({id,cards,visible:true,updated_at:new Date().toISOString()});
  if(error) throw error;
}
