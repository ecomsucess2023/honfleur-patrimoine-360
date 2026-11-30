import { isDate, type Audit, type Data, type Row, type Table, strategicNames } from "./fields";
import { fullYears, iraCap, loan, preliminaryProfessional, privateTax, rent, salePrices, sumKnown, xirr, type Amount } from "./finance";
import { rules } from "./rules";

export const num = (data: Data, key: string): Amount => {
  const field = data[key];
  if (field?.status === "sans objet") return 0;
  return typeof field?.value === "number" && field.status !== "inconnue" ? field.value : null;
};
export const str = (data: Data,key: string) => {
  const field=data[key];
  return typeof field?.value==="string" && field.status!=="inconnue" && field.status!=="sans objet" ? field.value : "";
};
const hasYes=(data:Data,key:string)=>str(data,key)==="Oui";
const total=(data:Data, keys:string[])=>sumKnown(keys.map(key=>num(data,key)));
const ratio=(data:Data,key:string) => { const v=num(data,key); return v===null ? null : v/100; };
const yearFraction=(a:string,b:string)=>(Date.parse(b)-Date.parse(a))/31557600000;
const atYear=(date:string,n:number)=>{
  const value=new Date(date+"T00:00:00Z");
  const month=value.getUTCMonth();
  value.setUTCFullYear(value.getUTCFullYear()+n);
  if(value.getUTCMonth()!==month) value.setUTCDate(0);
  return value.toISOString().slice(0,10);
};
const afterDays=(date:string,n:number)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
const addMonths=(date:string,n:number)=>{
  const value=new Date(date+"T00:00:00Z");
  const day=value.getUTCDate();
  value.setUTCDate(1);
  value.setUTCMonth(value.getUTCMonth()+n+1,0);
  value.setUTCDate(Math.min(day,value.getUTCDate()));
  return value.toISOString().slice(0,10);
};
export const eur=(n:Amount,digits=0)=>n===null||!Number.isFinite(n)?"À compléter":new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:digits,minimumFractionDigits:digits}).format(n);
export const pct=(n:Amount)=>n===null||!Number.isFinite(n)?"À compléter":new Intl.NumberFormat("fr-FR",{style:"percent",maximumFractionDigits:2}).format(n);
export const fmtDate=(date:string)=>date?new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(date)):"À compléter";

export function credit(audit: Audit, to:string) {
  const d=audit.data, from=str(d,"loanAsOf"), candidate=str(d,"nextPayment");
  const next=isDate(candidate)?candidate:"";
  const debt=num(d,"debt"), rate=ratio(d,"interest"), amount=num(d,"payment"), premium=num(d,"insurance");
  if(debt===null||!isDate(from)||!isDate(to)||to<from) return null;
  const rows = audit.tables.loan.filter(row=>str(row.cells,"date")>from).sort((a,b)=>str(a.cells,"date").localeCompare(str(b.cells,"date")));
  const schedule=rows.filter(row=>str(row.cells,"date")<=to);
  const monthCount=!next||next>to?0:Math.min(720,
    (Number(to.slice(0,4))-Number(next.slice(0,4)))*12+Number(to.slice(5,7))-Number(next.slice(5,7))+1-
      Number(to<addMonths(next,(Number(to.slice(0,4))-Number(next.slice(0,4)))*12+Number(to.slice(5,7))-Number(next.slice(5,7)))));
  let prior=debt;
  const sourceComplete = schedule.every(({cells},i)=>{
    const balance=num(cells,"balance"), principal=num(cells,"principal");
    const date=str(cells,"date");
    const expected=next ? addMonths(next,i) : "";
    const valid=balance!==null&&principal!==null&&Math.abs(prior-balance-principal)<.05&&
      (!expected||date.slice(0,7)===expected.slice(0,7))&&
      (i===0||str(schedule[i-1].cells,"date").slice(0,7)!==date.slice(0,7));
    prior=balance??prior;
    return valid;
  });
  if(schedule.length && sourceComplete && (prior===0 || (next&&schedule.length===monthCount))) {
    const totals=(field:string)=>sumKnown(schedule.map(row=>num(row.cells,field)));
    const principal=debt-prior, interest=totals("interest"), insurance=totals("insurance");
    return {balance:prior,principal,interest,paid:sumKnown([principal,interest,insurance]),insurance,exact:true};
  }
  if(!monthCount) return {balance:debt,principal:0,interest:0,paid:0,insurance:0,exact:Boolean(next)||to===from};
  if(rate===null||amount===null) return null;
  const included=str(d,"insuranceIncluded");
  const netPayment=amount-(included==="Oui"?(premium??0):0);
  if(netPayment<=debt*rate/12) return null;
  const calculated=loan(debt,rate,netPayment,monthCount);
  const paidMonths=calculated.balance>0?monthCount:Math.min(monthCount,Math.ceil(rate===0?debt/netPayment:-Math.log1p(-debt*rate/12/netPayment)/Math.log1p(rate/12)));
  const insurance=premium===null?null:premium*paidMonths;
  return {...calculated,insurance,paid:calculated.paid+(included==="Oui"||included==="Non"?(insurance??0):0),exact:false};
}

