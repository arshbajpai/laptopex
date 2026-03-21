import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { getSupportSettingsFromDoc } from "@/utils/supportTicket";
import { generateSupportSchema } from "@/utils/supportStructuredData";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import SupportDeskClient from "@/components/public/support/SupportDeskClient";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/support",
    fallbackTitle: "Support | LaptopEx",
    fallbackDescription:
      "Raise and track support tickets for LaptopEx service, warranty and product issues.",
    globalDefaults,
  });
}

export default async function SupportPage() {
  let supportSettings = getSupportSettingsFromDoc(null);
  let supportPhone = "";
  let supportEmail = "";
  let supportSchema = generateSupportSchema();

  try {
    await connectToDatabase();
    const doc = await Settings.findOne({})
      .select(
        "siteName logo socialLinks supportEnabled supportTicketPrefix supportIssueCategories supportMaxAttachmentsPerTicket supportMaxAttachmentSizeMb supportAcceptedAttachmentExtensions supportAutoAssignEnabled supportCustomerCanReopen footerSupportPhone footerSupportEmail phone email",
      )
      .lean();

    supportSettings = getSupportSettingsFromDoc(doc);
    supportPhone = String(doc?.footerSupportPhone || doc?.phone || "").trim();
    supportEmail = String(doc?.footerSupportEmail || doc?.email || "").trim();
    supportSchema = generateSupportSchema({
      organizationName: doc?.siteName,
      logoUrl: doc?.logo,
      socialLinks: doc?.socialLinks,
      supportPhone,
      supportEmail,
    });
  } catch {
    // Render with defaults when settings lookup fails.
  }

  return (
    <>
      <script
        id="laptopex-support-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(supportSchema) }}
      />
      <WebsiteHeader />
      <main className="mx-auto max-w-[1180px] space-y-5 px-4 pb-12 pt-24 md:pt-28">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Support Desk</h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Raise service tickets, track updates, and communicate with LaptopEx support in one place.
          </p>
        </section>

        <SupportDeskClient
          supportSettings={supportSettings}
          supportPhone={supportPhone}
          supportEmail={supportEmail}
        />
      </main>
      <WebsiteFooter />
    </>
  );
}
