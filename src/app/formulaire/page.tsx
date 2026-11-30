import { redirect } from "next/navigation";
import { authenticated } from "@/lib/server";

export const dynamic = "force-dynamic";
export default async function Questionnaire() {
  redirect(await authenticated() ? "/#property" : "/acces?retour=formulaire");
}
