import test from "node:test";
import assert from "node:assert/strict";
import { createSession, equalSecret, sameOrigin, sessionSeconds, validSession } from "../src/lib/session";
import { boundedJson, submissionSchema, submissionSummary, transmitSummary } from "../src/lib/submission";
import { blankAudit } from "../src/lib/fields";

test("Session signée, falsification, expiration et rotation",()=>{
  const secret="session-secret-for-local-test-only-012345";
  const now=Date.parse("2026-11-30T08:00:00Z");
  const token=createSession(secret,now);
  assert.ok(validSession(token,secret,now));
  assert.ok(!validSession(token+"x",secret,now));
  assert.ok(!validSession(token,secret,now+sessionSeconds*1000));
  assert.ok(!validSession(token,secret+"different",now));
  assert.ok(equalSecret(secret,secret));
  assert.ok(!equalSecret(secret,secret+"x"));
});

test("Origine absente, tierce ou protocole différent refusé",()=>{
  const request=(origin?:string)=>new Request("https://audit.example/api/submit",{method:"POST",headers:origin?{origin}:{}});
  assert.ok(sameOrigin(request("https://audit.example")));
  assert.ok(!sameOrigin(request("https://invalid.example")));
  assert.ok(!sameOrigin(request("http://audit.example")));
  assert.ok(!sameOrigin(request()));
});

test("Web3Forms valide le consentement et le champ anti-spam",async()=>{
  const audit=blankAudit();
  assert.ok(submissionSchema.safeParse({audit,consent:true,honeypot:""}).success);
  assert.ok(!submissionSchema.safeParse({audit,consent:false,honeypot:""}).success);
  assert.ok(!submissionSchema.safeParse({audit,consent:true,honeypot:"robot"}).success);
  assert.match(submissionSummary(audit,audit,"30 novembre 2026"),/Décision à documenter/);
  const result=await transmitSummary("key-for-test","Résumé simulé",async(url,options)=>{
    assert.equal(url,"https://api.web3forms.com/submit");
    const body=JSON.parse(String(options?.body));
    assert.equal(body.access_key,"key-for-test");
    assert.equal(body.message,"Résumé simulé");
    assert.match(body.subject,/HONFLEUR/);
    return Response.json({success:true});
  });
  assert.ok(result.success);
  assert.ok(!(await transmitSummary("key-test","x",async()=>Response.json({success:false}))).success);
  assert.ok(!(await transmitSummary("key-test","x",async()=>new Response("erreur",{status:503}))).success);
});

test("Le flux JSON est arrêté au seuil en octets",async()=>{
  const data=JSON.stringify({a:"ééééé"});
  await assert.rejects(()=>boundedJson(new Request("https://audit.example",{method:"POST",body:data}),12),RangeError);
  assert.deepEqual(await boundedJson(new Request("https://audit.example",{method:"POST",body:data}),100),{a:"ééééé"});
});
