import { redirect } from "next/navigation";
import { authenticated, loadProfile } from "@/lib/server";
import { Dashboard } from "@/components/dashboard";

export const dynamic="force-dynamic";
export default async function Home() {
  if(!await authenticated()) redirect("/acces");
  const profile=loadProfile();
  return <Dashboard initial={profile.audit} profileMissing={profile.missing}/>;
}