export function nonResident(data:Data,date:string) {
  const mustYes=["nonresident","nationalEligible","twoYears","direct"];
  if(mustYes.some(key=>str(data,key)==="Non")||hasYes(data,"prior")) return "Non éligible selon les réponses";
  const departure=str(data,"departure"), free=str(data,"freeSince");
  const end=departure?`${Number(departure.slice(0,4))+10}-12-31`:"";
  const deadline=`${Number(date.slice(0,4))-1}-01-01`;
  if(departure>date) return "Transfert postérieur à la vente";
  if(end&&date>end&&free&&free>deadline) return "Délai et libre disposition non satisfaits";
  if(mustYes.every(key=>hasYes(data,key))&&str(data,"prior")==="Non"&&hasYes(data,"proofTax")&&departure&&
    (date<=end||(free&&free<=deadline))) return "Conditions renseignées · validation notariale requise";
  return "Éligibilité à documenter";
}
export const saleCostKeys=["diagnostics","meruleDiag","syndic","release","ira","accrued","representative","arrears","foreignTax","otherSale","propertyProrata"];

export function saleModel(audit:Audit, options:{price?:number; date?:string; extraAmort?:number; amortOverride?:number; illustrative?:boolean}={}) {
  const d=audit.data, date=options.date??str(d,"saleDate"), acquired=str(d,"acquired");
  const purchase=num(d,"purchase"), price=options.price??num(d,"price"), ownership=ratio(d,"ownership");
  const commission=str(d,"channel")==="Particulier"?0:ratio(d,"commission");
  const fixed=str(d,"channel")==="Commission fixe"?num(d,"fixedFee"):null;
  if(!isDate(date)||!isDate(acquired)||date<acquired||purchase===null||purchase<=0||price===null||price<=0||ownership===null||ownership<=0||
    (str(d,"channel")==="Commission fixe"?fixed===null:commission===null)||!str(d,"priceFormat")||
    (str(d,"channel")!=="Particulier"&&!str(d,"payer"))) return null;
  const prices=salePrices(price,str(d,"priceFormat")==="FAI"?"fai":"net",commission??0,fixed,str(d,"payer")==="Vendeur"?"seller":"buyer");
  if(prices.net<=0) return null;
  const currentDebt=num(d,"debt");
  const financing=credit(audit,date);
  const debt=financing?.balance??null;
  const saleDeduct=num(d,"saleDeduct");
  const amortEntered=num(d,"amort");
  const regime=str(d,"regime");
  const amort=options.amortOverride??amortEntered??num(d,"amortAssumption");
  const social=hasYes(d,"socialEligible")?rules.solidarity:rules.social;
  const ownNet=prices.net*ownership;
  const cost=total(d,saleCostKeys), family=total(d,["familyDue","familyGiftBack"]), additionalTax=num(d,"extraTax");
  const acquisition=num(d,"actualAcq");
  const worksApproved=audit.tables.works.filter(row=>hasYes(row.cells,"validated"));
  const worksReviewed=audit.tables.works.length>0 && audit.tables.works.every(row=>["Oui","Non"].includes(str(row.cells,"validated")));
  const worksReal=worksReviewed?sumKnown(worksApproved.map(row=>{
    const approved=num(row.cells,"allowed"), ttc=num(row.cells,"ttc");
    return approved!==null&&(ttc===null||approved>ttc)?null:approved;
  })):null;
  const elapsed=fullYears(acquired,date);
  const worksForfait=date>atYear(acquired,5)?purchase*rules.works:null;
  const exempt=str(d,"exemption");
  const nrStatus=nonResident(d,date);
  const confirmed=hasYes(d,"exemptionConfirmed");
  const departure=str(d,"departure");
  const formerEligible=hasYes(d,"nonresident")&&hasYes(d,"formerMain")&&hasYes(d,"departureTreaty")&&
    hasYes(d,"noThirdParty")&&str(d,"prior")==="Non"&&departure&&date>=departure&&date<=`${Number(departure.slice(0,4))+1}-12-31`;
  const requested=confirmed && exempt==="Non-résident"&&nrStatus.startsWith("Conditions")?"nonResident":
    confirmed&&((exempt==="Résidence principale"&&str(d,"nonresident")==="Non"&&date===str(d,"saleDate"))||
      (exempt==="Ancienne résidence principale"&&formerEligible))?"full":
    confirmed&&exempt==="Premier remploi"&&str(d,"nonresident")==="Non"&&date===str(d,"saleDate")&&ratio(d,"reinvestFraction")!==null?"reinvest":"none";
  const worksException=num(d,"amortActualWorksException");
  const forMethod=(name:string)=>name==="A"||name==="C"?Math.max(0,(amort??0)-(worksException??0)):(amort??0);
  const base={netPrice:prices.net,deductible:saleDeduct??0,purchase,amortisation:(amort??0)+(options.extraAmort??0),ownership,from:acquired,to:date,socialRate:social,reinvest:ratio(d,"reinvestFraction")??0};
  const modes=[["A",acquisition,worksReal],["B",acquisition,worksForfait],["C",purchase*rules.acquisition,worksReal],["D",purchase*rules.acquisition,worksForfait]] as const;
  const methods=modes.map(([name,fees,works])=>({
    name,fees,works,tax:fees===null||works===null||amort===null||saleDeduct===null||regime==="LMP"?null:
      privateTax({...base,acquisition:fees,works,amortisation:forMethod(name)+(options.extraAmort??0),exemption:requested}),
  }));
  const plain=amort===null||saleDeduct===null||regime==="LMP"?null:privateTax({...base,acquisition:0,works:0,exemption:requested});
  const ordered=methods.filter(method=>method.tax!==null).sort((a,b)=>a.tax!.total-b.tax!.total||b.tax!.basis-a.tax!.basis);
  const method=ordered[0];
  const best=method?.tax??null;
  const fallbackWorks=worksForfait??0;
  const classic=privateTax({...base,deductible:0,amortisation:0,acquisition:purchase*rules.acquisition,works:fallbackWorks,exemption:"none",socialRate:rules.social});
  const capped=method&&amort!==null?privateTax({...base,acquisition:method.fees!,works:method.works!,amortisation:forMethod(method.name)+(options.extraAmort??0),exemption:"nonResident"}):null;
  const professionalInputs=["bookValue","proCost","proYears","shortRate","longRate","shortSocial","activityYears"].map(key=>num(d,key));
  const [bookValue,proCost,proYears,shortRate,longRate,shortSocial,activityYears]=professionalInputs;
  const average=num(d,"averageLmp");
  const relief=hasYes(d,"art151")&&average!==null&&activityYears!==null&&activityYears>=5?Math.max(0,Math.min(1,(126000-average)/36000)):0;
  const projectedYears=fullYears(str(d,"saleDate")||date,date);
  const professional=regime==="LMP" && bookValue!==null&&proCost!==null&&bookValue<=proCost&&proYears!==null&&shortRate!==null&&longRate!==null&&shortSocial!==null&&saleDeduct!==null?
    preliminaryProfessional({price:ownNet-saleDeduct*ownership,professionalBasis:proCost,bookValue:Math.max(0,bookValue-(options.extraAmort??0)),completeYears:proYears+projectedYears,
      relief151:relief,shortRate:shortRate/100,longRate:longRate/100,shortSocial:shortSocial/100}):null;
  const calculatedTax=regime==="LMP"?professional?.tax??null:best?.total??null;
  const indicative=calculatedTax===null||debt===null?null:ownNet-debt-calculatedTax;
  const complete=calculatedTax===null||debt===null||cost===null||family===null||additionalTax===null?null:ownNet-debt-calculatedTax-cost-family-additionalTax;
  const beforeOtherReference=currentDebt===null?null:ownNet-currentDebt-classic.total;
  const referenceFull=currentDebt===null?null:ownNet-currentDebt;
  const interest=ratio(d,"interest");
  const maxIra=debt===null||interest===null?null:iraCap(debt,interest);
  const missingCosts=[...saleCostKeys,"familyDue","familyGiftBack","extraTax"].filter(key=>num(d,key)===null);
  const illustrativeCost=options.illustrative?([...saleCostKeys,"familyDue","familyGiftBack","extraTax"].reduce((sum,key)=>sum+(num(d,key)??0),0)):null;
  const modelled=indicative===null||illustrativeCost===null?null:indicative-illustrativeCost;
  const sensitivity=regime==="LMP"?[]:[0,10000,20000,30000,40000,50000].map(value=>{
    const estimate=privateTax({...base,acquisition:method?.fees??purchase*rules.acquisition,works:method?.works??fallbackWorks,amortisation:value,exemption:requested});
    return {amort:value,tax:estimate.total,beforeFees:debt===null?null:ownNet-debt-estimate.total};
  });
  return {date,prices,ownNet,debt,financing,elapsed, methods,method,best,plain,classic,capped,professional,calculatedTax,
    indicative,complete,modelled,beforeOtherReference,referenceFull, maxIra,nrStatus,amort,amortEntered,missingCosts,
    warnings:[
      ...(options.illustrative&&missingCosts.length?["Projection illustrative : frais inconnus exclus de la projection uniquement."]:[]),
      ...(regime==="LMP"&&projectedYears>0?["LMP projeté : valorisation comptable et recettes moyennes à confirmer à la cession."]:[]),
      ...(worksApproved.length>0&&amort!==null&&amort>0&&worksException===null?["Valider la ventilation des amortissements si les travaux réels sont retenus."]:[]),
      ...(!regime?["Statut de cession à confirmer. Calcul provisoire selon le régime des particuliers."]:[]),
      ...(amortEntered===null&&regime!=="LMP"?["Amortissements validés manquants. Hypothèse de simulation utilisée."]:[]),
      ...(!financing?.exact?["Capital projeté selon un échéancier estimatif ou indisponible."]:[]),
      ...(str(d,"insuranceIncluded")===""?["Inclusion de l’assurance dans la mensualité à vérifier."]:[]),
      ...(exempt&&exempt!=="Aucune"&&requested==="none"?["Exonération sélectionnée en attente de validation."]:[]),
      ...(d.acquired?.status!=="confirmée"?["Jour d’acquisition estimé. Les anniversaires doivent être vérifiés sur l’acte."]:[]),
    ], sensitivity};
}

