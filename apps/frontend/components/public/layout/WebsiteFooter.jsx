import { DEFAULT_FOOTER_SETTINGS } from "@/config/footer-settings-defaults";
import FooterBottomLegal from "@/components/public/layout/footer/FooterBottomLegal";
import FooterColumnLinks from "@/components/public/layout/footer/FooterColumnLinks";
import FooterOfficeInfo from "@/components/public/layout/footer/FooterOfficeInfo";
import FooterSupportInfo from "@/components/public/layout/footer/FooterSupportInfo";
import { fetchFromApi } from "@/utils/serverApi";

function resolveFooterColumns(columns = []) {
  const normalized = Array.isArray(columns) ? columns : [];
  return {
    companyColumn: normalized[0] || { title: "Company Info", links: [] },
    quickLinksColumn: normalized[1] || { title: "Quick Links", links: [] },
    storesColumn: normalized[2] || { title: "Our Stores", links: [] },
  };
}

function optimizeFooterBackgroundImageUrl(url) {
  const value = typeof url === "string" ? url.trim() : "";
  if (!value) {
    return DEFAULT_FOOTER_SETTINGS.backgroundImage;
  }

  try {
    const parsedUrl = new URL(value);
    if (parsedUrl.hostname !== "images.unsplash.com") {
      return parsedUrl.toString();
    }

    const width = Number(parsedUrl.searchParams.get("w") || 0);
    if (!Number.isFinite(width) || width > 1440) {
      parsedUrl.searchParams.set("w", "1440");
    }

    const quality = Number(parsedUrl.searchParams.get("q") || 0);
    if (!Number.isFinite(quality) || quality > 75) {
      parsedUrl.searchParams.set("q", "75");
    }

    return parsedUrl.toString();
  } catch {
    return value;
  }
}

/**
 * @param {{ settings?: any, className?: string }} props
 */
export default async function WebsiteFooter({
  settings: preloadedSettings = null,
  className = "mt-16",
} = {}) {
  const payload = preloadedSettings ? null : await fetchFromApi("/api/settings/footer");
  const settings = preloadedSettings || payload?.settings || DEFAULT_FOOTER_SETTINGS;
  const footerBackgroundImage = optimizeFooterBackgroundImageUrl(
    settings.backgroundImage || DEFAULT_FOOTER_SETTINGS.backgroundImage,
  );
  const { companyColumn, quickLinksColumn, storesColumn } = resolveFooterColumns(settings.columns);

  return (
    <footer
      className={`${className} w-full bg-black text-[#d1d1d1]`}
      style={{
        backgroundImage: `url('${footerBackgroundImage}')`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      <div className="w-full bg-[rgba(15,15,15,0.85)] px-0 pb-5 pt-[60px] backdrop-blur-[10px]">
        <div className="mx-auto max-w-[1350px] px-5">
          <div className="grid grid-cols-1 gap-[30px] md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <FooterOfficeInfo
              logoUrl={settings.logoUrl || DEFAULT_FOOTER_SETTINGS.logoUrl}
              officeBlocks={settings.officeBlocks || DEFAULT_FOOTER_SETTINGS.officeBlocks}
              registeredOfficeLabel={
                settings.registeredOfficeLabel || DEFAULT_FOOTER_SETTINGS.registeredOfficeLabel
              }
              registeredOfficeText={
                settings.registeredOfficeText || DEFAULT_FOOTER_SETTINGS.registeredOfficeText
              }
            />
            <FooterColumnLinks
              title={companyColumn.title}
              links={companyColumn.links || []}
            />
            <FooterColumnLinks
              title={quickLinksColumn.title}
              links={quickLinksColumn.links || []}
            />
            <div>
              <FooterColumnLinks title={storesColumn.title} links={storesColumn.links || []} />
              <FooterSupportInfo
                title={settings.supportTitle || DEFAULT_FOOTER_SETTINGS.supportTitle}
                email={settings.supportEmail || DEFAULT_FOOTER_SETTINGS.supportEmail}
                phone={settings.supportPhone || DEFAULT_FOOTER_SETTINGS.supportPhone}
              />
            </div>
          </div>

          <hr className="my-10 border-0 border-t border-white/15" />

          <FooterBottomLegal
            legalDescription={settings.legalDescription || DEFAULT_FOOTER_SETTINGS.legalDescription}
            gstLabel={settings.gstLabel || DEFAULT_FOOTER_SETTINGS.gstLabel}
            gstNumber={settings.gstNumber || DEFAULT_FOOTER_SETTINGS.gstNumber}
            policyPrefix={settings.policyPrefix || DEFAULT_FOOTER_SETTINGS.policyPrefix}
            policyLinks={settings.policyLinks || DEFAULT_FOOTER_SETTINGS.policyLinks}
            policySuffix={settings.policySuffix || DEFAULT_FOOTER_SETTINGS.policySuffix}
            copyrightText={settings.copyrightText || DEFAULT_FOOTER_SETTINGS.copyrightText}
          />
        </div>
      </div>
    </footer>
  );
}

