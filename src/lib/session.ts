import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const sessionName="honfleur_session";
export const sessionSeconds=4*60*60;
const digest=(value:string)=>createHash("sha256").update(value).digest();
export const equalSecret=(a:string,b:string)=>timingSafeEqual(digest(a),digest(b));
const sign=(value:string,secret:string)=>createHmac("sha256",secret).update(value).digest("base64url");

export function configured() {
  return (process.env.AUDIT_PASSWORD?.length??0)>=24 && (process.env.SESSION_SECRET?.length??0)>=32;
}
export function createSession(secret:string, now=Date.now()) {
  const body=Math.floor(now/1000+sessionSeconds)+"."+randomBytes(24).toString("base64url");
  return body+"."+sign(body,secret);
}
export function validSession(token:string|undefined,secret:string|undefined,now=Date.now()) {
  if(!secret||secret.length<32||!token||token.length>150) return false;
  const [expires,nonce,signature,rest]=token.split(".");
  if(rest!==undefined||!/^\d{10}$/.test(expires)||!nonce||!signature||Number(expires)<=now/1000||Number(expires)>now/1000+sessionSeconds) return false;
  return equalSecret(signature,sign(expires+"."+nonce,secret));
}
export function sameOrigin(request:Request) {
  const origin=request.headers.get("origin");
  if(!origin||request.headers.get("sec-fetch-site")==="cross-site") return false;
  try {
    const expected=request.headers.get("host")??new URL(request.url).host;
    const parsed=new URL(origin);
    const protocol=request.headers.get("x-forwarded-proto")??new URL(request.url).protocol.slice(0,-1);
    return parsed.host===expected && parsed.protocol===protocol+":";
  } catch { return false; }
}
