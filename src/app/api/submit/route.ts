import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { allow, authenticated, loadProfile, privateHeaders, redisClient } from "@/lib/server";
import { validAudit } from "@/lib/fields";
import { sameOrigin } from "@/lib/session";
import { boundedJson, submissionSchema, submissionSummary, transmitSummary } from "@/lib/submission";

const json=(status:number,message:string)=>NextResponse.json({success:status===200,message},{status,headers:privateHeaders});
export async function POST(request:Request) {
  if(!await authenticated()) return json(401,"Session expirée. Reconnectez-vous avant de réessayer.");
  if(!sameOrigin(request)) return json(403,"Origine refusée.");
  const accessKey=process.env.WEB3FORMS_ACCESS_KEY;
  const redis=redisClient();
  if(!accessKey||!redis) return json(503,"Envoi indisponible. Vérifier la configuration Web3Forms et Redis.");
  if(!request.headers.get("content-type")?.startsWith("application/json")) return json(415,"Format de requête incorrect.");
  let candidate:unknown;
  try { candidate=await boundedJson(request,250000); }
  catch(error){ return json(error instanceof RangeError?413:400,"Le dossier est trop volumineux ou le format est invalide. Exportez le rapport local."); }
  const parsed=submissionSchema.safeParse(candidate);
  if(!parsed.success||!validAudit(parsed.data.audit)) return json(422,"Consentement explicite et champs valides requis.");
  const date=new Intl.DateTimeFormat("fr-FR",{dateStyle:"long",timeZone:"Europe/Paris"}).format(new Date());
  const message=submissionSummary(parsed.data.audit,loadProfile().audit,date);
  const hash=createHash("sha256").update(process.env.SESSION_SECRET+"\n"+message).digest("hex");
  const key="honfleur:sent:"+hash;
  try {
    const previous=await redis.get(key);
    if(previous==="sent") return json(200,"Ce résumé a déjà été transmis et confirmé par Web3Forms.");
    if(previous==="pending") return json(409,"Un envoi identique est en cours ou son état doit être vérifié auprès du destinataire.");
    if(!await allow("owner",3,"submit")) return json(429,"Limite d’envoi atteinte. Réessayez dans dix minutes.");
    const locked=await redis.set(key,"pending",{nx:true,ex:86400});
    if(!locked) return json(409,"Une demande identique est déjà traitée.");
    const result=await transmitSummary(accessKey,message);
    if(!result.success) {
      if(result.rejected) await redis.del(key);
      return json(502,"Web3Forms n’a pas confirmé l’envoi. Le dossier reste disponible dans votre navigateur.");
    }
    await redis.set(key,"sent",{ex:86400});
    return json(200,"Envoi du résumé confirmé par Web3Forms.");
  } catch {
    return json(503,"Envoi non confirmé. Si une tentative vient d’avoir lieu, vérifiez la réception avant de recommencer.");
  }
}
