import "server-only";
import { cookies } from "next/headers";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { auditSchema, blankAudit, validAudit } from "./fields";
import { dvfComparables } from "./dvf";
import { configured, sessionName, validSession } from "./session";

export const privateHeaders={"Cache-Control":"private, no-store, max-age=0"};
export async function authenticated() {
  return configured()&&validSession((await cookies()).get(sessionName)?.value,process.env.SESSION_SECRET);
}
export function loadProfile() {
  if(!process.env.HONFLEUR_PROFILE_B64) return {audit:blankAudit(),missing:true};
  try {
    const source=JSON.parse(Buffer.from(process.env.HONFLEUR_PROFILE_B64,"base64").toString("utf8"));
    const parsed=auditSchema.safeParse(source);
    if(parsed.success&&validAudit(parsed.data)) {
      if(!parsed.data.tables.market.length) parsed.data.tables.market=dvfComparables;
      return {audit:parsed.data,missing:false};
    }
  } catch {
    // The interface reports configuration errors without logging private data.
  }
  return {audit:blankAudit(),missing:true};
}
export function redisClient() {
  if(!process.env.UPSTASH_REDIS_REST_URL||!process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  return Redis.fromEnv();
}
const local=new Map<string,{used:number;expires:number}>();
export async function allow(key:string,limit:number,kind:"login"|"submit") {
  const redis=redisClient();
  if(redis) {
    const ratelimit=new Ratelimit({redis,prefix:"honfleur:"+kind,limiter:Ratelimit.fixedWindow(limit,"10 m")});
    return (await ratelimit.limit(key)).success;
  }
  if(process.env.VERCEL||kind==="submit") return false;
  const now=Date.now();
  for(const [k,entry] of local) if(entry.expires<now) local.delete(k);
  if(local.size>2000) return false;
  const entry=local.get(key)??{used:0,expires:now+600000};
  entry.used++;
  local.set(key,entry);
  return entry.used<=limit;
}
