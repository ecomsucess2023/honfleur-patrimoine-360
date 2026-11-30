import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { allow, authenticated, privateHeaders } from "@/lib/server";
import { configured, createSession, equalSecret, sameOrigin, sessionName, sessionSeconds } from "@/lib/session";

export async function GET() {
  return new NextResponse(null,{status:await authenticated()?204:401,headers:privateHeaders});
}
export async function POST(request:NextRequest) {
  if(!sameOrigin(request)) return new NextResponse("Origine refusée",{status:403,headers:privateHeaders});
  if(Number(request.headers.get("content-length"))>4096) return new NextResponse("Requête trop grande",{status:413,headers:privateHeaders});
  const form=await request.formData().catch(()=>null);
  const redirect=(target:string)=>new NextResponse(null,{status:303,headers:{...privateHeaders,Location:target}});
  const formReturn=form?.get("retour")==="formulaire";
  const back=(error?:string)=>redirect(error?"/acces?etat="+error+(formReturn?"&retour=formulaire":""):"/acces");
  const cookieOptions={httpOnly:true,secure:process.env.VERCEL==="1"||request.nextUrl.protocol==="https:",sameSite:"strict" as const,path:"/"};
  if(form?.get("action")==="logout") {
    const response=back();
    response.cookies.set(sessionName,"",{...cookieOptions,maxAge:0});
    return response;
  }
  if(!configured()) return back("configuration");
  const ip=request.headers.get("x-vercel-forwarded-for")??"local";
  const id=createHash("sha256").update(ip+"."+process.env.SESSION_SECRET).digest("hex");
  try {
    if(!await allow(id,8,"login")) return back("limite");
  } catch { return back("configuration"); }
  const password=form?.get("password");
  if(typeof password!=="string"||password.length>256||!equalSecret(password,process.env.AUDIT_PASSWORD!)) return back("refuse");
  const response=redirect(formReturn?"/#property":"/");
  response.cookies.set(sessionName,createSession(process.env.SESSION_SECRET!),{...cookieOptions,maxAge:sessionSeconds});
  return response;
}