const rentalTypes=["bare","furnished","air"] as const;
export type RentalType=typeof rentalTypes[number];
export function rentalModel(audit:Audit,type:RentalType,options:{year?:number;price?:number;rentFactor?:number;expenseFactor?:number;management?:number;equity?:Amount;debtPeriod?:{paid:number;principal:number;interest:Amount};illustrative?:boolean;scale?:number}={}) {
  const d=audit.data, air=type==="air", year=options.year??2027, scale=options.scale??1;
  const n=(field:string)=>num(d,type+field);
  const r=(field:string)=>ratio(d,type+field);
  const nights=sumKnown(Array.from({length:12},(_,m)=>{
    const occupation=ratio(d,"airMonth"+m);
    return occupation===null?null:occupation*new Date(Date.UTC(year,m+1,0)).getUTCDate();
  }));
  const nightly=num(d,"airNight"), stayLength=num(d,"airStay");
  const turnover=air ? (nights===null||nightly===null?n("Turnover"):nights*nightly) : n("Monthly")===null?null:n("Monthly")!*12;
  if(turnover===null) return null;
  const vacancy=air?0:r("Vac"), unpaid=r("Unpaid"), management=options.management??r("Manage"), platform=air?r("Platform"):0;
  if(vacancy===null||unpaid===null||management===null||platform===null) return null;
  const effectiveFees=platform+(1-platform)*management;
  const stays=nights===null||stayLength===null||stayLength<=0?null:nights/stayLength;
  const cleaning=n("Cleaning");
  const cleaningTotal=air?(cleaning===0?0:stays!==null&&cleaning!==null?stays*cleaning:null):0;
  const expenseKeys=["GLI","Entry","PNO","Copro","Taxe","Other","Capex","Fixed",...(type!=="bare"?["CFE","Accounting","Furniture"]:[])];
  const extras=air?[n("Costs"),n("StayTax"),cleaningTotal]:[];
  const expenseParts=[...expenseKeys.map(n),...extras,n("Teom")===null?null:-n("Teom")!];
  const knownFees=sumKnown(expenseParts);
  const fixed=knownFees??(options.illustrative?expenseParts.reduce<number>((sum,value)=>sum+(value??0),0):null);
  const debt=options.debtPeriod?.paid??num(d,"annuity"), value=options.price??num(d,"price");
  if(fixed===null||debt===null||value===null||value<=0) return null;
  const receipts=turnover*(options.rentFactor??1)*(1-vacancy)*(1-unpaid)*scale;
  const expenseFactor=options.expenseFactor??1;
  const fixedEnd=fixed*expenseFactor*scale;
  const mo= isDate(str(d,"nextPayment"))&&isDate(str(d,"loanAsOf"))?credit(audit,atYear(str(d,"loanAsOf"),1)):null;
  const interest=options.debtPeriod?options.debtPeriod.interest:mo?.interest??null;
  const tax=n("Tax"); const fiscal=str(d,type+"Fiscal");
  const ir=r("IR"), social=r("Social"), eligible=hasYes(d,type+"Eligible");
  let taxable:Amount=null, rate:Amount=null;
  let deficitBenefit=0;
  if(eligible&&ir!==null&&social!==null) {
    rate=ir+social;
    if(type==="bare"&&fiscal==="Micro-foncier"&&turnover<=15000) taxable=receipts*.7;
    if(fiscal==="Micro-BIC meublé"&&type==="furnished"&&turnover<=83600) taxable=Math.max(0,receipts-Math.max(305*scale,receipts*.5));
    if(fiscal==="Micro-BIC tourisme classé"&&air&&turnover<=83600) taxable=Math.max(0,receipts-Math.max(305*scale,receipts*.5));
    if(fiscal==="Micro-BIC tourisme non classé"&&air&&turnover<=15000) taxable=Math.max(0,receipts-Math.max(305*scale,receipts*.3));
    const deductions=n("Deductions"), loss=n("Loss"), amort=n("DedAmort");
    if(interest!==null&&deductions!==null&&loss!==null) {
      const benefit=receipts-deductions*scale-interest;
      if(type==="bare"&&fiscal==="Réel foncier"){
        taxable=Math.max(0,benefit-loss*scale);
        deficitBenefit=(n("FoncierBenefit")??0)*scale;
      }
      if(type!=="bare"&&fiscal==="Réel BIC"&&amort!==null) taxable=Math.max(0,benefit-loss*scale-amort*scale);
    }
  }
  const taxEstimate=tax!==null?tax*scale:taxable===null||rate===null?null:taxable*rate-deficitBenefit;
  const hours=n("Hours"), hourly=n("HourValue");
  const timeCost=air&&hours!==null&&hourly!==null?hours*hourly*12*scale:null;
  const principal=options.debtPeriod?.principal??mo?.principal??null;
  const result=rent({gross:turnover*(options.rentFactor??1)*scale,vacancy,defaultRate:unpaid,management:effectiveFees,fixed:fixedEnd,
    debt,principal:principal??0,tax:taxEstimate,value,equity:options.equity??null});
  return {...result,wealth:principal===null?null:result.wealth,equityReturn:principal===null?null:result.equityReturn,
    principal,debt,tax:taxEstimate,fixed:fixedEnd,gross:turnover*(options.rentFactor??1)*scale,fees:receipts*effectiveFees,
    netFactor:(1-vacancy)*(1-unpaid)*(1-effectiveFees),nights,stays,timeCost,knownFees:knownFees!==null};
}

