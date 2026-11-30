"use client";
import { useId } from "react";
import { useController, useFormContext, type FieldPath } from "react-hook-form";
import { ChevronDown, CircleHelp, Plus, X } from "lucide-react";
import { str } from "@/lib/model";
import { fieldError, statuses, tableFields, type Audit, type Data, type Field, type Section, type Table } from "@/lib/fields";
import { Button, Card } from "./ui/primitives";

const statusLabel:Record<typeof statuses[number],string>={
  confirmée:"Confirmée", déclarée:"Déclarée", estimée:"Estimée", "à vérifier":"À vérifier", inconnue:"Inconnue", "sans objet":"Sans objet",
};

export function FieldControl({spec, path="data"}:{spec:Field;path?:string}) {
  const id=useId();
  const {control}=useFormContext<Audit>();
  const {field}=useController({control,name:(path+"."+spec.id) as FieldPath<Audit>});
  const entry=(field.value??{value:null,status:"inconnue"}) as Data[string];
  const value=entry.value??"";
  const error=fieldError(spec,entry.value);
  const change=(next:string)=>{
    const nextValue=next===""?null:spec.kind==="number"?Number(next):next;
    field.onChange({value:nextValue,status:nextValue===null?"inconnue":entry.status==="estimée"?"estimée":"à vérifier"});
  };
  const shared={id,value,onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>change(event.target.value),
    onBlur:field.onBlur,"aria-invalid":Boolean(error),"aria-describedby":id+"-help"};
  return <div className="field">
    <label htmlFor={id}>{spec.label}</label>
    {spec.kind==="select"?<select {...shared}><option value="">Je ne sais pas</option>{spec.options?.map(option=><option key={option}>{option}</option>)}</select>:
      <input {...shared} type={spec.kind} min={spec.min} max={spec.max} step={spec.step} maxLength={spec.kind==="text"?3000:undefined}
        placeholder={spec.kind==="date"?undefined:"Je ne sais pas"}/>}
    <div className="field-meta">
      <select aria-label={"Statut – "+spec.label} className={"status-select "+(entry.status==="confirmée"?"ok":"")} value={entry.status}
        onChange={ev=>field.onChange({value:["inconnue","sans objet"].includes(ev.target.value)?null:entry.value,status:ev.target.value})}>
        {statuses.map(status=><option key={status} value={status}>{statusLabel[status]}</option>)}
      </select>
      <details id={id+"-help"} className="hint"><summary aria-label={"Aide – "+spec.label}><CircleHelp size={15}/></summary><small>{spec.hint}</small></details>
    </div>
    {error&&<small className="error">{error}</small>}
  </div>;
}
export function Sections({items,defaultOpen=false}:{items:Section[];defaultOpen?:boolean}) {
  const {watch}=useFormContext<Audit>();
  const data=watch("data")??{};
  const resident=str(data,"nonresident")==="Non";
  const profession=str(data,"regime");
  const exemption=str(data,"exemption");
  const expatriation=new Set(["departure","nationalEligible","twoYears","proofTax","prior","freeSince","formerMain","departureTreaty","noThirdParty","representativeRule"]);
  const professional=new Set(["bookValue","proCost","averageLmp","proYears","activityYears","art151","shortRate","longRate","shortSocial"]);
  const applicable=(field:Field)=>
    !(resident&&expatriation.has(field.id)) &&
    !(profession&&profession!=="LMP"&&professional.has(field.id)) &&
    !(field.id==="reinvestFraction"&&exemption!=="Premier remploi");
  return <div className="stack">{items.map((section,index)=><Card key={section.title} className="accordion">
    <details open={defaultOpen&&index===0||undefined}>
      <summary><div><h3>{section.title}</h3><p>{section.note}</p></div><ChevronDown size={19}/></summary>
      <div className="fields">{section.fields.filter(applicable).map(field=><FieldControl key={field.id} spec={field}/>)}</div>
    </details>
  </Card>)}</div>;
}
export function Register({table,title,note,fixed=false,extra}:{table:Table;title:string;note:string;fixed?:boolean;extra?:React.ReactNode}) {
  const {watch,setValue}=useFormContext<Audit>();
  const tablePath=`tables.${table}` as const;
  const rows=watch(tablePath)??[];
  function add(){
    const last=rows.map(row=>Number(row.id)).filter(Number.isFinite);
    const id=table==="history"?String((last.length?Math.max(...last):2019)+1):crypto.randomUUID();
    setValue(tablePath,[...rows,{id,cells:{}}],{shouldDirty:true});
  }
  return <Card className="register">
    <header><div><h3>{title}</h3><p>{note}</p></div><div className="actions">{extra}
      {!fixed&&<Button onClick={add} disabled={table==="history"&&rows.some(row=>row.id==="2099")}><Plus size={16}/>{table==="history"?"Ajouter une année":"Ajouter"}</Button>}
    </div></header>
    {rows.length===0&&<p className="empty">Aucune ligne renseignée.</p>}
    {rows.map(({id,cells},index)=>{
      const name=cells.description?.value??cells.name?.value??cells.location?.value??cells.date?.value;
      let source:URL|undefined;
      if(table==="market"&&typeof cells.source?.value==="string"){
        try { const url=new URL(cells.source.value); if(url.protocol==="https:") source=url; } catch {}
      }
      return <div className="register-row" key={id}>
        <details><summary><b>{fixed||table==="history"?id:name||"Ligne "+(index+1)}{table==="market"&&cells.date?.value?" · "+cells.date.value:""}</b><ChevronDown size={16}/></summary>
          {source&&<p className="caption"><a href={source.href} target="_blank" rel="noreferrer">Vérifier la référence</a></p>}
          <div className="fields">{tableFields[table].map(spec=><FieldControl key={spec.id} spec={spec} path={"tables."+table+"."+index+".cells"}/>)}</div>
        </details>
        {!fixed&&<Button variant="quiet" aria-label={"Retirer "+(name||id)} onClick={()=>setValue(tablePath,rows.filter(row=>row.id!==id),{shouldDirty:true})}><X size={16}/></Button>}
      </div>;
    })}
  </Card>;
}
