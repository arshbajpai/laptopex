import { CITY_TEMPLATE_KEYS } from "@/config/city-pages-static";
import CitySalesTemplate from "@/components/public/city/templates/CitySalesTemplate";
import CitySalesTemplateV2 from "@/components/public/city/templates/CitySalesTemplateV2";

const TEMPLATE_COMPONENTS = {
  [CITY_TEMPLATE_KEYS.SALES_V1]: CitySalesTemplate,
  [CITY_TEMPLATE_KEYS.SALES_V2]: CitySalesTemplateV2,
};

export default function CityTemplateRenderer({ cityPage }) {
  const templateKey = cityPage?.templateKey;
  const TemplateComponent = TEMPLATE_COMPONENTS[templateKey];

  if (!TemplateComponent) {
    return null;
  }

  return <TemplateComponent cityPage={cityPage} />;
}
