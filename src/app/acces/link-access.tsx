"use client";

import { useEffect, useRef, useState } from "react";

export function LinkAccess({error}:{error?:string}) {
  const form=useRef<HTMLFormElement>(null);
  const token=useRef<HTMLInputElement>(null);
  const [opening,setOpening]=useState(false);
  useEffect(()=>{
    const key=new URLSearchParams(window.location.hash.slice(1)).get("ouvrir");
    if(!key||!form.current||!token.current) return;
    history.replaceState(null,"",window.location.pathname+window.location.search);
    token.current.value=key;
    setOpening(true);
    form.current.submit();
  },[]);
  return <>
    <p className="muted" role="status">{opening?"Ouverture du formulaire…":"Ouvre ton lien privé pour accéder directement au formulaire."}</p>
    {error&&<p className="error" role="alert">{error}</p>}
    <form hidden ref={form} method="post" action="/api/session">
      <input type="hidden" name="accessLink" ref={token}/>
      <input type="hidden" name="retour" value="formulaire"/>
    </form>
  </>;
}
