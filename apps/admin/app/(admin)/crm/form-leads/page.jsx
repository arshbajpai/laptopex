import CrmLeadsPage from "@/components/admin/crm/CrmLeadsPage";

export default function AdminCrmFormLeadsPage() {
  return (
    <CrmLeadsPage
      title="Form Leads"
      description="Leads captured from website forms and popup submissions."
      defaultSource="form"
    />
  );
}