export function historyModel(audit:Audit) {
  const cashCosts=["platform","conciergerie","clean","staytax","utilities","internet","pno","insurance","taxe","housing","cfe","accountant","fees","condo","work","furn","incomeTax","social"];
  const rows=audit.tables.history.map(({id,cells})=>{
    const income=total(cells,["airbnb","others","directIncome","refund"]);
    const expenses=total(cells,cashCosts), payment=num(cells,"payments"), interest=num(cells,"interest"), principal=num(cells,"principal");
    const split= payment!==null&&interest!==null&&principal!==null ? Math.abs(payment-interest-principal)<.05 : null;
    const cash=income===null||expenses===null||payment===null?null:income-expenses-payment;
    const economic=income===null||expenses===null||interest===null||split===false?null:income-expenses-interest;
    const price=num(audit.data,"purchase");
    return {year:id,income,expenses,payment,interest,principal,split,cash,economic,yield:economic===null||!price?null:economic/price,
      own:num(cells,"personalFunds"),family:num(cells,"familyFunds")};
  });
  const capital=saleModel(audit)?.complete??null;
  const due=total(audit.data,["familyDue","familyGiftBack"]);
  const exitDate=str(audit.data,"saleDate"), acquired=str(audit.data,"acquired");
  const configured=audit.tables.flows.map(({cells})=>({date:str(cells,"date"),person:num(cells,"personal"),family:num(cells,"family")}));
  function historic(type:"person"|"family") {
    if(!acquired||!exitDate||capital===null||!configured.length||configured.some(flow=>!flow.date||flow.date<acquired||flow.date>exitDate||flow[type]===null)) return null;
    const proceeds=capital+(type==="family"?(due??0):0);
    const flows=[...configured.map(flow=>({date:flow.date,amount:flow[type]!})),{date:exitDate,amount:proceeds}];
    return {result:flows.reduce((sum,flow)=>sum+flow.amount,0),irr:xirr(flows)};
  }
  const net=num(audit.data,"airSepNet"), paid=num(audit.data,"airSepFinal"), rate=ratio(audit.data,"airOldManage");
  const contributions=Object.fromEntries(["Don","Prêt","Avance","Remboursement","Restitution volontaire"].map(type=>[
    type,sumKnown(audit.tables.family.filter(({cells})=>str(cells,"type")===type).map(({cells})=>num(cells,"amount"))),
  ]));
  const familyRegisterDue=audit.tables.family.length?sumKnown(audit.tables.family.map(({cells})=>num(cells,"due"))):null;
  return {rows, own:sumKnown(rows.map(r=>r.own)),family:sumKnown(rows.map(r=>r.family)),personal:historic("person"),global:historic("family"),
    capital, discrepancy:net===null||paid===null||rate===null?null:net*(1-rate)-paid,contributions,familyRegisterDue};
}

