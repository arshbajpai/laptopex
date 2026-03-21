import CrmLeadsPage from "@/components/admin/crm/CrmLeadsPage";

export default function AdminCrmWhatsappLeadsPage() {
  return (
    <CrmLeadsPage
      title="WhatsApp Leads"
      description="WhatsApp leads are entered manually by sales team with RFID from WhatsApp chat."
      defaultSource="whatsapp"
      allowManualEntry
      manualLeadSource="whatsapp_manual"
    />
  );
}
