import CrmLeadsPage from "@/components/admin/crm/CrmLeadsPage";

export default function AdminCrmOrdersPage() {
  return (
    <CrmLeadsPage
      title="Orders"
      description="Ecommerce orders captured as CRM conversions for attribution tracking."
      defaultSource="order"
    />
  );
}