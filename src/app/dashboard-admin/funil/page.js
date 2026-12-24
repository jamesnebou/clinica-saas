import { redirect } from "next/navigation";

// O funil virou a área de Leads.
export default function DashboardAdminFunilPage() {
  redirect("/dashboard-admin/leads");
}
