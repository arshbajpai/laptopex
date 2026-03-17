function normalizeSlug(value) {
  return String(value || "").trim().replace(/^\/+|\/+$/g, "");
}

function appendPath(target, pathname) {
  const normalizedPath = String(pathname || "").trim();
  if (!normalizedPath) {
    return;
  }

  target.push(normalizedPath.startsWith("/") ? normalizedPath : `/${normalizedPath}`);
}

export function getCategoryStaticPaths(categoryOrSlug) {
  const slug =
    typeof categoryOrSlug === "string"
      ? normalizeSlug(categoryOrSlug)
      : normalizeSlug(categoryOrSlug?.slug);

  const paths = ["/store"];
  if (slug) {
    appendPath(paths, slug);
  }

  return Array.from(new Set(paths));
}

export function getProductStaticPaths(product, categories = []) {
  const paths = ["/store"];
  const slug = normalizeSlug(product?.slug);

  if (slug) {
    appendPath(paths, `product/${slug}`);
  }

  (Array.isArray(categories) ? categories : []).forEach((category) => {
    const categorySlug = normalizeSlug(category?.slug || category);
    if (categorySlug) {
      appendPath(paths, categorySlug);
    }
  });

  const tagSlugs = Array.isArray(product?.tagSlugs) ? product.tagSlugs : [];
  tagSlugs.forEach((tagSlug) => {
    const normalizedTagSlug = normalizeSlug(tagSlug);
    if (normalizedTagSlug) {
      appendPath(paths, `product-tag/${normalizedTagSlug}`);
    }
  });

  return Array.from(new Set(paths));
}

export function getCityPageStaticPaths(cityPageOrSlug) {
  const slug =
    typeof cityPageOrSlug === "string"
      ? normalizeSlug(cityPageOrSlug)
      : normalizeSlug(cityPageOrSlug?.slug);

  if (!slug) {
    return [];
  }

  return Array.from(
    new Set([
      `/${slug}`,
      `/city/${slug}`,
      "/contact",
    ]),
  );
}

export function getCmsPageStaticPaths(pageOrSlug) {
  const slug =
    typeof pageOrSlug === "string"
      ? normalizeSlug(pageOrSlug)
      : normalizeSlug(pageOrSlug?.slug);

  if (!slug) {
    return [];
  }

  if (slug === "aboutus") {
    return ["/aboutus"];
  }

  return [`/${slug}`];
}

export function getBlogStaticPaths(blog) {
  const paths = ["/blogs"];
  const slug = normalizeSlug(blog?.slug);
  const categorySlug = normalizeSlug(blog?.categorySlug);
  const categorySlugs = Array.isArray(blog?.categorySlugs) ? blog.categorySlugs : [];
  const authorSlug = normalizeSlug(blog?.authorSlug);
  const tagSlugs = Array.isArray(blog?.tagSlugs) ? blog.tagSlugs : [];

  if (slug) {
    appendPath(paths, slug);
  }
  if (categorySlug) {
    appendPath(paths, categorySlug);
  }
  categorySlugs.forEach((item) => {
    const normalized = normalizeSlug(item);
    if (normalized) {
      appendPath(paths, normalized);
    }
  });
  if (authorSlug) {
    appendPath(paths, `author/${authorSlug}`);
  }
  tagSlugs.forEach((tagSlug) => {
    const normalizedTagSlug = normalizeSlug(tagSlug);
    if (normalizedTagSlug) {
      appendPath(paths, `tag/${normalizedTagSlug}`);
    }
  });

  return Array.from(new Set(paths));
}
