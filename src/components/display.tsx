"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { eur, type Case, cases } from "@/lib/model";
import type { Amount } from "@/lib/finance";
import { Card } from "./ui/primitives";

export function Stats({items}:{items:{label:string;value:string;note:string;icon?:React.ReactNode;accent?:boolean}[]}) {
  return <div className="stats">{items.map(item=><Card className={"stat "+(item.accent?"accent-stat":"")} key={item.label}>
    <div className="stat-top"><span>{item.label}</span>{item.icon&&<span className="stat-icon">{item.icon}</span>}</div>
    <strong>{item.value}</strong><p>{item.note}</p>
  </Card>)}</div>;
}
export function DataTable({headers,rows,caption}:{headers:string[];rows:React.ReactNode[][];caption?:string}) {
  return <div className="table-scroll"><table>
    {caption&&<caption>{caption}</caption>}<thead><tr>{headers.map(title=><th key={title} scope="col">{title}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=>j===0?<th key={j} scope="row">{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}
export function CaseSelect({value,onChange}:{value:Case;onChange:(value:Case)=>void}) {
  return <div className="segmented" aria-label="Hypothèses de scénario">{cases.map(item=><button type="button" key={item} aria-pressed={item===value} onClick={()=>onChange(item)}>{item}</button>)}</div>;
}
const tick=(value:number)=>new Intl.NumberFormat("fr-FR",{notation:"compact",maximumFractionDigits:0}).format(value)+" €";
export function StrategyChart({rows}:{rows:{name:string;value:Amount}[]}) {
  return <div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
    <BarChart data={rows} margin={{top:12,left:4,right:7,bottom:0}}>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/>
      <XAxis dataKey="name" tick={{fill:"var(--muted)",fontSize:12}} tickLine={false} axisLine={false} interval={0} height={34}/>
      <YAxis tickFormatter={tick} tick={{fill:"var(--muted)",fontSize:12}} tickLine={false} axisLine={false} width={64}/>
      <Tooltip cursor={{fill:"var(--soft)"}} formatter={(value)=>[eur(Number(value)),"Patrimoine"]} contentStyle={{background:"var(--panel)",border:"1px solid var(--border)",borderRadius:10}}/>
      <Bar dataKey="value" radius={[5,5,0,0]} maxBarSize={49}>{rows.map((row,index)=><Cell key={row.name} fill={index===1?"var(--green)":"var(--light-chart)"}/>)}</Bar>
    </BarChart>
  </ResponsiveContainer></div>;
}
export function GrowthChart({rows}:{rows:{year:string;value:Amount}[]}) {
  return <div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
    <AreaChart data={rows} margin={{top:8,left:4,right:12,bottom:0}}>
      <defs><linearGradient id="growth-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--green)" stopOpacity=".24"/><stop offset="100%" stopColor="var(--green)" stopOpacity=".02"/></linearGradient></defs>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/>
      <XAxis dataKey="year" tick={{fill:"var(--muted)",fontSize:12}} tickLine={false} axisLine={false}/>
      <YAxis tickFormatter={tick} tick={{fill:"var(--muted)",fontSize:12}} tickLine={false} axisLine={false} width={64}/>
      <Tooltip formatter={(value)=>[eur(Number(value)),"Capital nominal"]} contentStyle={{background:"var(--panel)",border:"1px solid var(--border)",borderRadius:10}}/>
      <Area type="monotone" dataKey="value" stroke="var(--green)" strokeWidth={2} fill="url(#growth-fill)" />
    </AreaChart>
  </ResponsiveContainer></div>;
}
