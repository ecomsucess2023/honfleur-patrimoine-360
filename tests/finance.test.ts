import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { abatements, fullYears, iraCap, loan, privateTax, rent, salePrices, surcharge, sumKnown, xirr, xnpv } from "../src/lib/finance";
import { blankAudit, type Audit, type Data, validAudit } from "../src/lib/fields";
import { credit, csvAudit, decision, historyModel, loanCsv, nonResident, rentalModel, saleModel, weightedMarket } from "../src/lib/model";

const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<.005,`${actual} ≠ ${expected}`);
const fill=(values:Record<string,string|number|null>):Data=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value,status:"confirmée"}]));
const subject={netPrice:300000,deductible:0,purchase:160000,acquisition:12000,works:24000,amortisation:0,
  ownership:1,from:"2020-02-03",to:"2026-12-10",socialRate:.172,exemption:"none" as const};

test("Calcul de plus-value, durée et exonérations",()=>{
  const result=privateTax(subject);
  close(result.gross,104000);
  close(result.ir,18574.4);
  close(result.social,17592.848);
  close(result.extra,1955.2);
  close(result.total,38122.448);
  close(privateTax({...subject,exemption:"full"}).total,0);
  close(privateTax({...subject,exemption:"nonResident"}).total,0);
  assert.equal(privateTax({...subject,exemption:"reinvest",reinvest:.5}).irBase,result.irBase*.5);
  assert.equal(privateTax({...subject,netPrice:130000}).total,0);
  assert.equal(privateTax({...subject,ownership:.5}).gross,52000);
  close(abatements(21).ir,.96);
  close(abatements(22).ir,1);
  close(abatements(22).social,.28);
  close(abatements(30).social,1);
  assert.equal(fullYears("2020-02-03","2027-02-02"),6);
  assert.equal(fullYears("2020-02-03","2027-02-03"),7);
});

test("Surtaxe des particuliers et tranches lissées",()=>{
  for(const [base,total] of [[50000,0],[50001,500.07],[60000,1200],[100000,2000],[105000,2650],
    [155000,5450],[205000,9250],[255000,14050],[260000,15600],[300000,18000]]) close(surcharge(base),total);
});

test("Seuls les amortissements à la date légale modifient la base",()=>{
  assert.equal(privateTax({...subject,amortisation:18000}).basis,178000);
  assert.equal(privateTax({...subject,amortisation:18000,to:"2025-02-14"}).basis,196000);
  assert.equal(privateTax({...subject,amortisation:18000,to:"2025-02-15"}).basis,178000);
});

test("Les honoraires sont traités une seule fois pour FAI / net et selon le mandat",()=>{
  for(const [payer,fai] of [["seller",250000],["buyer",249600]] as const){
    const fromNet=salePrices(240000,"net",.04,null,payer);
    close(fromNet.buyer,fai);
    close(fromNet.net,240000);
    const fromFai=salePrices(fai,"fai",.04,null,payer);
    close(fromFai.fiscal-fromFai.deductibleFee,240000);
  }
  assert.deepEqual(salePrices(250000,"fai",.04,5000,"buyer"),{fee:5000,net:245000,buyer:250000,fiscal:245000,deductibleFee:0});
});

test("Échéance bancaire, plafond d’IRA, et priorité de la ventilation importée",()=>{
  const x=loan(100000,.012,800,12);
  close(x.principal+x.interest,x.paid);
  assert.equal(loan(500,0,100,100).paid,500);
  assert.equal(iraCap(100000,.012),600);
  const audit=blankAudit();
  audit.data=fill({loanAsOf:"2026-11-30",debt:100000,payment:800,interest:1.2,nextPayment:"2026-12-15"});
  assert.equal(credit(audit,"2026-12-14")?.balance,100000);
  assert.equal(credit(audit,"2026-12-15")?.exact,false);
  audit.tables.loan=loanCsv("date;balance;principal;interest;insurance\n2026-12-15;99300;700;100;15\n2027-01-15;98599,30;700,70;99,30;15");
  assert.equal(credit(audit,"2027-01-15")?.exact,true);
  close(credit(audit,"2027-01-15")!.paid!,1630);
  assert.equal(credit(audit,"2027-02-15")?.exact,false);
  assert.throws(()=>loanCsv("date;balance;principal;interest;insurance\n2026-02-30;1;1;1;1"));
  assert.throws(()=>loanCsv("date;balance;principal;interest;insurance\n2026-12-15;1;;1;1"));
});

