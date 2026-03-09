import CrmLeadsPage from "@/components/admin/crm/CrmLeadsPage";

export default function AdminCrmAllLeadsPage() {
  return (
    <CrmLeadsPage
      title="All Leads"
      description="Manage Form, WhatsApp, Order and Manual leads from one place."
      allowManualEntry
    />
  );
}