export function weightedMarket(audit:Audit) {
  const area=num(audit.data,"area");
  return ["Vente signée","Annonce de vente","Loyer signé","Annonce locative","Estimation d’agence"].map(type=>{
    const rows=audit.tables.market.filter(({cells})=>str(cells,"type")===type&&hasYes(cells,"include")&&str(cells,"source")&&str(cells,"date"));
    const basis=rows.flatMap(({cells})=>{
      const value=num(cells,"amount"), surface=num(cells,"area");
      return value!==null&&value>0&&surface!==null&&surface>0?[value/surface]:[];
    }).sort((a,b)=>a-b);
    const at=(quantile:number)=>{
      if(!basis.length||area===null) return null;
      const index=(basis.length-1)*quantile, fraction=index%1;
      return (basis[Math.floor(index)]*(1-fraction)+basis[Math.ceil(index)]*fraction)*area;
    };
    return {type,count:basis.length,low:at(.25),median:at(.5),high:at(.75)};
  });
}
export type Case = "Pessimiste" | "Central" | "Optimiste";
export const cases: Case[]=["Pessimiste","Central","Optimiste"];
export function invest(audit:Audit,capital:Amount,years:number, rate:Amount) {
  const d=audit.data, reserve=num(d,"reserve"), share=ratio(d,"investShare"), cost=ratio(d,"entryCosts"), cashReturn=ratio(d,"reserveRate"), inflation=ratio(d,"inflation"), draw=ratio(d,"withdraw");
  if(capital===null||capital<0||reserve===null||share===null||cost===null||cashReturn===null||rate===null) return null;
  const put=Math.max(0,capital-reserve)*share, reserveAndCash=capital-put;
  const nominal=put*(1-cost)*(1+rate)**years+reserveAndCash*(1+cashReturn)**years;
  return {nominal,real:inflation===null?null:nominal/(1+inflation)**years, monthly:draw===null?null:nominal*draw/12,
    invested:put*(1-cost), cash:reserveAndCash};
}
export function datesFor(audit:Audit) {
  const d=audit.data, saleDate=str(d,"saleDate"), acquired=str(d,"acquired");
  if(!isDate(saleDate)||!isDate(acquired)||acquired>saleDate) return [];
  const upcoming=Array.from({length:31},(_,i)=>atYear(acquired,i)).find(date=>date>saleDate);
  const calendar=[saleDate,...(upcoming?[afterDays(upcoming,-1),upcoming]:[]),"2027-02-28","2027-03-15","2028-12-15","2029-12-15",
    "2030-12-15","2032-12-15","2035-12-15","2040-12-15",...([1,3,5,10].map(n=>atYear(saleDate,n))),atYear(acquired,22),atYear(acquired,30)];
  return [...new Set(calendar)].filter(date=>date>=saleDate).sort();
}
export function holdType(audit:Audit):RentalType {
  const mode=str(audit.data,"holdMode");
  return mode==="Meublée"?"furnished":mode==="Airbnb"?"air":"bare";
}
export function hold(audit:Audit,date:string,mode:RentalType,assumption:Case,shock?:number) {
  const d=audit.data, start=str(d,"saleDate"), basePrice=num(d,"price");
  if(!isDate(start)||!isDate(date)||date<start||basePrice===null) return null;
  const years=yearFraction(start,date);
  const sign=assumption==="Pessimiste"?-1:assumption==="Optimiste"?1:0;
  const growth=ratio(d,"growth"), growthRange=ratio(d,"rangeGrowth"), rentRange=ratio(d,"rangeRent"), expenseRange=ratio(d,"rangeExpense");
  const index=ratio(d,"index"), increase=ratio(d,"chargeGrowth"), discount=ratio(d,"discount"), extraAmort=num(d,mode+"NewAmort");
  const works=shock??num(d,"unexpected");
  if(growth===null||growthRange===null||rentRange===null||expenseRange===null||index===null||increase===null||discount===null||works===null||extraAmort===null) return null;
  const discountOccupied=mode==="air"?0:ratio(d,mode+"OccupiedDiscount");
  if(discountOccupied===null) return null;
  const futurePrice=basePrice*(1+Math.max(-.05,Math.min(.05,growth+sign*growthRange)))**years*(years>0?1-discountOccupied:1);
  const futureSale=saleModel(audit,{date,price:futurePrice,extraAmort:extraAmort*years,illustrative:true});
  if(!futureSale) return null;
  let income=0, costs=0, net=0, discounted=0, loanPaid=0, annualTax:Amount=0;
  const startBalance=credit(audit,start);
  for(let i=0;atYear(start,i)<date;i++){
    const from=atYear(start,i), complete=atYear(start,i+1), to=complete<date?complete:date;
    const duration=to===complete?1:yearFraction(from,to);
    const before=credit(audit,from), after=credit(audit,to);
    if(!before||!after||before.paid===null||after.paid===null) return null;
    const paid=after.paid-before.paid, principal=before.balance-after.balance;
    const interest=after.interest===null||before.interest===null?null:after.interest-before.interest;
    const r=rentalModel(audit,mode,{year:Number(to.slice(0,4)),price:futurePrice,rentFactor:(1+index)**i*(1+sign*rentRange),
      expenseFactor:(1+increase)**i*(1-sign*expenseRange),debtPeriod:{paid,principal,interest},scale:duration,illustrative:true});
    if(!r) return null;
    income+=r.receipts;
    costs+=r.fixed+r.fees;
    const projected=r.afterTax??r.beforeTax;
    net+=projected;
    loanPaid+=paid;
    annualTax=annualTax===null||r.tax===null?null:annualTax+r.tax;
    discounted+=projected/(1+discount)**yearFraction(start,to);
  }
  const shockCost=years>0?works:0;
  const exit=futureSale.modelled;
  const final=exit===null?null:exit+net-shockCost;
  const today=saleModel(audit,{illustrative:true})?.modelled??null;
  const npv=exit===null?null:exit/(1+discount)**years+discounted-shockCost;
  const annualized=today!==null&&today>0&&final!==null&&final>=0&&years>0?(final/today)**(1/years)-1:null;
  const principal=startBalance&&futureSale.debt!==null?startBalance.balance-futureSale.debt:null;
  const relative=accruedAnniversary(audit,date,futurePrice,extraAmort*years);
  return {date,years,futurePrice,futureSale,income,costs,annualTax,exit,net,final,npv,annualized,principal,loanPaid,shockCost,relative};
}
function accruedAnniversary(audit:Audit,date:string,price:number,extraAmort:number) {
  const acquired=str(audit.data,"acquired");
  if(!acquired||fullYears(acquired,date)===0) return null;
  const anniversary=atYear(acquired,fullYears(acquired,date));
  const before=saleModel(audit,{price,date:afterDays(anniversary,-1),extraAmort})?.calculatedTax;
  const after=saleModel(audit,{price,date:anniversary,extraAmort})?.calculatedTax;
  return before===null||before===undefined||after===null||after===undefined?null:before-after;
}

