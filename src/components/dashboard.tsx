"use client";
import { useEffect, useMemo, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { Anchor, Banknote, Building2, CalendarDays, ChartNoAxesCombined, ClipboardList, Coins, FileBadge, FileText, House, LayoutDashboard, ListChecks, LockKeyhole, LogOut, Menu, Moon, Scale, ShieldCheck, Sun, WalletCards, X } from "lucide-react";
import { auditSchema, docList, type Audit, validAudit } from "@/lib/fields";
import { decision, eur, fmtDate, num, pct, rentalModel, saleModel, str, type Case } from "@/lib/model";
import { CaseSelect, Stats, StrategyChart } from "./display";
import { Calendar, Documents, History, Market, Property, Reinvestment, Rentals, Report, Risks, Sale, Strategy, Tax } from "./modules";
import { Button, Card } from "./ui/primitives";

const menu=[
  {name:"Pilotage",items:[
    {id:"overview",title:"Vue d’ensemble",icon:LayoutDashboard,desc:"Suivez les chiffres clés et comparez les options pour votre appartement."},
    {id:"strategy",title:"Arbitrage",icon:Scale,desc:"Comparez la performance, la liquidité et les contraintes de chaque stratégie."},
    {id:"report",title:"Rapport & exports",icon:FileText,desc:"Consultez le dossier patrimonial, exportez-le ou transmettez son résumé."},
  ]},
  {name:"Simulations",items:[
    {id:"sale",title:"Simulation de vente",icon:Banknote,desc:"Ajustez le prix, les honoraires et les coûts pour mesurer le capital récupérable."},
    {id:"rent",title:"Stratégies locatives",icon:House,desc:"Comparez les revenus, les coûts et le remboursement du crédit selon le mode de location."},
    {id:"calendar",title:"Vente différée",icon:CalendarDays,desc:"Mesurez l’effet d’une signature plus tardive et les coûts de détention."},
    {id:"invest",title:"Réinvestissement",icon:ChartNoAxesCombined,desc:"Projetez le capital disponible à différents horizons et niveaux de rendement."},
  ]},
  {name:"Dossier immobilier",items:[
    {id:"property",title:"Bien & financement",icon:Building2,desc:"Mettez à jour l’acte, les caractéristiques du bien et l’échéancier bancaire."},
    {id:"tax",title:"Fiscalité & travaux",icon:FileBadge,desc:"Documentez les exonérations, les amortissements et les dépenses admissibles."},
    {id:"history",title:"Historique & famille",icon:WalletCards,desc:"Reconstituez les flux depuis l’acquisition et rapprochez les contributions familiales."},
    {id:"market",title:"Marché immobilier",icon:Coins,desc:"Comparez les références signées, les loyers et les mandats immobiliers."},
    {id:"risks",title:"Risques & documents",icon:ShieldCheck,desc:"Documentez les risques de conservation et préparez vos demandes de justificatifs."},
  ]},
] as const;
const pages=menu.flatMap(group=>[...group.items]);
type Page=typeof pages[number]["id"];
const steps:Page[]=["property","history","tax","market","sale","rent","risks","calendar","invest","strategy","report"];
const draftKey="honfleur.private.audit.v1", themeKey="honfleur.theme.v1";

export function Dashboard({initial,profileMissing,publicForm=false}:{initial:Audit;profileMissing:boolean;publicForm?:boolean}) {
  const storageKey=publicForm?"honfleur.public.audit.v1":draftKey;
  const firstPage=publicForm?"property":"overview";
  const form=useForm<Audit>({defaultValues:initial});
  const watched=useWatch({control:form.control});
  const audit=useMemo(()=>({data:watched.data??{},tables:{...initial.tables,...watched.tables}} as Audit),[watched,initial.tables]);
  const [page,setPage]=useState<Page>(firstPage),[scenario,setScenario]=useState<Case>("Central"),[dark,setDark]=useState(false);
  const [saving,setSaving]=useState(false),[draftReady,setDraftReady]=useState(false),[drawer,setDrawer]=useState(false),[draftMessage,setDraftMessage]=useState("");
  useEffect(()=>{
    setDark(localStorage.getItem(themeKey)==="dark");
    const saved=localStorage.getItem(storageKey);
    if(saved) {
      try {
        const parsed=auditSchema.safeParse(JSON.parse(saved));
        if(parsed.success&&validAudit(parsed.data)){form.reset(parsed.data);setSaving(true);}
        else setDraftMessage("Le brouillon local contient des valeurs invalides. Les données serveur ont été chargées.");
      } catch {setDraftMessage("Impossible de lire le brouillon local.");}
    }
    function sync(){
      const hash=window.location.hash.slice(1);
      setPage(pages.find(item=>item.id===hash)?.id??firstPage);
    }
    sync(); window.addEventListener("hashchange",sync);setDraftReady(true);
    return ()=>window.removeEventListener("hashchange",sync);
  },[form,firstPage,storageKey]);
  useEffect(()=>{
    if(!draftReady) return;
    document.documentElement.dataset.theme=dark?"dark":"light";
    localStorage.setItem(themeKey,dark?"dark":"light");
  },[dark,draftReady]);
  useEffect(()=>{
    if(!draftReady||!saving) return;
    const timer=window.setTimeout(()=>{
      try {
        if(validAudit(audit)) localStorage.setItem(storageKey,JSON.stringify(audit));
        else setDraftMessage("Corrigez les champs signalés pour mettre à jour le brouillon.");
      } catch {setDraftMessage("Stockage du navigateur indisponible ou saturé.");}
    },350);
    return ()=>window.clearTimeout(timer);
  },[audit,saving,draftReady,storageKey]);
  const navigate=(id:Page)=>{
    setPage(id);setDrawer(false);
    history.pushState(null,"",id===firstPage?location.pathname:"#"+id);
    window.scrollTo({top:0,behavior:"instant"});
  };
  const pageInfo=pages.find(item=>item.id===page)!;
  const currentStep=steps.indexOf(page);
  const model=useMemo(()=>saleModel(audit),[audit]);
  const output=useMemo(()=>decision(audit,scenario),[audit,scenario]);
  const received=docList.filter(([id])=>str(audit.data,"doc_"+id)==="Oui").length;

  return <FormProvider {...form}><div className="shell">
    {drawer&&<button type="button" className="shade no-print" aria-label="Fermer la navigation" onClick={()=>setDrawer(false)}/>}
    <aside className={"sidebar no-print "+(drawer?"sidebar-open":"")}>
      <button type="button" className="brand" onClick={()=>navigate("overview")}>
        <span className="brand-mark"><Anchor size={22}/></span><span><b>HONFLEUR</b><small>PATRIMOINE 360°</small></span>
      </button>
      <nav aria-label="Navigation principale">{menu.map(group=><div className="nav-group" key={group.name}>
        <p>{group.name}</p>{group.items.map(item=><button type="button" key={item.id} onClick={()=>navigate(item.id)} aria-current={item.id===page?"page":undefined}>
          <item.icon size={17} strokeWidth={1.8}/><span>{item.title}</span>
        </button>)}</div>)}</nav>
      {!publicForm&&<div className="sidebar-bottom"><LockKeyhole size={15}/><span>Espace privé</span><form action="/api/session" method="post">
        <input type="hidden" name="action" value="logout"/><button type="submit" aria-label="Se déconnecter" title="Se déconnecter"><LogOut size={17}/></button>
      </form></div>}
    </aside>
    <div className="workspace">
      <header className="topbar no-print">
        <div><Button variant="quiet" className="mobile-menu" aria-label={drawer?"Fermer le menu":"Ouvrir le menu"} onClick={()=>setDrawer(!drawer)}>{drawer?<X size={21}/>:<Menu size={21}/>}</Button>
          <span className="crumb">Mon patrimoine <span>/</span> <strong>{pageInfo.title}</strong></span></div>
        <div className="actions">{!publicForm&&<span className="session"><i/>Session privée</span>}<Button variant="quiet" className="icon-button" aria-label={dark?"Activer le mode clair":"Activer le mode sombre"} onClick={()=>setDark(!dark)}>{dark?<Sun size={19}/>:<Moon size={19}/>}</Button></div>
      </header>
      <main className="content">
        {page!=="overview"&&<div className="page-title"><div><p className="eyebrow">{menu.find(group=>group.items.some(item=>item.id===page))?.name}</p>
          <h1>{pageInfo.title}</h1><p>{pageInfo.desc}</p></div>{currentStep>=0&&<div className="actions no-print"><span className="pill">Étape {currentStep+1} / {steps.length}</span>{page!=="report"&&<Button onClick={()=>navigate("report")}>{publicForm?"Voir le rapport":"Vérifier et envoyer"}</Button>}</div>}</div>}
        {profileMissing&&<p className="notice">Le profil prérempli est absent ou invalide. Configurez la variable privée du serveur pour charger les données.</p>}
        {page==="overview"&&<>
          <section className="hero">
            <div className="hero-content"><p className="eyebrow"><Building2 size={15}/>{str(audit.data,"address")||"Appartement · Honfleur"}</p>
              <h1>Votre patrimoine<br/>à Honfleur.</h1><p>Vendre, louer ou attendre ? Comparez vos options à partir de votre capital disponible, de la fiscalité et des flux de trésorerie.</p>
              <Button variant="primary" onClick={()=>navigate("sale")}><Banknote size={17}/>Simuler une vente</Button>
            </div><div className="hero-detail"><span>Prix cible net vendeur</span><strong>{eur(model?.prices.net??num(audit.data,"price"))}</strong>
              <span>{num(audit.data,"area")===null?"Surface à confirmer":num(audit.data,"area")+" m² environ"} <i/> {num(audit.data,"rooms")===null?"Chambres à confirmer":num(audit.data,"rooms")+" chambres"}</span></div>
          </section>
          <div className="overview-stats"><Stats items={[
            {label:"Capital avant frais annexes",value:eur(model?.indicative??null), note:"Simulation après impôt français",icon:<WalletCards size={18}/>,accent:true},
            {label:"Plus-value · impôt et prélèvements",value:eur(model?.calculatedTax??null),note:"Selon l’hypothèse fiscale actuelle",icon:<Scale size={18}/>},
            {label:"Capital restant dû",value:eur(num(audit.data,"debt")), note:fmtDate(str(audit.data,"loanAsOf"))+" · taux "+pct(num(audit.data,"interest")===null?null:num(audit.data,"interest")!/100),icon:<Banknote size={18}/>},
            {label:"Cash-flow locatif nu",value:eur((()=>{const r=rentalModel(audit,"bare",{illustrative:true}); return r?r.beforeTax/12:null;})()),note:"Par mois, avant impôt · estimation",icon:<House size={18}/>},
          ]}/></div>
          <div className="overview-grid">
            <Card className="padded"><div className="panel-heading"><div><h3>Patrimoine projeté à 10 ans</h3><p>Valeur nette de sortie et flux cumulés</p></div><CaseSelect value={scenario} onChange={setScenario}/></div>
              <StrategyChart rows={["Vente","Réinvest.","Différée","Nue","Meublée","Airbnb"].map((name,i)=>({name,value:output.choices[i]?.wealth10??null}))}/>
              <p className="caption">Scénario indicatif à partir des frais connus. Les impôts locatifs restent à documenter.</p>
            </Card>
            <Card className="padded next-card"><div className="panel-heading"><div><h3>Décision patrimoniale</h3><p>{output.recommended===null?"Pièces déterminantes à vérifier":"Classement selon vos critères"}</p></div><span className="stat-icon"><ClipboardList size={20}/></span></div>
              {output.recommended===null?<ol>{output.missing.slice(0,4).map(item=><li key={item}>{item}</li>)}</ol>:<p>Consultez l’arbitrage pour retrouver les notes détaillées et leur effet sur la recommandation.</p>}
              <Button onClick={()=>navigate("strategy")}>Comparer les stratégies</Button>
            </Card>
          </div>
          <Card className="padded dashboard-doc"><div className="panel-heading"><div><h3><ListChecks size={21}/> Dossier documentaire</h3><p>{received} justificatif{received===1?"":"s"} sur {docList.length} marqué{received===1?"":"s"} comme obtenu{received===1?"":"s"}</p></div>
            <Button onClick={()=>navigate("risks")}>Voir les pièces</Button></div><progress value={received} max={docList.length} aria-label="Justificatifs obtenus"/></Card>
        </>}
        {page==="property"&&<Property/>}
        {page==="tax"&&<Tax audit={audit}/>}
        {page==="history"&&<History audit={audit}/>}
        {page==="market"&&<Market audit={audit}/>}
        {page==="sale"&&<Sale audit={audit}/>}
        {page==="rent"&&<Rentals audit={audit}/>}
        {page==="risks"&&<div className="stack"><Risks audit={audit}/><Documents audit={audit}/></div>}
        {page==="calendar"&&<Calendar audit={audit} scenario={scenario} onScenario={setScenario}/>}
        {page==="invest"&&<Reinvestment audit={audit}/>}
        {page==="strategy"&&<Strategy audit={audit} scenario={scenario} onScenario={setScenario}/>}
        {page==="report"&&<Report publicForm={publicForm} audit={audit} initial={initial} scenario={scenario} onScenario={setScenario}/>}
        {currentStep>=0&&<div className="step-actions no-print">
          {currentStep>0&&<Button onClick={()=>navigate(steps[currentStep-1])}>Étape précédente</Button>}
          {currentStep<steps.length-1&&<Button variant="primary" onClick={()=>navigate(steps[currentStep+1])}>Étape suivante</Button>}
        </div>}
        <footer className="footer no-print"><label className="check"><input type="checkbox" checked={saving} onChange={e=>{
          setSaving(e.target.checked);
          if(!e.target.checked) localStorage.removeItem(storageKey);
        }}/> Conserver le brouillon sur cet appareil</label>
          <div className="actions"><Button variant="quiet" onClick={()=>{setSaving(false);localStorage.removeItem(storageKey);setDraftMessage("Brouillon supprimé de cet appareil.");}}>Supprimer le brouillon</Button>
            <Button variant="quiet" onClick={()=>{if(window.confirm("Réinitialiser les réponses et supprimer le brouillon local ?")){setSaving(false);localStorage.removeItem(storageKey);form.reset(initial);setDraftMessage("Données réinitialisées.");}}}>Réinitialiser</Button></div>
          {draftMessage&&<p role="status">{draftMessage}</p>}
        </footer>
      </main>
    </div>
  </div></FormProvider>;
}
