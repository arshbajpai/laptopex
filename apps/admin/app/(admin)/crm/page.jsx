import { redirect } from "next/navigation";

export default function AdminCrmIndexPage() {
  redirect("/crm/dashboard");
}