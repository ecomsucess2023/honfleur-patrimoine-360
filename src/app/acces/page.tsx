import { Anchor, LockKeyhole } from "lucide-react";
import { redirect } from "next/navigation";
import { authenticated } from "@/lib/server";
import { usesPrivateLink } from "@/lib/session";
import { LinkAccess } from "./link-access";

export const dynamic="force-dynamic";
const messages:Record<string,string>={configuration:"L’espace privé doit être configuré sur le serveur.",limite:"Trop de tentatives ou protection indisponible. Réessayez dans quelques minutes.",refuse:"Code d’accès incorrect."};
export default async function Access({searchParams}:{searchParams:Promise<{etat?:string;retour?:string}>}) {
  const {etat,retour}=await searchParams;
  if(await authenticated()) redirect(retour==="formulaire"?"/#property":"/");
  const privateLink=usesPrivateLink();
  return <main className="auth-bg"><section className="auth-card">
    <span className="brand-mark"><Anchor size={24}/></span><p className="eyebrow">Honfleur · Patrimoine 360°</p>
    <h1>Espace privé</h1>
    {privateLink?<LinkAccess error={etat?etat==="refuse"?"Ce lien privé est invalide.":messages[etat]:undefined}/> : <>
    <p className="muted">Connectez-vous pour consulter votre audit et vos simulations patrimoniales.</p>
    <form action="/api/session" method="post" className="grid gap-4">
      {retour==="formulaire"&&<input type="hidden" name="retour" value="formulaire"/>}
      <label className="field">Code d’accès<input required maxLength={256} type="password" name="password" autoComplete="current-password" /></label>
      {etat&&messages[etat]&&<p className="error" role="alert">{messages[etat]}</p>}
      <button className="primary" type="submit"><LockKeyhole size={16}/>Accéder à l’audit</button>
    </form>
    </>}
  </section></main>;
}