test("Flux locatif, capital remboursé et équilibre",()=>{
  const result=rent({gross:12000,vacancy:.03,defaultRate:0,management:.05,fixed:3000,debt:8000,principal:4500,tax:null,value:300000,equity:120000});
  close(result.receipts,11640);
  close(result.beforeTax,58);
  assert.equal(result.afterTax,null);
  close(result.breakEven!,11000/(.97*.95));
  const taxed=rent({gross:12000,vacancy:.03,defaultRate:0,management:.05,fixed:3000,debt:8000,principal:4500,tax:500,value:300000,equity:120000});
  close(taxed.afterTax!,-442);
  close(taxed.wealth!,4058);
});

test("TRI daté et valeur actualisée",()=>{
  const flows=[{date:"2024-01-01",amount:-10000},{date:"2025-01-01",amount:11000}];
  close(xirr(flows)!,0.1);
  close(xnpv(xirr(flows)!,flows)!,0);
  assert.equal(xirr([...flows,{date:"2026-01-01",amount:-1000}]),null);
});

test("Les dépenses inconnues restent inconnues et l’historique ne déduit pas deux fois le capital",()=>{
  assert.equal(sumKnown([0,null]),null);
  const a=blankAudit();
  a.tables.history[0].cells=fill({payments:1000,interest:100,principal:800});
  assert.equal(historyModel(a).rows[0].split,false);
  assert.equal(historyModel(a).rows[0].economic,null);
  assert.equal(decision(a,"Central").recommended,null);
  assert.equal(saleModel(a),null);
});

test("Délai et libre disposition de l’exonération non résident",()=>{
  const d=fill({nonresident:"Oui",nationalEligible:"Oui",twoYears:"Oui",direct:"Oui",prior:"Non",proofTax:"Oui",departure:"2016-01-15"});
  assert.match(nonResident(d,"2026-12-31"),/^Conditions/);
  assert.match(nonResident(d,"2027-01-01"),/documenter/);
  d.freeSince={value:"2025-12-31",status:"confirmée"};
  assert.match(nonResident(d,"2027-01-01"),/^Conditions/);
  d.prior={value:"Oui",status:"confirmée"};
  assert.match(nonResident(d,"2027-01-01"),/Non éligible/);
});

test("Comparables sourcés séparés par type et export CSV neutralisé",()=>{
  const a=blankAudit();
  a.data=fill({area:60,address:"=1+2"});
  a.tables.market=[
    {id:"x",cells:fill({type:"Vente signée",date:"2025-01-01",source:"https://data.gouv.fr",area:50,amount:200000,include:"Oui"})},
    {id:"y",cells:fill({type:"Annonce de vente",date:"2025-01-02",source:"https://example.com",area:60,amount:360000,include:"Oui"})},
  ];
  assert.equal(weightedMarket(a)[0].median,240000);
  assert.equal(weightedMarket(a)[1].median,360000);
  assert.match(csvAudit(a),/"'=1\+2"/);
  assert.equal(validAudit(a),true);
  a.data.area.value=-1;
  assert.equal(validAudit(a),false);
});

const referenceProfile="private-profile.json";
test("Dossier privé · cas de vente et location de référence du cahier des charges",{skip:!fs.existsSync(referenceProfile)},()=>{
  const a:Audit=JSON.parse(fs.readFileSync(referenceProfile,"utf8"));
  const expected=JSON.parse(fs.readFileSync(referenceProfile,"utf8")).referenceForTest;
  assert.ok(validAudit(a));
  const r=saleModel(a)!;
  for(const [actual,value] of [[r.classic.basis,expected.basis],[r.classic.total,expected.tax],[r.beforeOtherReference,expected.capital],
    [r.referenceFull,expected.exemption],[r.maxIra,expected.ira]]) close(actual!,value);
  assert.equal(r.complete,null);
  const rental=rentalModel(a,"bare",{illustrative:true})!;
  close(rental.beforeTax,expected.annualRentalCash);
  assert.equal(rental.afterTax,null);
  assert.equal(rentalModel(a,"bare"),null);
  assert.ok(decision(a,"Central").choices.every(choice=>choice.wealth10!==null));
  assert.notEqual(decision(a,"Central").choices[2].wealth10,decision(a,"Central").choices[5].wealth10);
});
