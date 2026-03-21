export const DEFAULT_GLOBAL_META_TITLE =
  "Certified Refurbished Laptop Provider in India | 3 Year Warranty – LaptopEx";

export const DEFAULT_GLOBAL_META_DESCRIPTION =
  "Certified refurbished Dell, HP and Lenovo laptops with 3 year warranty \u2714 20 Days Return/Replacement \u2714 Pay after satisfaction \u2714";

export const DEFAULT_GLOBAL_OG_IMAGE =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp";

export function createDefaultGlobalSeo() {
  return {
    defaultMetaTitle: DEFAULT_GLOBAL_META_TITLE,
    defaultMetaDescription: DEFAULT_GLOBAL_META_DESCRIPTION,
    defaultOgTitle: DEFAULT_GLOBAL_META_TITLE,
    defaultOgDescription: DEFAULT_GLOBAL_META_DESCRIPTION,
    defaultOgImage: DEFAULT_GLOBAL_OG_IMAGE,
  };
}
