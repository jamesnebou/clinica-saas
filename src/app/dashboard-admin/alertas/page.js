import { redirect } from "next/navigation";

// Os alertas ficam em "Fazer hoje", na visão geral.
export default function DashboardAdminAlertasPage() {
  redirect("/dashboard-admin");
}
