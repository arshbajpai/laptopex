import { getSiteUrl } from "@/utils/seo";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePath(pathname = "/") {
  const value = normalizeText(pathname);
  if (!value || value === "/") {
    return "/";
  }
  const sanitized = value.replace(/^\/+|\/+$/g, "");
  return sanitized ? `/${sanitized}` : "/";
}

function toAbsoluteUrl(input, siteUrl) {
  const value = normalizeText(input);
  if (!value) {
    return "";
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  const path = normalizePath(value);
  return path === "/" ? siteUrl : `${siteUrl}${path}`;
}

function toDateString(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString();
}

function toSlug(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function sanitizePlainText(value) {
  return normalizeText(value)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveKeywords(input) {
  if (Array.isArray(input)) {
    return input.map((item) => normalizeText(item)).filter(Boolean);
  }
  const value = normalizeText(input);
  return value ? value.split(",").map((item) => normalizeText(item)).filter(Boolean) : [];
}

function countWordsFromHtml(input) {
  const plain = sanitizePlainText(input);
  if (!plain) {
    return 0;
  }
  return plain.split(/\s+/).filter(Boolean).length;
}

function pickSocialLinks(rawSocialLinks) {
  const source = rawSocialLinks && typeof rawSocialLinks === "object" ? rawSocialLinks : {};
  const entries = Object.entries(source);

  const preferred = ["instagram", "facebook", "youtube"]
    .map((platform) => {
      const row = entries.find(([key]) => key.toLowerCase().includes(platform));
      return row ? normalizeText(row[1]) : "";
    })
    .filter((value) => /^https?:\/\//i.test(value));

  if (preferred.length > 0) {
    return preferred;
  }

  return entries
    .map(([, value]) => normalizeText(value))
    .filter((value) => /^https?:\/\//i.test(value))
    .slice(0, 5);
}

export function generateBlogSchema(blogData = {}) {
  const siteUrl = normalizeText(blogData.baseUrl || getSiteUrl()).replace(/\/+$/, "");
  const slug = normalizeText(blogData.slug);
  const fallbackPath = slug ? `/${slug}` : "/blogs";
  const blogPath = normalizePath(blogData.urlPath || fallbackPath);
  const blogUrl = normalizeText(blogData.url) || toAbsoluteUrl(blogPath, siteUrl);
  const blogListUrl = toAbsoluteUrl(blogData.blogListPath || "/blogs", siteUrl);

  const title = normalizeText(blogData.title) || "LaptopEx Blog";
  const description = sanitizePlainText(blogData.description || blogData.content || "");
  const authorName = normalizeText(blogData.authorName) || "LaptopEx";
  const authorSlug = normalizeText(blogData.authorSlug) || toSlug(authorName) || "laptopex";
  const authorUrl = toAbsoluteUrl(`/author/${authorSlug}`, siteUrl);
  const publishDate = toDateString(blogData.publishDate);
  const modifiedDate = toDateString(blogData.modifiedDate || blogData.publishDate);
  const categories = resolveKeywords(
    Array.isArray(blogData.categories) ? blogData.categories : blogData.category,
  );
  const keywords = resolveKeywords(blogData.keywords);
  const language = normalizeText(blogData.inLanguage) || "en-IN";
  const logoUrl = toAbsoluteUrl(blogData.organizationLogo || "/logo/laptopex-logo.webp", siteUrl);
  const imageUrl = toAbsoluteUrl(blogData.image || logoUrl, siteUrl);
  const socialLinks = Array.isArray(blogData.organizationSocialLinks)
    ? blogData.organizationSocialLinks.map((item) => normalizeText(item)).filter(Boolean)
    : pickSocialLinks(blogData.socialLinks);

  const comments = Array.isArray(blogData.comments)
    ? blogData.comments
        .map((item) => ({
          author: normalizeText(item?.author),
          text: sanitizePlainText(item?.comment || item?.text),
          datePublished: toDateString(item?.date || item?.datePublished),
        }))
        .filter((item) => item.author && item.text && item.datePublished)
    : [];

  const wordCount = Number(blogData.wordCount) || countWordsFromHtml(blogData.content || "");

  const organizationId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;
  const webpageId = `${blogUrl}#webpage`;
  const breadcrumbId = `${blogUrl}#breadcrumb`;
  const authorId = `${blogUrl}#author`;
  const imageId = `${blogUrl}#primaryimage`;
  const blogPostingId = `${blogUrl}#blogposting`;

  const graph = [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: normalizeText(blogData.organizationName) || "LaptopEx",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        "@id": `${organizationId}-logo`,
        url: logoUrl,
      },
      sameAs: socialLinks,
    },
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: siteUrl,
      name: normalizeText(blogData.websiteName) || "LaptopEx",
      publisher: {
        "@id": organizationId,
      },
      inLanguage: language,
    },
    {
      "@type": "WebPage",
      "@id": webpageId,
      url: blogUrl,
      name: title,
      description,
      isPartOf: {
        "@id": websiteId,
      },
      breadcrumb: {
        "@id": breadcrumbId,
      },
      primaryImageOfPage: {
        "@id": imageId,
      },
      inLanguage: language,
    },
    {
      "@type": "BreadcrumbList",
      "@id": breadcrumbId,
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: siteUrl,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Blog",
          item: blogListUrl,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: title,
          item: blogUrl,
        },
      ],
    },
    {
      "@type": "Person",
      "@id": authorId,
      name: authorName,
      url: authorUrl,
    },
    {
      "@type": "ImageObject",
      "@id": imageId,
      url: imageUrl,
      contentUrl: imageUrl,
      caption: title,
    },
  ];

  const blogPosting = {
    "@type": "BlogPosting",
    "@id": blogPostingId,
    mainEntityOfPage: {
      "@id": webpageId,
    },
    headline: title,
    name: title,
    description,
    image: {
      "@id": imageId,
    },
    author: {
      "@id": authorId,
    },
    publisher: {
      "@id": organizationId,
    },
    datePublished: publishDate || undefined,
    dateModified: modifiedDate || publishDate || undefined,
    articleSection: categories.length > 0 ? categories : undefined,
    keywords: keywords.length > 0 ? keywords : undefined,
    wordCount: wordCount > 0 ? wordCount : undefined,
    inLanguage: language,
    isAccessibleForFree: true,
    url: blogUrl,
  };

  if (comments.length > 0) {
    blogPosting.commentCount = comments.length;
    blogPosting.comment = comments.map((item, index) => ({
      "@id": `${blogUrl}#comment-${index + 1}`,
    }));

    comments.forEach((item, index) => {
      graph.push({
        "@type": "Comment",
        "@id": `${blogUrl}#comment-${index + 1}`,
        author: {
          "@type": "Person",
          name: item.author,
        },
        datePublished: item.datePublished,
        text: item.text,
      });
    });
  }

  graph.push(blogPosting);

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
