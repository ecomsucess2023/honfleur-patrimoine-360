import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const sessionName="honfleur_session";
export const sessionSeconds=4*60*60;
const digest=(value:string)=>createHash("sha256").update(value).digest();
export const equalSecret=(a:string,b:string)=>timingSafeEqual(digest(a),digest(b));
const sign=(value:string,secret:string)=>createHmac("sha256",secret).update(value).digest("base64url");

export function usesPrivateLink() {
  return Boolean(process.env.AUDIT_LINK_TOKEN_SHA256);
}
export function configured() {
  const secretConfigured=(process.env.SESSION_SECRET?.length??0)>=32;
  return secretConfigured && (usesPrivateLink()
    ? /^[a-f0-9]{64}$/.test(process.env.AUDIT_LINK_TOKEN_SHA256??"")
    : (process.env.AUDIT_PASSWORD?.length??0)>=24);
}
export function auditCredentialMatches(input:unknown) {
  if(!configured()||typeof input!=="string") return false;
  if(usesPrivateLink()) {
    return /^[A-Za-z0-9_-]{43}$/.test(input)&&
      equalSecret(digest(input).toString("hex"),process.env.AUDIT_LINK_TOKEN_SHA256!);
  }
  return input.length<=256&&equalSecret(input,process.env.AUDIT_PASSWORD!);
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
