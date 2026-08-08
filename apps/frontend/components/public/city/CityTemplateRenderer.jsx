import { CITY_TEMPLATE_KEYS } from "@/config/city-pages-static";
import CitySalesTemplate from "@/components/public/city/templates/CitySalesTemplate";
import CitySalesTemplateV2 from "@/components/public/city/templates/CitySalesTemplateV2";
import CityBangaloreLandingTemplate from "@/components/public/city/templates/CityBangaloreLandingTemplate";
import CityNoidaLandingTemplate from "@/components/public/city/templates/CityNoidaLandingTemplate";
import CityGurgaonLandingTemplate from "@/components/public/city/templates/CityGurgaonLandingTemplate";

const TEMPLATE_COMPONENTS = {
  [CITY_TEMPLATE_KEYS.SALES_V1]: CitySalesTemplate,
  [CITY_TEMPLATE_KEYS.SALES_V2]: CitySalesTemplateV2,
  [CITY_TEMPLATE_KEYS.BANGALORE_LP]: CityBangaloreLandingTemplate,
  [CITY_TEMPLATE_KEYS.NOIDA_LP]: CityNoidaLandingTemplate,
  [CITY_TEMPLATE_KEYS.GURGAON_LP]: CityGurgaonLandingTemplate,
};

export default function CityTemplateRenderer({ cityPage }) {
  const templateKey = cityPage?.templateKey;
  const TemplateComponent = TEMPLATE_COMPONENTS[templateKey];

  if (!TemplateComponent) {
    return null;
  }

  return <TemplateComponent cityPage={cityPage} />;
}
