import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

try {
  const path=process.argv[2]??"private-profile.json";
  const profile=JSON.parse(await readFile(path,"utf8"));
  if(!profile.data||!profile.tables) throw Error("Le fichier n’est pas un profil patrimonial.");
  const encoded=Buffer.from(JSON.stringify({data:profile.data,tables:profile.tables}),"utf8").toString("base64");
  const env=[
    "AUDIT_PASSWORD="+randomBytes(24).toString("base64url"),
    "SESSION_SECRET="+randomBytes(48).toString("base64url"),
    "HONFLEUR_PROFILE_B64="+encoded,
    "WEB3FORMS_ACCESS_KEY=",
    "UPSTASH_REDIS_REST_URL=",
    "UPSTASH_REDIS_REST_TOKEN=",
    "",
  ];
  await writeFile(".env.local",env.join("\n"),{flag:"wx",mode:0o600});
  console.log(".env.local créé. Consultez AUDIT_PASSWORD dans ce fichier pour vous connecter localement.");
} catch(error) {
  console.error(error?.code==="EEXIST"?"Le fichier .env.local existe déjà. Il est conservé.":error instanceof Error?error.message:"Configuration impossible.");
  process.exitCode=1;
}
