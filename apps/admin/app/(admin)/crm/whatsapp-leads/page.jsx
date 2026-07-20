import CrmLeadsPage from "@/components/admin/crm/CrmLeadsPage";

export default function AdminCrmWhatsappLeadsPage() {
  return (
    <CrmLeadsPage
      title="WhatsApp Leads"
      description="WhatsApp leads can be entered manually by sales team. RFID is optional and can be added if available."
      defaultSource="whatsapp"
      allowManualEntry
      manualLeadSource="whatsapp_manual"
    />
  );
}
