import { z } from "zod";
import { auditSchema, docList, sections, type Audit } from "./fields";
import { eur, decision, rentalModel, saleModel } from "./model";

export const submissionSchema=z.object({consent:z.literal(true),audit:auditSchema,honeypot:z.literal("")});
export async function boundedJson(request:Request,limit:number):Promise<unknown> {
  const reader=request.body?.getReader();
  if(!reader) throw Error("Corps manquant");
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let size=0,text="";
  try {
    while(true){
      const result=await reader.read();
      if(result.done) break;
      size+=result.value.byteLength;
      if(size>limit){
        await reader.cancel();
        throw new RangeError("Corps trop grand");
      }
      text+=decoder.decode(result.value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally { reader.releaseLock(); }
}

export function submissionSummary(audit:Audit, baseline:Audit, date:string) {
  const sale=saleModel(audit);
  const outcome=decision(audit,"Central");
  const rents=["bare","furnished","air"] as const;
  const fields=[...new Map(sections.flatMap(section=>section.fields).map(field=>[field.id,field])).values()];
  const confirmed=fields.flatMap(field=>{
    const val=audit.data[field.id];
    return val?.status==="confirmée"&&val.value!==null?[`${field.label} = ${String(val.value).slice(0,80)}`]:[];
  });
  const updated=fields.flatMap(field=>{
    const val=audit.data[field.id];
    return val?.value!==null&&val?.value!==undefined&&val.value!==baseline.data[field.id]?.value?[`${field.label} = ${String(val.value).slice(0,80)}`]:[];
  });
  const summaries=(list:string[])=>list.join(" · ").slice(0,2600)+(list.join(" · ").length>2600?" […] Rapport local pour la suite.":"");
  const notes=docList.filter(([id])=>audit.data["doc_"+id]?.value!=="Oui");
  return [
    `Audit du ${date}`,
    `Vente simulée ${eur(sale?.prices.net??null)} net vendeur · Impôt français ${eur(sale?.calculatedTax??null)} · Liquidités après frais ${eur(sale?.complete??null)}`,
    `Amortissements simulés ${eur(sale?.amort??null)} · ${sale?.nrStatus??"Fiscalité à compléter"}`,
    ...rents.map((kind,i)=>`${["Location nue","Meublé","Airbnb"][i]} · Cash-flow annuel avant impôt ${eur(rentalModel(audit,kind,{illustrative:true})?.beforeTax??null)}`),
    `Stratégie ${outcome.recommended===null?"Décision à documenter":["Vente immédiate","Vente et réinvestissement","Vente différée","Location nue","Meublé longue durée","Airbnb optimisé"][outcome.recommended]}`,
    "À vérifier – "+outcome.missing.join(" · "),
    "Données confirmées – "+summaries(confirmed),
    "Réponses nouvelles – "+summaries(updated),
    ...notes.map(([,title,pro,question])=>`${pro} · ${title} · ${question}`),
  ].join("\n");
}

export async function transmitSummary(accessKey:string,message:string,send:typeof fetch=fetch) {
  const response=await send("https://api.web3forms.com/submit",{
    method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},
    signal:AbortSignal.timeout(12000),
    body:JSON.stringify({access_key:accessKey,subject:"AUDIT PATRIMONIAL HONFLEUR — Questionnaire complété",message}),
  });
  const result=await response.json().catch(()=>null);
  return {success:response.ok&&result?.success===true,rejected:response.status<500&&result?.success===false};
}
