"use client";
import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText, Printer, Send } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { validAudit, docList, documentFields, personal, projection, property, rentals, sale, strategicNames, tax, type Audit } from "@/lib/fields";
import { csvAudit, datesFor, decision, eur, fmtDate, historyModel, hold, holdType, invest, loanCsv, num, pct, rentalModel, saleModel, str, weightedMarket, type Case } from "@/lib/model";
import { rules } from "@/lib/rules";
import { submissionSummary } from "@/lib/submission";
import { CaseSelect, DataTable, GrowthChart, Stats } from "./display";
import { FieldControl, Register, Sections } from "./editor";
import { Button, Card } from "./ui/primitives";

const amount=(value:number|null|undefined,digits=0)=>eur(value??null,digits);
const percent=(value:number|null|undefined)=>pct(value??null);
const dash="À compléter";
const rentalNames=["Nue","Meublée","Airbnb"];
const types=["bare","furnished","air"] as const;
export function download(name:string,type:string,body:string) {
  const url=URL.createObjectURL(new Blob([body],{type}));
  const link=document.createElement("a");
  link.href=url;link.download=name;link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export function Documents({audit}:{audit:Audit}) {
  return <Card className="padded">
    <div className="panel-heading"><div><h3>Pièces à réunir</h3><p>Priorité au tableau bancaire, à l’acte, aux amortissements et à la résidence fiscale.</p></div>
      <span className="pill">{docList.filter(([id])=>str(audit.data,"doc_"+id)==="Oui").length} / {docList.length}</span></div>
    <div className="doc-list">{docList.map(([id,title,contact,question],index)=><div className="doc" key={id}>
      <div className="doc-copy"><FileText size={17}/><div><strong>{title}</strong><span>{contact}</span><p>{question}</p></div></div>
      <FieldControl spec={documentFields[index]}/>
      <Button aria-label={"Télécharger la demande – "+title} onClick={()=>{
        const address=str(audit.data,"address");
        download("demande-"+id+".txt","text/plain;charset=utf-8",`Objet : dossier patrimonial – ${title}\n\nBonjour,\n\nJe prépare l’audit de mon appartement${address?" situé au "+address:" à Honfleur"}. ${question}\n\nMerci pour votre aide.\n\nCordialement,\n`);
      }}><Download size={16}/>Demande</Button>
    </div>)}</div>
  </Card>;
}

export function Property() {
  const file=useRef<HTMLInputElement>(null);
  const [message,setMessage]=useState("");
  const {setValue}=useFormContext<Audit>();
  return <div className="stack"><Sections items={property} defaultOpen/><Register table="loan" title="Échéancier bancaire"
    note="CSV UTF-8 séparé par des points-virgules. Colonnes : date;balance;principal;interest;insurance. Un import remplace le tableau courant."
    extra={<>
      <input ref={file} hidden type="file" accept=".csv,text/csv" onChange={async event=>{
        const input=event.currentTarget; const next=input.files?.[0]; if(!next) return;
        try {
          if(next.size>2e6) throw Error("Le CSV dépasse 2 Mo.");
          const rows=loanCsv(await next.text());
          if(!window.confirm("Remplacer l’échéancier saisi par "+rows.length+" échéances ?")) return;
          setValue("tables.loan",rows,{shouldDirty:true}); setMessage(rows.length+" échéances importées.");
        } catch(error){setMessage(error instanceof Error?error.message:"Import impossible.");}
        finally {input.value="";}
      }}/><Button onClick={()=>file.current?.click()}><FileSpreadsheet size={16}/>Importer un CSV</Button>
    </>}/>
    {message&&<p role="status" className="notice">{message}</p>}
  </div>;
}

export function SaleResults({audit,compact=false}:{audit:Audit;compact?:boolean}) {
  const result=saleModel(audit);
  if(!result) return <p className="notice">Complétez le prix, la date, les honoraires et la base d’acquisition.</p>;
  const {prices,best,classic}=result;
  return <div className="stack">
    <Stats items={[
      {label:"Net vendeur",value:amount(prices.net),note:"Honoraire TTC "+amount(prices.fee)},
      {label:"Capital après impôt français",value:amount(result.indicative),note:"Avant autres frais et versements",accent:true},
      {label:"Liquidités simulées après frais",value:amount(result.complete),note:result.missingCosts.length?result.missingCosts.length+" postes à compléter":"Selon paramètres saisis"},
    ]}/>
    <Card className="padded"><div className="panel-heading"><div><h3>Du prix de vente au capital disponible</h3><p>Signature le {fmtDate(result.date)} · {result.elapsed} années de détention complètes</p></div></div>
      <div className="waterfall">{[
        ["Prix payé par l’acquéreur",prices.buyer],["Prix fiscal figurant à l’acte",prices.fiscal],["Net vendeur",prices.net],["Net vendeur à votre quote-part",result.ownNet],
        ["Capital restant dû",result.debt],["Fiscalité française calculée",result.calculatedTax],["Capital avant autres frais",result.indicative],
        ["Sorties complémentaires",result.complete===null||result.indicative===null?null:result.indicative-result.complete],["Liquidités après frais",result.complete],
      ].map(([label,v])=><div className="waterfall-row" key={String(label)}><span>{label}</span><div><i style={{width:(typeof v==="number"?Math.min(100,Math.abs(v)/prices.buyer*100):0)+"%"}}/></div><b>{amount(typeof v==="number"?v:null,2)}</b></div>)}</div>
      <p className="caption">Plafond réglementaire estimatif de l’indemnité bancaire {amount(result.maxIra,2)}. Appliquer les clauses et les dispenses du contrat.</p>
    </Card>
    <Card className="padded"><div className="panel-heading"><div><h3>Scénarios fiscaux de référence</h3><p>Calculs au solde bancaire saisi, avant frais annexes.</p></div></div>
      <DataTable headers={["Hypothèse","Fiscalité","Capital disponible"]} rows={[
        ["Régime des particuliers · forfaits · sans réintégration",amount(classic.total,2),amount(result.beforeOtherReference,2)],
        ["Exonération totale conditionnelle",amount(0),amount(result.referenceFull,2)],
        ["Plafond non-résident de 150 000 € · conditionnel",amount(result.capped?.total,2),amount(result.capped&&result.debt!==null?result.ownNet-result.debt-result.capped.total:null,2)],
      ]}/>
      <p className="caption">{result.nrStatus}. Le scénario d’exonération non-résident utilise le plafond sur les bases nettes après abattements.</p>
    </Card>
    {best&&<Card className="padded"><h3>Décomposition de la plus-value</h3>
      <DataTable headers={["Poste","Montant / taux"]} rows={[
        ["Acquisition corrigée",amount(best.basis,2)],["Plus-value brute",amount(best.gross,2)],
        ["Abattement IR",percent(best.relief.ir)],["Abattement social",percent(best.relief.social)],
        ["Base IR",amount(best.irBase,2)],["Base sociale",amount(best.socialBase,2)],["Impôt",amount(best.ir,2)],
        ["Prélèvements sociaux",amount(best.social,2)],["Surtaxe",amount(best.extra,2)],["Total",amount(best.total,2)],
      ]}/>
    </Card>}
    {result.professional&&<Card className="padded"><h3>Plus-value professionnelle simulée</h3>
      <DataTable headers={["Poste","Montant"]} rows={[
        ["Gain",amount(result.professional.gain)],["Court terme",amount(result.professional.short)],
        ["Long terme",amount(result.professional.long)],["Base court terme",amount(result.professional.shortBase)],
        ["Base long terme",amount(result.professional.longBase)],["Impôt et cotisations estimés",amount(result.professional.tax)],
      ]}/></Card>}
    {!compact&&<Card className="padded"><h3>Forfaits et frais réels</h3>
      <p className="caption">{result.method?"Méthode "+result.method.name+" la moins imposée parmi les options chiffrées.":"Compléter la fiscalité pour départager les méthodes."}</p>
      <DataTable headers={["Méthode","Acquisition","Travaux","Impôt","Économie vs base non majorée"]} rows={result.methods.map(method=>[
        method.name+" · "+({A:"Réels / réels",B:"Réels / 15 %",C:"7,5 % / réels",D:"7,5 % / 15 %"}[method.name]),
        amount(method.fees,2),amount(method.works,2),amount(method.tax?.total,2),amount(method.tax&&result.plain?result.plain.total-method.tax.total:null,2),
      ])}/></Card>}
    {!compact&&result.sensitivity.length>0&&<Card className="padded"><h3>Sensibilité aux amortissements LMNP</h3>
      <DataTable headers={["Réintégration","Fiscalité estimée","Capital avant autres frais"]} rows={result.sensitivity.map(r=>[amount(r.amort),amount(r.tax),amount(r.beforeFees)])}/>
    </Card>}
    {result.warnings.length>0&&<div className="notice"><strong>Hypothèses à valider</strong><ul>{result.warnings.map(warning=><li key={warning}>{warning}</li>)}</ul></div>}
  </div>;
}

export function Sale({audit}:{audit:Audit}) {
  const {setValue}=useFormContext<Audit>();
  const price=num(audit.data,"price");
  return <div className="stack"><Card className="padded range-card">
    <label htmlFor="sale-range">Prix de vente simulé <strong>{amount(price)}</strong></label>
    <input id="sale-range" type="range" min="200000" max="350000" step="1000" value={price??275000}
      onChange={event=>setValue("data.price",{value:Number(event.target.value),status:"estimée"},{shouldDirty:true})}/>
    <div><span>200 000 €</span><span>{str(audit.data,"priceFormat")||"Type de prix à définir"}</span><span>350 000 €</span></div>
  </Card><SaleResults audit={audit}/><Sections items={sale} defaultOpen/></div>;
}
export function Tax({audit}:{audit:Audit}) {
  return <div className="stack"><Card className="padded"><h3>Exonération de 150 000 €</h3>
    <p>{saleModel(audit)?.nrStatus??dash}. L’ancienne résidence principale après départ et le premier remploi disposent de conditions distinctes.</p>
    <p className="caption">Version fiscale {rules.version}. Le montant réintégrable validé doit être net des exclusions, avec contrôle des travaux.</p>
    <Sources/></Card><Sections items={tax} defaultOpen/><Register table="works" title="Registre des travaux" note="Le rapprochement factures, assurance et amortissements évite de compter deux fois une même dépense."/></div>;
}
export function RentalResults({audit}:{audit:Audit}) {
  const equity=saleModel(audit)?.complete??null;
  const rows=types.map(type=>rentalModel(audit,type,{equity,illustrative:true}));
  const rates=[10,15,20,25,30].map(rate=>[rate,rentalModel(audit,"air",{management:rate/100,equity,illustrative:true})] as const);
  const bare=rows[0],furn=rows[1],air=rows[2];
  const thresholds=decision(audit,"Central").thresholds;
  return <div className="stack"><Stats items={[
    {label:"Location nue · par mois",value:amount(bare?bare.beforeTax/12:null),note:"Cash-flow indicatif avant impôt"},
    {label:"Meublé · par mois",value:amount(furn?furn.beforeTax/12:null),note:"Cash-flow indicatif avant impôt"},
    {label:"Airbnb · par mois",value:amount(air?air.beforeTax/12:null),note:"Cash-flow indicatif avant impôt"},
  ]}/><Card className="padded"><h3>Comparaison locative annuelle</h3>
    <p className="caption">Les montants avant impôt sont illustratifs si des charges restent inconnues. L’impôt locatif doit être renseigné ou estimé via un régime vérifié.</p>
    <DataTable headers={["Indicateur",...rentalNames]} rows={[
      ["Revenu brut",...rows.map(r=>amount(r?.gross))],["Revenu après vacance et impayés",...rows.map(r=>amount(r?.receipts))],
      ["Frais fixes hors crédit",...rows.map(r=>amount(r?.fixed))],["Annuité de crédit",...rows.map(r=>amount(r?.debt,2))],
      ["Cash-flow avant impôt",...rows.map(r=>amount(r?.beforeTax))],["Cash-flow après impôt",...rows.map(r=>amount(r?.afterTax))],
      ["Capital remboursé",...rows.map(r=>amount(r?.principal))],["Enrichissement hors variation du prix",...rows.map(r=>amount(r?.wealth))],
      ["Rendement brut sur valeur actuelle",...rows.map(r=>percent(r?.grossYield))],["Rendement net avant crédit",...rows.map(r=>percent(r?.netYield))],
      ["Rendement net après impôt avant crédit",...rows.map(r=>percent(r?.afterTaxYield))],["Rendement sur liquidités immobilisées",...rows.map(r=>percent(r?.equityReturn))],
      ["Équilibre · loyer mensuel ou CA annuel Airbnb",...rows.map((r,i)=>amount(r?.breakEven==null?null:r.breakEven/(i===2?1:12)))],
    ]}/><p className="caption">Surloyer meublé pour rattraper le nu {amount(thresholds.furnishedPremium)} / mois. CA Airbnb pour rattraper le nu {amount(thresholds.airBreak)} / an, avant impôt.</p>
  </Card><Card className="padded"><h3>Effet de la conciergerie</h3>
    <DataTable headers={["Taux","Cash-flow annuel avant impôt","Cash-flow annuel après impôt"]} rows={rates.map(([rate,r])=>[rate+" %",amount(r?.beforeTax),amount(r?.afterTax)])}/>
    <p className="caption">Airbnb · {air?.nights==null?"Nuits à compléter":Math.round(air.nights)+" nuits"} · {air?.stays==null?"séjours à compléter":Math.round(air.stays)+" séjours"} · Temps de gestion valorisé {amount(air?.timeCost)} / an.</p>
  </Card></div>;
}
export function Rentals({audit}:{audit:Audit}) {
  return <div className="stack"><RentalResults audit={audit}/><Card className="padded"><h3>Location touristique à Honfleur</h3><p>Vérifier auprès de la Ville l’enregistrement et, pour un logement d’habitation loué de manière répétée, l’autorisation préalable de changement d’usage. Consulter aussi le règlement de copropriété et le DPE.</p><Sources start={11} end={12}/></Card><Sections items={rentals} defaultOpen/></div>;
}

export function HistoryResults({audit}:{audit:Audit}) {
  const h=historyModel(audit);
  return <div className="stack"><Stats items={[
    {label:"Résultat économique personnel",value:amount(h.personal?.result),note:"Flux datés et sortie · TRI "+percent(h.personal?.irr)},
    {label:"Résultat économique familial",value:amount(h.global?.result),note:"Flux externes · TRI "+percent(h.global?.irr)},
    {label:"Liquidités après vente",value:amount(h.capital),note:"Après dette et versement familial"},
  ]}/><Card className="padded"><h3>Trésorerie et résultat économique</h3>
    <DataTable headers={["Année","Recettes","Charges","Échéances","Capital","Intérêts","Trésorerie","Résultat","Rendement sur coût"]} rows={h.rows.map(r=>[
      r.year,amount(r.income),amount(r.expenses),amount(r.payment),amount(r.principal),amount(r.interest),amount(r.cash),
      r.split===false?"Ventilation incohérente":amount(r.economic),percent(r.yield),
    ])}/>
    <p className="caption">Apports saisis cumulés · personnels {amount(h.own)} · familiaux {amount(h.family)}.</p>
    <p className="caption">Septembre 2026 · écart après la commission historique {amount(h.discrepancy,2)}. Identifier le poste auprès de la conciergerie avant de clôturer l’exercice.</p>
    <p className="caption">{str(audit.data,"familyContext")}</p>
    <p className="caption">Sommes exigibles du registre {amount(h.familyRegisterDue)}. Reporter uniquement le montant rapproché dans les frais de sortie.</p>
    {audit.tables.family.length>0&&<DataTable headers={["Nature","Total du registre"]} rows={Object.entries(h.contributions).map(([type,value])=>[type,amount(value)])}/>}
  </Card></div>;
}
export function History({audit}:{audit:Audit}) {
  return <div className="stack"><HistoryResults audit={audit}/>
    <Register table="history" title="Exercices annuels" note="Le capital remboursé affecte la trésorerie. Les intérêts affectent aussi le résultat économique."/>
    <Register table="family" title="Contributions familiales" note="Distinguer dons, avances et dettes. Les montants historiques évoqués peuvent se recouper."/>
    <Register table="flows" title="Flux datés du TRI" note="Saisir l’apport et les flux nets datés après rapprochement. Le produit de cession est ajouté automatiquement."/>
  </div>;
}

export function Market({audit}:{audit:Audit}) {
  return <div className="stack"><Card className="padded"><h3>Références comparables</h3>
    <p className="caption">Quartiles 25 %, 50 % et 75 % appliqués au prix par m² des comparables sélectionnés et sourcés. Ajustements et état du bien à apprécier.</p>
    <DataTable headers={["Type","Références","Basse","Médiane","Haute"]} rows={weightedMarket(audit).map(r=>[r.type,r.count,amount(r.low),amount(r.median),amount(r.high)])}/>
    <p className="caption">L’extrait DVF 2025–S1 2026 retient des appartements de 50 à 80 m² et trois pièces principales. Les ventes avec dépendances, dont la référence de la rue Haute, sont consultables et exclues par défaut des quartiles. La surface bâtie DVF peut différer de la surface Carrez. Ajoutez vos références locatives vérifiables.</p><Sources start={9} end={12}/>
  </Card><Register table="market" title="Transactions, annonces et estimations" note="Pour être pris en compte, chaque comparable doit être daté, sourcé et explicitement inclus."/>
    <Register table="agency" title="Propositions d’agences" note="Comparer les honoraires TTC, la valeur attendue et les conditions du mandat."/></div>;
}
export function Risks({audit}:{audit:Audit}) {
  const date=datesFor(audit).find(d=>d>str(audit.data,"saleDate")&&Number(d.slice(0,4))>=2031);
  const rows=[5000,10000,20000,40000].map(cost=>{
    const value=date?hold(audit,date,holdType(audit),"Central",cost):null;
    return [amount(cost),amount(value?.final),amount(value?.npv)];
  });
  return <div className="stack"><Card className="padded"><h3>Résistance aux travaux imprévus</h3>
    <p className="caption">Sortie projetée au {fmtDate(date??"")} sous l’exploitation retenue pour la vente différée, travaux payés au départ.</p>
    <DataTable headers={["Choc de travaux","Patrimoine cumulé","Valeur actualisée"]} rows={rows}/>
  </Card><Register table="risks" title="Audit du risque de conservation" note="Probabilité et gravité sont des appréciations qualitatives documentées." fixed/></div>;
}

export function Calendar({audit,scenario,onScenario}:{audit:Audit;scenario:Case;onScenario:(value:Case)=>void}) {
  const rows=datesFor(audit).map(date=>{
    const r=hold(audit,date,holdType(audit),scenario);
    const estimated=r?.futureSale??saleModel(audit,{date});
    return [fmtDate(date),amount(r?.futurePrice??estimated?.prices.net),amount(estimated?.debt),amount(r?.income),amount(r?.costs),amount(r?.annualTax),
      amount(estimated?.calculatedTax),amount(r?.exit),amount(r?.npv),percent(r?.annualized),amount(r?.relative)];
  });
  return <div className="stack"><Card className="padded"><div className="panel-heading"><div><h3>Calendrier de cession</h3><p>Solde, impôt et résultat de conservation selon la date de signature.</p></div><CaseSelect value={scenario} onChange={onScenario}/></div>
    <DataTable headers={["Date","Valeur","Solde bancaire","Loyers cumulés","Charges d’exploitation","Impôts locatifs","Impôt de vente","Capital de sortie*","VAN*","Annualisé*","Gain fiscal anniversaire"]} rows={rows}/>
    <p className="caption">* Projections illustratives. Frais inconnus exclus. Selon les montants renseignés, les résultats utilisent les flux locatifs après impôt ou avant impôt. Valeur actualisée au jour de la vente de référence.</p>
  </Card><Sections items={[projection[0]]} defaultOpen/></div>;
}
export function Reinvestment({audit}:{audit:Audit}) {
  const s=saleModel(audit,{illustrative:true}), capital=s?.complete??s?.modelled??null;
  const rates=["return1","return2","return3","return4"].map(k=>num(audit.data,k)).map(v=>v===null?null:v/100);
  const periods=[1,3,5,10,20];
  const totalAllocated=audit.tables.supports.reduce((sum,r)=>sum+(num(r.cells,"allocated")??0),0);
  const portfolio=totalAllocated===100&&audit.tables.supports.every(r=>!num(r.cells,"allocated")||["gross","fee","tax"].every(key=>num(r.cells,key)!==null))?
    audit.tables.supports.reduce((sum,r)=>sum+(num(r.cells,"allocated")??0)*((num(r.cells,"gross")??0)-(num(r.cells,"fee")??0)-(num(r.cells,"tax")??0))/10000,0):null;
  const active=[...rates,...(portfolio===null?[]:[portfolio])];
  const stress=totalAllocated===100&&audit.tables.supports.every(r=>!num(r.cells,"allocated")||num(r.cells,"loss")!==null)?
    audit.tables.supports.reduce((sum,r)=>sum+(num(r.cells,"allocated")??0)*(num(r.cells,"loss")??0)/10000,0):null;
  const startingPortfolio=invest(audit,capital,0,portfolio);
  return <div className="stack"><Card className="padded"><div className="panel-heading"><div><h3>Capital après réinvestissement</h3>
    <p>Base {amount(capital)} · {s?.complete==null?"simulée sur frais connus":"après frais renseignés"} · hypothèses non garanties.</p></div></div>
    {startingPortfolio&&stress!==null&&<p className="caption">Perte simultanée en stress {percent(stress)} sur la part investie, soit {amount(startingPortfolio.invested*stress)}.</p>}
    <GrowthChart rows={[0,...periods].map(year=>({year:year+" ans",value:invest(audit,capital,year,rates[1])?.nominal??null}))}/>
    <DataTable headers={["Horizon",...active.map((r,index)=>"Scénario "+(index+1)+" · "+percent(r))]} rows={periods.map(year=>[
      year+" ans",...active.map(rate=>{
        const r=invest(audit,capital,year,rate);
        return <><strong>{amount(r?.nominal)}</strong><br/><small>Réel {amount(r?.real)} · retrait {amount(r?.monthly)}/mois</small></>;
      }),
    ])}/>
  </Card><Sections items={[projection[1]]} defaultOpen/><Register table="supports" title="Allocation et risque des supports" note={"Allocation saisie : "+totalAllocated+" %. Atteindre 100 % et renseigner les rendements, frais et frottements pour voir le scénario de portefeuille."} fixed/></div>;
}

export function Strategy({audit,scenario,onScenario,compact=false}:{audit:Audit;scenario:Case;onScenario:(next:Case)=>void;compact?:boolean}) {
  const result=decision(audit,scenario), t=result.thresholds;
  return <div className="stack"><Card className="padded"><div className="panel-heading">
    <div><h3>{result.recommended===null?"Décision à documenter":strategicNames[result.recommended]}</h3>
      <p>{result.recommended===null?"Les éléments ci-dessous peuvent inverser le classement.":"Option la mieux classée selon les hypothèses et notes saisies."}</p></div><span className="pill">{Math.round(result.reliability*100)} % de critères renseignés</span></div>
    {result.missing.length>0&&<ul className="plain-list">{result.missing.map(item=><li key={item}>{item}</li>)}</ul>}
    <p className="caption">Note sur 100 : somme des notes sur 10 pondérées, divisée par la somme des poids, multipliée par 10. La VAN à 10 ans est normalisée entre les stratégies disponibles.</p>
  </Card><Card className="padded"><div className="panel-heading"><h3>Comparaison des stratégies</h3><CaseSelect value={scenario} onChange={onScenario}/></div>
    <DataTable headers={["Stratégie","Trésorerie immédiate","Flux mensuel net","Patrimoine 5 ans*","Patrimoine 10 ans*","Fiscalité de sortie","Rdt fonds propres","VAN*","Note","Contrainte personnelle"]}
      rows={result.choices.map((choice,i)=>[strategicNames[i],amount(choice.immediate),i<2?"Sans objet":amount(choice.monthly),amount(choice.wealth5),
        amount(choice.wealth10),amount(choice.tax),percent(choice.returnOnEquity),amount(choice.npv),choice.score===null?dash:Math.round(choice.score)+"/100",choice.restriction||"—"])}/>
    <p className="caption">* Projections illustratives. Les notes de liquidité, risque, liberté, simplicité et charge mentale sont saisies dans le questionnaire stratégique.</p>
  </Card><Card className="padded"><h3>Critères qualitatifs de l’arbitrage</h3>
    <DataTable headers={["Stratégie","Liquidité","Maîtrise des risques","Liberté géographique","Simplicité","Faible charge mentale"]} rows={result.choices.map((choice,i)=>[
      strategicNames[i], ...choice.points.slice(1).map(point=>point===null?dash:point+"/10"),
    ])}/>
  </Card><Card className="padded"><h3>Seuils qui peuvent changer la décision</h3>
    <DataTable headers={["Seuil","Valeur"]} rows={[
      ["Prix minimal dans la fourchette de vente",amount(t.minPrice)],["Loyer mensuel d’équilibre avant impôt",amount(t.bareBreak)],
      ["Surloyer meublé nécessaire avant impôt",amount(t.furnishedPremium)],["CA Airbnb pour dépasser le nu avant impôt",amount(t.airBreak)],
      ["Travaux maximaux à scénario comparable",amount(t.maxWork)],["Rendement annuel alternatif minimal sur 10 ans",percent(t.minAlternative)],
      ["Fiscalité maximale compatible avec le capital minimal",amount(t.maxAcceptTax)],
    ]}/>
  </Card>{!compact&&<><Sections items={personal} defaultOpen/><Register table="scores" title="Notes qualitatives par stratégie" note="Saisir une note haute lorsque la stratégie répond bien à un critère." fixed/></>}</div>;
}

export function Sources({start=0,end=rules.sources.length}:{start?:number;end?:number}) {
  return <ul className="sources">{rules.sources.slice(start,end).map(([label,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}</ul>;
}

export function Report({audit,initial,scenario,onScenario,publicForm=false}:{audit:Audit;initial:Audit;scenario:Case;onScenario:(v:Case)=>void;publicForm?:boolean}) {
  const [consent,setConsent]=useState(false),[preview,setPreview]=useState(false),[pending,setPending]=useState(false),[message,setMessage]=useState(""),[honeypot,setHoneypot]=useState("");
  useEffect(()=>setConsent(false),[audit]);
  const result=saleModel(audit), outcome=decision(audit,scenario);
  const [exportError,setExportError]=useState("");
  const [date]=useState(()=>new Intl.DateTimeFormat("fr-FR",{dateStyle:"long",timeZone:"Europe/Paris"}).format(new Date()));
  async function exportReport(format:"json"|"csv"|"pdf") {
    setExportError("");
    try {
      if(publicForm){
        if(format==="pdf"){window.print();return;}
        if(!validAudit(audit)) throw Error("Corrigez les champs signalés avant l’export.");
        const body=format==="csv"?csvAudit(audit):JSON.stringify({audit,version:rules.version,scenario,result,outcome},null,2);
        download("audit-honfleur."+format,format==="csv"?"text/csv; charset=utf-8":"application/json; charset=utf-8",body);
        return;
      }
      if(format==="pdf"){
        const session=await fetch("/api/session",{cache:"no-store"});
        if(session.status!==204) throw Error("Reconnectez-vous pour imprimer le dossier.");
        window.print();
        return;
      }
      const response=await fetch("/api/export",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({format,scenario,audit})});
      if(!response.ok) {
        const error=await response.json();
        throw Error(error.message??"L’export a échoué.");
      }
      download("audit-honfleur."+format, response.headers.get("Content-Type")??"text/plain",await response.text());
    } catch(error){setExportError(error instanceof Error?error.message:"Connexion interrompue.");}
  }
  async function submit(){
    if(!consent||pending) return;
    setPending(true);setMessage("");
    try {
      const response=await fetch("/api/submit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({consent,audit,honeypot})});
      const data=await response.json();
      setMessage(data.message??"Réponse d’envoi inconnue.");
    } catch {setMessage("Connexion interrompue. Vérifiez la réception avant de relancer.");}
    finally {setPending(false);}
  }
  return <article className="stack report">
    <Card className="padded no-print"><div className="panel-heading"><div><h3>Exporter le dossier</h3><p>{publicForm?"Les fichiers sont générés sur cet appareil.":"Les téléchargements sont générés à la demande dans votre session privée."}</p></div>
      <div className="actions"><Button onClick={()=>exportReport("json")}><Download size={16}/>JSON</Button>
      <Button onClick={()=>exportReport("csv")}><Download size={16}/>CSV</Button>
      <Button variant="primary" onClick={()=>exportReport("pdf")}><Printer size={16}/>Imprimer / PDF</Button></div></div>
      {exportError&&<p role="alert" className="notice">{exportError}</p>}
    </Card>
    {!publicForm&&<Card className="padded no-print">
      <div className="panel-heading"><div><h3>Envoyer les réponses et le résumé</h3><p>Consultez le texte transmis au destinataire configuré dans Web3Forms.</p></div>
        <Button onClick={()=>{setPreview(!preview);setConsent(false)}}>{preview?"Masquer le résumé":"Afficher le résumé"}</Button></div>
      {preview&&<><pre className="mail-preview">{submissionSummary(audit,initial,date)}</pre>
        <label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Je consens à transmettre ce résumé par Web3Forms.</label>
        <input hidden aria-hidden="true" tabIndex={-1} value={honeypot} onChange={e=>setHoneypot(e.target.value)} autoComplete="off"/>
        <Button variant="primary" disabled={!consent||pending} onClick={submit}><Send size={16}/>{pending?"Transmission…":"Transmettre le résumé"}</Button>
      </>}{message&&<p role="status" className="notice">{message}</p>}
    </Card>}
    <Card className="padded"><h3>Dossier patrimonial Honfleur · {date}</h3>
      <p>{str(audit.data,"address")} · Surface {num(audit.data,"area")??dash} m² · Acquisition {fmtDate(str(audit.data,"acquired"))} · Crédit constaté {amount(num(audit.data,"debt"),2)}</p>
      <p>Capital avant autres sorties {amount(result?.indicative)}. Recommandation {outcome.recommended===null?"reporter la décision jusqu’à réception des pièces déterminantes":strategicNames[outcome.recommended]}.</p>
    </Card>
    <SaleResults audit={audit} compact/><RentalResults audit={audit}/><HistoryResults audit={audit}/>
    <Strategy audit={audit} scenario={scenario} onScenario={onScenario} compact/>
    <Card className="padded"><h3>Risques, optimisations et plan d’action</h3>
      <p>{str(audit.data,"fungus")||"Vérifier l’historique du bâtiment."} Vérifier les notifications de copropriété, le DPE et les autorisations de location.</p>
      {audit.tables.risks.some(({cells})=>Object.keys(cells).length>0)&&
        <DataTable headers={["Risque","Probabilité","Gravité","Coût potentiel","Pièce ou action"]} rows={audit.tables.risks
          .filter(({cells})=>Object.keys(cells).length>0).map(({id,cells})=>[id,str(cells,"chance")||dash,str(cells,"severity")||dash,
            amount(num(cells,"cost")),str(cells,"evidence")||dash])}/>}
      <DataTable headers={["Échéance","Action"]} rows={[
        ["30 jours","Rassembler acte, échéancier, résidence fiscale et état des amortissements. Faire confirmer les règles d’exonération."],
        ["60 jours","Documenter les prix DVF, recevoir les mandats et chiffrer les travaux et la liquidité nette."],
        ["90 jours","Arbitrer entre vente, détention et réinvestissement sur la base des flux après impôt et des contraintes de bail."],
      ]}/><Sources/>
    </Card>
    <Documents audit={audit}/>
  </article>;
}
