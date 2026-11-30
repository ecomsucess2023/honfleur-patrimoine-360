import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { blankAudit } from "../../src/lib/fields";

test("Build Next.js · accès privé, session et exports HTTP",async(t)=>{
  const listener=createServer();
  await new Promise<void>((resolve,reject)=>{listener.once("error",reject);listener.listen(0,"127.0.0.1",resolve);});
  const port=(listener.address() as {port:number}).port;
  await new Promise<void>((resolve,reject)=>listener.close(error=>error?reject(error):resolve()));
  const password=randomBytes(32).toString("base64url"), secret=randomBytes(48).toString("base64url");
  const accessLink=randomBytes(32).toString("base64url");
  const profile=blankAudit();
  const marker="ADRESSE-DE-TEST-STRICTEMENT-PRIVEE";
  profile.data.address={value:marker,status:"confirmée"};
  const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{
    env:{...process.env,NEXT_TELEMETRY_DISABLED:"1",AUDIT_PASSWORD:password,AUDIT_LINK_TOKEN_SHA256:createHash("sha256").update(accessLink).digest("hex"),SESSION_SECRET:secret,WEB3FORMS_ACCESS_KEY:"",
      VERCEL:"",UPSTASH_REDIS_REST_TOKEN:"",UPSTASH_REDIS_REST_URL:"",HONFLEUR_PROFILE_B64:Buffer.from(JSON.stringify(profile)).toString("base64")},
    stdio:"ignore",
  });
  t.after(()=>{server.kill("SIGTERM");});
  const origin="http://127.0.0.1:"+port;
  const get=(path:string,cookie="")=>fetch(origin+path,{redirect:"manual",headers:{Cookie:cookie}});
  const post=(path:string,body:unknown,cookie="",site=origin)=>fetch(origin+path,{method:"POST",redirect:"manual",headers:{Origin:site,Cookie:cookie,
    "Content-Type":body instanceof URLSearchParams?"application/x-www-form-urlencoded":"application/json"},
    body:body instanceof URLSearchParams?body:JSON.stringify(body)});
  for(let attempt=0;attempt<60;attempt++){
    try { await get("/acces"); break; }
    catch(error){if(attempt===59)throw error;await new Promise(resolve=>setTimeout(resolve,100));}
  }
  const questionnaire=await get("/formulaire");
  assert.equal(questionnaire.status,200);
  const publicForm=await questionnaire.text();
  assert.match(publicForm,/<h1>Bien &amp; financement<\/h1>/);
  assert.ok(!publicForm.includes(marker));
  assert.doesNotMatch(publicForm,/Session privée|Envoyer les réponses/);
  const guest=await get("/");
  assert.equal(guest.status,307);
  assert.ok(!((await guest.text()).includes(marker)));
  assert.equal((await get("/api/session")).status,401);
  assert.equal((await post("/api/submit",{})).status,401);
  assert.equal((await post("/api/export",{})).status,401);
  assert.equal((await post("/api/session",new URLSearchParams({password}),"","https://external.example")).status,403);
  const accessResponse=await get("/acces?retour=formulaire");
  assert.equal(accessResponse.headers.get("referrer-policy"),"same-origin");
  const accessPage=await accessResponse.text();
  assert.doesNotMatch(accessPage,/name="password"/);
  assert.match((await post("/api/session",new URLSearchParams({password}))).headers.get("location")??"",/etat=refuse/);
  const login=await post("/api/session",new URLSearchParams({accessLink,retour:"formulaire"}));
  assert.equal(login.headers.get("location"),"/#property");
  assert.equal(login.status,303);
  const responseCookie=login.headers.get("set-cookie")!;
  assert.match(responseCookie,/httponly/i);
  assert.match(responseCookie,/samesite=strict/i);
  const cookie=responseCookie.split(";")[0];
  assert.equal((await get("/api/session",cookie)).status,204);
  assert.ok(!(await (await get("/formulaire",cookie)).text()).includes(marker));
  const home=await get("/",cookie);
  assert.equal(home.status,200);
  assert.match(home.headers.get("cache-control")??"",/no-store/);
  assert.match(home.headers.get("x-robots-tag")??"",/noindex/);
  const html=await home.text();
  assert.ok(html.includes(marker));
  for(const script of html.matchAll(/<script src="([^"]+\.js)"/g)) assert.ok(!(await (await get(script[1])).text()).includes(marker));
  const exportData={format:"json",scenario:"Central",audit:profile};
  const json=await post("/api/export",exportData,cookie);
  assert.equal(json.status,200);
  assert.match(json.headers.get("content-disposition")??"",/audit-honfleur.json/);
  assert.equal((await json.json()).audit.data.address.value,marker);
  const csv=await post("/api/export",{...exportData,format:"csv"},cookie);
  assert.equal(csv.status,200);
  assert.match(await csv.text(),/ADRESSE-DE-TEST-STRICTEMENT-PRIVEE/);
  assert.equal((await post("/api/submit",{},cookie)).status,503);
  assert.match((await post("/api/session",new URLSearchParams({action:"logout"}),cookie)).headers.get("set-cookie")??"",/Max-Age=0/i);
});
