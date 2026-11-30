import { readFile } from "node:fs/promises";
const path = process.argv[2] ?? "private-profile.json";
const data = JSON.parse(await readFile(path,"utf8"));
process.stdout.write(Buffer.from(JSON.stringify(data),"utf8").toString("base64")+"\n");
