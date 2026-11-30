import { Dashboard } from "@/components/dashboard";
import { blankAudit } from "@/lib/fields";

export default function Questionnaire() {
  return <Dashboard initial={blankAudit()} profileMissing={false} publicForm />;
}