export function decision(audit:Audit,assumption:Case) {
  const d=audit.data, date=str(d,"saleDate"), current=saleModel(audit,{illustrative:true});
  const equity=current?.modelled??null;
  const rate=ratio(d,assumption==="Pessimiste"?"return1":assumption==="Optimiste"?"return4":"return2");
  const reserveRate=ratio(d,"reserveRate"), discount=ratio(d,"discount");
  const selected=holdType(audit);
  const rentResults=rentalTypes.map(type=>rentalModel(audit,type,{equity,illustrative:true}));
  const delayedHorizon=num(d,"delayYears");
  const delayed=delayedHorizon&&isDate(date)?hold(audit,atYear(date,delayedHorizon),selected,assumption):null;
  const choices=[null,null,selected,...rentalTypes].map((type,i)=>{
    const delayedOption=i===2;
    const five=type&&isDate(date)&&!delayedOption?hold(audit,atYear(date,5),type,assumption):null;
    const ten=type&&isDate(date)&&!delayedOption?hold(audit,atYear(date,10),type,assumption):null;
    const saleFive=type?null:invest(audit,equity,5,i===0?reserveRate:rate);
    const saleTen=type?null:invest(audit,equity,10,i===0?reserveRate:rate);
    const projectDelay=(years:number)=>delayed&&delayedHorizon?
      invest(audit,delayed.final,Math.max(0,years-delayedHorizon),rate)?.nominal??null:null;
    const rent=type?rentResults[rentalTypes.indexOf(type)]:null;
    const immediate=type?0:equity;
    const wealth5=delayedOption?projectDelay(5):type?five?.final??null:saleFive?.nominal??null;
    const wealth10=delayedOption?projectDelay(10):type?ten?.final??null:saleTen?.nominal??null;
    const npv=type&&!delayedOption?ten?.npv??null:discount===null||wealth10===null?null:wealth10/(1+discount)**10;
    return {immediate,wealth5,wealth10,npv,monthly:type?(rent?.afterTax===null||!rent?null:rent.afterTax/12):null,
      tax:delayedOption?delayed?.futureSale.calculatedTax??null:type?ten?.futureSale.calculatedTax??null:current?.calculatedTax??null,
      returnOnEquity:type?rent?.equityReturn??null:(i===0?reserveRate:rate),score:null as Amount};
  });
  const max=Math.max(...choices.flatMap(c=>c.npv===null?[]:[c.npv]));
  const min=Math.min(...choices.flatMap(c=>c.npv===null?[]:[c.npv]));
  const weights=Array.from({length:6},(_,i)=>ratio(d,"weight"+i));
  const weightsSum=sumKnown(weights);
  const scored=choices.map((choice,i)=>{
    const scoreCells=audit.tables.scores.find(row=>row.id===strategicNames[i])?.cells??{};
    const finance=choice.npv===null?null:max===min?5:10*(choice.npv-min)/(max-min);
    const points=[finance,...Array.from({length:5},(_,j)=>num(scoreCells,"score"+j))];
    const numerator=sumKnown(points.map((p,j)=>weights[j]===0?0:p===null||weights[j]===null?null:p*weights[j]!));
    const score=numerator===null||!weightsSum?null:10*numerator/weightsSum;
    return {...choice,score,points};
  });
  const critical=[
    ["Acte et prix exact",d.acquired?.status!=="confirmée"||d.purchase?.status!=="confirmée"],
    ["Statut fiscal à la cession",d.regime?.status!=="confirmée"],
    ["Amortissements nets validés",str(d,"regime")!=="LMP"&&!["confirmée","sans objet"].includes(d.amort?.status??"")],
    ["Résidence et exonération",!str(d,"nonresident")||(str(d,"nonresident")==="Oui"&&!hasYes(d,"exemptionConfirmed")&&!str(d,"treaty"))],
    ["Soldes et frais de sortie",current?.complete===null||current===null||!current.financing?.exact],
    ["Fiscalité locative et charges",rentResults.some(r=>!r||!r.knownFees||r.tax===null)],
    ["Notes et pondérations",scored.some(c=>c.score===null)],
  ] as const;
  const missing:string[]=critical.filter(row=>row[1]).map(row=>row[0]);
  const minCapital=num(d,"minCapital"), cashNeed=num(d,"cashNeed"), tolerated=num(d,"maxNegative");
  const workable=scored.map((choice,index)=>{
    if(cashNeed!==null&&choice.immediate!==null&&choice.immediate<cashNeed) return "Besoin de liquidités immédiates";
    if(index<2&&minCapital!==null&&choice.immediate!==null&&choice.immediate<minCapital) return "Capital minimal après vente";
    if(index>=2&&tolerated!==null&&choice.monthly!==null&&choice.monthly < -tolerated) return "Tolérance de cash-flow négatif";
    if((index===5||(index===2&&selected==="air"))&&num(d,"maxHours")!==null&&num(d,"airHours")!==null&&num(d,"airHours")!>num(d,"maxHours")!) return "Temps maximal de gestion";
    return "";
  });
  const best=[...scored.entries()].filter(([i,c])=>c.score!==null&&!workable[i]).sort(([,a],[,b])=>b.score!-a.score!)[0];
  if(!best&&workable.every(Boolean)) missing.push("Contraintes incompatibles avec les stratégies calculées");
  const capitalAt=(price:number)=>saleModel(audit,{price})?.complete??null;
  let minPrice:Amount=null;
  const highCapital=capitalAt(350000);
  if(minCapital!==null&&highCapital!==null&&highCapital>=minCapital){
    let low=200000, high=350000;
    for(let i=0;i<35;i++){
      const midpoint=(low+high)/2;
      if((capitalAt(midpoint)??-Infinity)>=minCapital) high=midpoint;
      else low=midpoint;
    }
    minPrice=Math.ceil(high);
  }
  const bare=rentResults[0], furnish=rentResults[1], air=rentResults[2];
  const alternative=Math.max(...scored.slice(2).flatMap(c=>c.wealth10===null?[]:[c.wealth10]));
  const minAlternative=equity!==null&&equity>0&&alternative>0?(alternative/equity)**.1-1:null;
  const maxAcceptTax=current?.complete!==null&&current?.complete!==undefined&&current.calculatedTax!==null&&minCapital!==null?
    current.complete+current.calculatedTax-minCapital:null;
  return {choices:scored.map((item,index)=>({...item,restriction:workable[index]})),missing,reliability:(critical.length-critical.filter(row=>row[1]).length)/critical.length,
    recommended:missing.length?null:best?.[0]??null,
    thresholds:{minPrice,bareBreak:bare?.breakEven?bare.breakEven/12:null,
      furnishedPremium:bare&&furnish&&furnish.netFactor>0?(bare.beforeTax+furnish.fixed+furnish.debt)/furnish.netFactor/12-bare.gross/12:null,
      airBreak:bare&&air&&air.netFactor>0?(bare.beforeTax+air.fixed+air.debt)/air.netFactor:null,
      maxWork:equity!==null&&Number.isFinite(alternative)?alternative-equity*(1+(rate??0))**10+(num(d,"unexpected")??0):null,
      minAlternative,maxAcceptTax}};
}

