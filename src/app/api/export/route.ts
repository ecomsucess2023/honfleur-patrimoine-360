import { NextResponse } from "next/server";
import { z } from "zod";
import { auditSchema, validAudit } from "@/lib/fields";
import { cases, csvAudit, decision, saleModel } from "@/lib/model";
import { rules } from "@/lib/rules";
import { authenticated, privateHeaders } from "@/lib/server";
import { sameOrigin } from "@/lib/session";
import { boundedJson } from "@/lib/submission";

const format=z.object({format:z.enum(["json","csv"]),scenario:z.enum(cases),audit:auditSchema});
const error=(status:number,message:string)=>NextResponse.json({message},{status,headers:privateHeaders});
export async function POST(request:Request) {
  if(!await authenticated()) return error(401,"Reconnectez-vous pour exporter votre dossier.");
  if(!sameOrigin(request)) return error(403,"Origine refusée.");
  let input:unknown;
  try { input=await boundedJson(request,3_000_000); }
  catch { return error(400,"Le dossier est trop volumineux ou le format est invalide."); }
  const validated=format.safeParse(input);
  if(!validated.success||!validAudit(validated.data.audit)) return error(422,"Corrigez les champs signalés avant l’export.");
  const {audit,scenario}=validated.data;
  const isCsv=validated.data.format==="csv";
  const body=isCsv?csvAudit(audit):JSON.stringify({audit,version:rules.version,scenario,result:saleModel(audit),outcome:decision(audit,scenario)},null,2);
  return new NextResponse(body,{headers:{
    ...privateHeaders,
    "Content-Type":isCsv?"text/csv; charset=utf-8":"application/json; charset=utf-8",
    "Content-Disposition":`attachment; filename="audit-honfleur.${isCsv?"csv":"json"}"`,
  }});
}
