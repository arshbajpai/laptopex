import CityPage from "@/models/CityPage";
import Product from "@/models/Product";
import { STATIC_CITY_PAGES } from "@/config/city-pages-static";
import { HOME_PAGE_STATIC_TAG } from "@/utils/cacheTags";
import { getCityPageStaticPaths, getProductStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

export async function revalidateGoogleReviewConsumerPages(request) {
  const [cityPages, products] = await Promise.all([
    CityPage.find({
      isDeleted: false,
      status: "public",
    })
      .select("slug")
      .lean()
      .catch(() => []),
    Product.find({
      isDeleted: false,
      isActive: true,
    })
      .select("slug tagSlugs")
      .lean()
      .catch(() => []),
  ]);

  const cityPaths = (Array.isArray(cityPages) ? cityPages : []).flatMap((cityPage) =>
    getCityPageStaticPaths(cityPage),
  );
  const staticCityPaths = Object.keys(STATIC_CITY_PAGES).flatMap((slug) =>
    getCityPageStaticPaths(slug),
  );
  const productPaths = (Array.isArray(products) ? products : []).flatMap((product) =>
    getProductStaticPaths(product, []),
  );

  return revalidateAndWarmStaticPaths(request, {
    paths: ["/", "/reviews", "/corporates", ...cityPaths, ...staticCityPaths, ...productPaths],
    tags: [HOME_PAGE_STATIC_TAG],
    warm: false,
  });
}