export function loanCsv(text:string):Row[] {
  const lines=text.replace(/^\uFEFF/,"").trim().split(/\r?\n/);
  const header="date;balance;principal;interest;insurance";
  if(lines.shift()?.trim().toLowerCase()!==header||!lines.length) throw Error("Colonnes requises : "+header);
  const seen=new Set<string>();
  return lines.filter(line=>line.trim()).map(line=>{
    const [date,...values]=line.split(";").map(value=>value.trim());
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||seen.has(date)||values.length!==4) throw Error("Date, colonne ou doublon invalide.");
    seen.add(date);
    const cells:Data={date:{value:date,status:"confirmée"}};
    ["balance","principal","interest","insurance"].forEach((key,i)=>{
      const value=Number(values[i].replace(",","."));
      if(!values[i]||!Number.isFinite(value)||value<0||value>1e8) throw Error("Montant invalide pour le "+date+".");
      cells[key]={value,status:"confirmée"};
    });
    return {id:date,cells};
  }).sort((a,b)=>a.id.localeCompare(b.id));
}

export function csvAudit(audit:Audit) {
  const quote=(cell:unknown)=>'"'+String(cell??"").replace(/^[\t\r\n=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
  const rows=[["Section","Ligne","Champ","Valeur","Statut"]];
  const append=(table:string,id:string,data:Data)=>Object.entries(data).forEach(([key,entry])=>rows.push([table,id,key,String(entry.value??""),entry.status]));
  append("audit","",audit.data);
  for(const [table,items] of Object.entries(audit.tables) as [Table,Row[]][]) for(const row of items) append(table,row.id,row.cells);
  const result=saleModel(audit);
  append("résultats","vente",{
    liquidites:{value:result?.complete??null,status:"estimée"}, fiscalite:{value:result?.calculatedTax??null,status:"estimée"},
    net_vendeur:{value:result?.prices.net??null,status:"estimée"},
  });
  for(const type of rentalTypes){
    const rental=rentalModel(audit,type,{illustrative:true});
    append("résultats",type,{
      cashflow_avant_impot:{value:rental?.beforeTax??null,status:"estimée"}, cashflow_apres_impot:{value:rental?.afterTax??null,status:"estimée"},
    });
  }
  return "\uFEFF"+rows.map(row=>row.map(quote).join(";")).join("\r\n");
}
