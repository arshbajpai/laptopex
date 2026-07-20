# LaptopEx — Technical SEO Audit Report
**Date:** 2026-07-01  
**Scope:** WordPress → Next.js migration SEO investigation  
**Codebase:** `/var/www/laptopex/apps/frontend`

---

## Table of Contents
1. [Redirects](#1-redirects)
2. [Rendering Type per Route](#2-rendering-type-per-route)
3. [Meta Tags & SEO Config](#3-meta-tags--seo-config)
4. [Structured Data (Schema)](#4-structured-data-schema)
5. [Sitemap & Robots](#5-sitemap--robots)
6. [Images & Performance](#6-images--performance)
7. [Internal Linking](#7-internal-linking)
8. [URL Structure Comparison](#8-url-structure-comparison)

---

## 1. Redirects

### 1.1 next.config.mjs — Redirect Rules

**File:** `next.config.mjs`

```js
const nextConfig = {
  reactStrictMode: true,
  staticPageGenerationTimeout: 180,
  skipTrailingSlashRedirect: true,   // <-- Next.js built-in trailing slash redirect is DISABLED
  async rewrites() { ... }           // Only rewrites /api/admin/* to internal admin service
};
```

**Result: ZERO redirect rules defined in `next.config.mjs`.** Only a single rewrite exists (`/api/admin/:path*` → internal admin service). There is no static redirect array.

---

### 1.2 middleware.js — Dynamic DB-Managed Redirects

**File:** `middleware.js`

All redirects are stored in **MongoDB** (`Redirect` collection) and served dynamically via the API endpoint `/api/seo/resolve`. The middleware calls this endpoint on every page request (with a 20-second in-memory cache) and acts on the response.

**How it works:**
1. Every non-API, non-static-asset request hits `middleware.js`
2. Middleware calls `http://127.0.0.1:{PORT}/api/seo/resolve?path={pathname}&consume=1`
3. API reads from the `Redirect` MongoDB collection (60-second server-side cache)
4. If a match is found → fires the appropriate redirect
5. If no match → checks trailing slash rule → passes through

**Redirect types supported:**

| Type | Behavior |
|------|----------|
| `301` | Permanent redirect to `newUrl` |
| `302` | Temporary redirect to `newUrl` |
| `410` | Gone — rewrites to internal `/410` page (returns 410 status) |

**Built-in middleware redirect rules (hardcoded, not in DB):**

| Source | Destination | Type |
|--------|-------------|------|
| `/admin` or `/admin/*` | `https://www.admin.laptopex.com{path}` | 301 |
| Any URL without trailing slash (e.g., `/product/laptop`) | Same URL with trailing slash (`/product/laptop/`) | 301 |

---

### 1.3 Legacy WordPress URL Handling (Route-Level Redirects)

Two legacy route handlers exist in the App Router to partially handle WordPress URL patterns:

| Old URL Pattern (WordPress style) | Handler File | Action |
|-----------------------------------|-------------|--------|
| `/product-category/{slug}` | `app/product-category/[slug]/page.jsx` | Queries DB for matching category, then `redirect(`/${slug}`)` (301) |
| `/blogs/{slug}` | `app/blogs/[slug]/page.jsx` | `redirect(`/${slug}`)` immediately (301) |

**CATEGORY_ALIAS_MAP in `product-category/[slug]/page.jsx`:**
```js
const CATEGORY_ALIAS_MAP = {
  dell: "dell-second-hand-laptop",
  hp: "hp-second-hand-laptop",
  lenovo: "lenovo-second-hand-laptop",
};
```
Short brand slugs are expanded to the full category slug before lookup.

---

### 1.4 Critical Gap: No Centralized Redirect Map for WordPress URLs

**There is NO centralized redirect map file** (e.g., a `redirects.json` or CSV). All redirects beyond the two legacy routes above must be manually added through the admin panel, which writes to the MongoDB `Redirect` collection.

**What this means for the migration:**

| WordPress URL Pattern | Next.js URL | Redirect Status |
|----------------------|-------------|-----------------|
| `/product-category/{slug}/` | `/{slug}/` | ✅ Handled (route-level 301) |
| `/blog/{slug}/` or `/{slug}/` (blog posts) | `/{slug}/` | ✅ If same slug, same URL — no redirect needed |
| `/{product-slug}/` (WP product URLs) | `/product/{product-slug}/` | ❌ **NOT automatically handled — must be added to DB** |
| `/tag/{tag-slug}/` (WP tags) | `/tag/{tag-slug}/` (blog) or `/product-tag/{tag-slug}/` | ⚠️ Partial — depends on WP tag type |
| `/author/{slug}/` | `/author/{slug}/` | ✅ Same pattern |
| `/second-hand-laptop-in-{city}/` | `/{city-page-slug}/` | ✅ Same slug if WP used same URL |
| `/wp-content/uploads/*` | N/A (media served from CDN) | ❌ Not handled |

**Action required:** Export all WordPress product URLs and add corresponding 301 redirects to the MongoDB collection via the admin panel, mapping `/old-product-slug/` → `/product/new-product-slug/`.

---

## 2. Rendering Type per Route

### Summary Table

| Route | File | Rendering Mode | Notes |
|-------|------|----------------|-------|
| `/` (Home) | `app/page.tsx` | **SSG** (`force-static`) | Cached with `unstable_cache` + cache tags |
| `/product/[slug]` | `app/product/[slug]/page.js` | **SSR** (`force-dynamic`) | Fetches live inventory/price per request |
| `/[slug]` (categories) | `app/[slug]/page.js` | **SSG** (`generateStaticParams`) | Pre-built at build time for all category slugs |
| `/[slug]` (blogs) | `app/[slug]/page.js` | **SSG** (`generateStaticParams`) | Pre-built at build time for all blog slugs |
| `/[slug]` (city pages) | `app/[slug]/page.js` | **SSG** (`generateStaticParams`) | Pre-built at build time for all city slugs |
| `/[slug]` (CMS pages) | `app/[slug]/page.js` | **SSG** (`generateStaticParams`) | Pre-built at build time |
| `/city/[slug]` | `app/city/[slug]/page.js` | **SSG** (`force-static` + `generateStaticParams`) | Duplicate route for city pages |
| `/second-hand-laptop-in-gurgaon` | `app/second-hand-laptop-in-gurgaon/page.jsx` | **SSG** (`force-static`) | Hardcoded dedicated page |
| `/second-hand-laptop-in-amravati` | `app/second-hand-laptop-in-amravati/page.jsx` | **SSG** (`force-static`) | Hardcoded dedicated page |
| `/blogs` | `app/blogs/page.jsx` | **SSR** (no `dynamic`, uses `searchParams`) | Blog listing with category filter |
| `/blogs/[slug]` | `app/blogs/[slug]/page.jsx` | **SSR** (`force-dynamic`) | Legacy route — immediately 301 redirects |
| `/product-category/[slug]` | `app/product-category/[slug]/page.jsx` | **SSR** (`force-dynamic`) | Legacy route — immediately 301 redirects |
| `/product-tag/[slug]` | `app/product-tag/[slug]/page.jsx` | **SSR** (`force-dynamic`) | Product tag listing |
| `/tag/[slug]` | `app/tag/[slug]/page.jsx` | **SSR** (`force-dynamic`) | Blog tag listing |
| `/author/[slug]` | `app/author/[slug]/page.jsx` | **SSR** (`force-dynamic`) | Author page |
| `/store` | `app/store/page.jsx` | **SSR** (no `dynamic`, uses `searchParams`) | All products listing |
| `/aboutus` | `app/aboutus/page.jsx` | **SSG** (`force-static`) | Static About page |
| `/contact` | `app/contact/page.jsx` | **SSG** (`force-static`) | Static Contact page |
| `/warranty` | `app/warranty/page.jsx` | **SSG** (no explicit dynamic, no searchParams) | Static |
| `/reviews` | `app/reviews/page.jsx` | **SSR** (`force-dynamic`) | Fetches live Google reviews |
| `/corporates` | `app/corporates/page.jsx` | **SSR** (`force-dynamic`) | Corporate enquiry page |
| `/search` | `app/search/page.jsx` | **SSR** (`force-dynamic`) | Search results |
| `/cart` | `app/cart/page.jsx` | **SSR** (`force-dynamic`) | Redirects to checkout |
| `/checkout` | `app/checkout/page.jsx` | **SSR** (`force-dynamic`) | Checkout (not indexed) |
| `/my-account` | `app/my-account/page.jsx` | **SSR** (`force-dynamic`) | Account (not indexed) |
| `/my-orders` | `app/my-orders/page.jsx` | **SSR** (`force-dynamic`) | Orders (not indexed) |
| `/customer-dashboard` | `app/customer-dashboard/page.jsx` | **SSR** (`force-dynamic`) | Dashboard (not indexed) |
| `/reset-password` | `app/reset-password/page.jsx` | **SSR** (`force-dynamic`) | Password reset (not indexed) |
| `/thank-you` | `app/thank-you/page.jsx` | **SSR** (no explicit, uses `fetchFromApi`) | Order confirmation |
| `/410-gone` | `app/410-gone/page.jsx` | — | 410 Gone page |

### CSR (Client-Side Rendering) Risk Assessment

**None of the indexable pages are pure CSR.** The following components have `"use client"` but are wrapped inside Server Components that pre-render the HTML shell:

| Client Component | Used In | SEO Risk |
|-----------------|---------|----------|
| `ProductPage.jsx` | `/product/[slug]/page.js` (Server Component passes all data as props) | **Low** — initial HTML is server-rendered |
| `CartPageClient.jsx` | `/checkout/page.jsx` | **None** — cart/checkout not indexed |
| `CustomerDashboardClient.jsx` | `/customer-dashboard/page.jsx` | **None** — account pages not indexed |
| `MyAccountClient.jsx` | `/my-account/page.jsx` | **None** — not indexed |
| `MyOrdersClient.jsx` | `/my-orders/page.jsx` | **None** — not indexed |
| `ProductDataSetGridSectionClient.jsx` | Home page, uses client-side data load | **Medium** — secondary product grids may not be in initial HTML |
| `HomeFaqAccordionClient.jsx` | Home page | **Low** — FAQ data passed as props from server |
| `GoogleReviewsSectionClient.jsx` | Home page | **Low** — decorative, not critical content |

**Highlighted risk — `/product/[slug]` is `force-dynamic` (SSR):**  
Product pages fetch live data on every request. This means Google must wait for the server to respond each crawl. If the site is slow or the MongoDB query is delayed, Googlebot may time out or crawl less frequently. Consider ISR (`revalidate = 300`) for product pages where real-time pricing is not critical.

---

## 3. Meta Tags & SEO Config

### 3.1 Global Defaults

**File:** `config/seo-defaults.js`

```js
DEFAULT_GLOBAL_META_TITLE = "Certified Refurbished Laptop Provider in India | 3 Year Warranty – LaptopEx"
DEFAULT_GLOBAL_META_DESCRIPTION = "Certified refurbished Dell, HP and Lenovo laptops with 3 year warranty ✔ 20 Days Return/Replacement ✔ Pay after satisfaction ✔"
DEFAULT_GLOBAL_OG_IMAGE = "https://in-maa-1.linodeobjects.com/.../second-hand-laptop-mobile.webp"
```

These hardcoded defaults are overridden by values stored in MongoDB (`SeoSettings` collection), which are editable via the admin panel.

### 3.2 Per-Page Meta Title & Description Logic

**Utility:** `utils/globalSeo.js` → `buildMetadataWithGlobalSeo()`

Resolution order (first non-empty value wins):
```
page-specific seo.metaTitle (from DB)
  → page-level fallbackTitle (hardcoded in each page file)
    → globalDefaults.defaultMetaTitle (from SeoSettings DB or config/seo-defaults.js)
```

Same pattern for `description`. All page types use this utility:

| Page Type | Fallback Title Source |
|-----------|----------------------|
| Home | `"Second Hand Laptop, Buy Refurbished Laptops, 3 Year Warranty"` (hardcoded) |
| Product | `product.title` from DB |
| Category | `category.name` from DB |
| Blog post | `blog.title` from DB |
| City page | `cityPage.cityName` from DB |
| Blog listing | `"Blogs | LaptopEx"` (hardcoded) |
| Product-tag | `{tagName} Laptops | LaptopEx` (generated from slug) |
| Blog-tag | `{tagName} Blogs | LaptopEx` (generated from slug) |
| Author | `{authorName} | LaptopEx Author` (generated from slug) |
| Store | `"Store | LaptopEx"` (hardcoded) |
| About, Contact, Warranty | Hardcoded fallbacks in each page file |

### 3.3 Canonical Tag Logic

**File:** `utils/seo.js` → `resolveCanonicalUrl()`

- If `seo.canonical` is set in DB → uses that (cleaned, normalized to trailing slash)
- Otherwise → auto-generates: `{SITE_URL}/{pathname}/` (always adds trailing slash)
- Result: **self-referencing canonical** with trailing slash on every page
- Example: `/product/dell-laptop-8gb/` → canonical = `https://www.laptopex.com/product/dell-laptop-8gb/`

Canonical is passed to Next.js `Metadata` via:
```js
alternates: {
  canonical: resolveCanonicalUrl({ canonical: seo?.canonical, pathname })
}
```

### 3.4 Open Graph & Twitter Card Tags

**Generated by:** `buildMetadataWithGlobalSeo()`

| Tag | Source | Dynamic? |
|-----|--------|----------|
| `og:title` | `seo.ogTitle` → page title → global default | ✅ Yes |
| `og:description` | `seo.ogDescription` → page description → global default | ✅ Yes |
| `og:image` | `seo.ogImage` → `fallbackOgImage` → global default | ✅ Yes |
| `og:url` | canonical URL | ✅ Yes |
| `og:type` | Always `"website"` | ❌ Static — product pages should ideally be `"product"` |
| `twitter:card` | **NOT EXPLICITLY SET** | ❌ Missing |
| `twitter:title` | Not set — relies on OG fallback | ⚠️ Implicit only |

**Issue:** No `twitter:` metadata object is set. Twitter/X will fall back to OG tags, but explicit `twitter:card: "summary_large_image"` is recommended best practice and sometimes required for rich preview display.

### 3.5 Robots Meta

Controlled via `seo.index` field per page:
- `seo.index === false` → `{index: false, follow: false}`
- Default → `{index: true, follow: true}`

Set via `buildMetadataWithGlobalSeo()`. No per-page `nofollow` without `noindex` option.

### 3.6 Root Layout Metadata

**File:** `app/layout.tsx` → `generateMetadata()`

Provides a global baseline for all pages (title, description, OG, favicon). Per-page `generateMetadata()` calls override these. The root metadata uses the same `getGlobalSeoDefaults()` so it reflects DB settings.

---

## 4. Structured Data (Schema)

### 4.1 Schema Implementation Per Page Type

| Page | Schema Types Present | Source File |
|------|---------------------|-------------|
| **Home** | Organization, WebSite (with SearchAction), WebPage, LocalBusiness (3 entries), FAQPage, ItemList (3 sections), Review (up to 4), BreadcrumbList | `app/page.tsx` — `buildHomeSchemaGraph()` |
| **Product** | ProductGroup + Product (per variant), BreadcrumbList, WebPage, Organization, Review (up to 5) | `app/product/[slug]/page.js` — `buildProductStructuredDataGraph()` |
| **Category** | CollectionPage, ItemList, BreadcrumbList, Organization, WebSite | `utils/listingStructuredData.js` — `generateCategorySchema()` |
| **Store** | Same as Category | `utils/listingStructuredData.js` — `generateStoreSchema()` |
| **Blog post** | BlogPosting, BreadcrumbList | `utils/blogStructuredData.js` — `generateBlogSchema()` |
| **City page** | LocalBusiness, BreadcrumbList, FAQPage (if present), WebPage | `utils/cityStructuredData.js` — `buildCityPageStructuredDataGraph()` |
| **Author page** | Person | `utils/secondaryPageStructuredData.js` — `generateAuthorSchema()` |
| **Legal/Policy pages** | WebPage (policy type) | `utils/PolicySchema.js` — `generatePolicySchema()` |
| **About page** | Organization, WebPage, LocalBusiness | `utils/aboutStructuredData.js` |
| **Thank You** | Order/action schema | `utils/secondaryPageStructuredData.js` — `generateThankYouSchema()` |
| **Reviews page** | ❌ **No schema** | — |
| **Product-tag** | ❌ **No schema** | — |
| **Blog-tag** | ❌ **No schema** | — |
| **Corporates** | Unknown (not confirmed) | — |
| **Contact** | Unknown (likely ContactPage) | — |
| **Warranty** | ❌ No schema found | — |
| **Search** | ❌ No schema | — |

### 4.2 Schema Gaps (Missing / Recommended)

| Schema Type | Status | Where Needed |
|-------------|--------|-------------|
| `Product` | ✅ Present (as `ProductGroup` + `Product` variants) | Product pages |
| `Organization` | ✅ Present | Home, Product |
| `BreadcrumbList` | ✅ Present (JSON-LD only) | Home, Product, Category, Blog, City |
| `FAQPage` | ✅ Present | Home, City pages |
| `Article` / `BlogPosting` | ✅ Present | Blog posts |
| `Review` / `AggregateRating` | ✅ Present | Home (Google reviews), Product |
| `LocalBusiness` | ✅ Present | Home (3 locations), City pages, About |
| `WebSite` with `SearchAction` | ✅ Present | Home only |
| `ItemList` | ✅ Present | Home, Category, Store |
| `Person` | ✅ Present | Author pages |
| `WebPage` | ✅ Present | Most pages |
| `twitter:card` | ❌ **Missing** | All pages |
| `CollectionPage` for `/reviews` | ❌ **Missing** | Reviews page |
| Schema for `/product-tag/` pages | ❌ **Missing** | Product tag pages |
| Schema for `/tag/` (blog tag) pages | ❌ **Missing** | Blog tag pages |
| Schema for `/warranty/` | ❌ **Missing** | Warranty page |
| Schema for `/corporates/` | ❓ **Unconfirmed** | Corporates page |

### 4.3 Product Schema Detail

The product schema uses `ProductGroup` (parent) + `Product` (per variant), which is the recommended pattern for products with variants:

```json
{
  "@type": "ProductGroup",
  "variesBy": ["https://schema.org/memory", "https://schema.org/storageCapacity"],
  "hasVariant": [ ...Product schemas per RAM/Storage variant... ],
  "itemCondition": "https://schema.org/RefurbishedCondition",
  "aggregateRating": { ... },  // only if reviews exist
  "review": [ ...up to 5 reviews... ]
}
```

AggregateRating is only added when `reviewCount > 0 && averageRating > 0`, which is correct.

---

## 5. Sitemap & Robots

### 5.1 robots.txt

**Route:** `app/robots.txt/route.js` (dynamic)  
**Content:** Fetched from MongoDB (`SeoSettings.robotsContent` field).  
**Default fallback** (when DB is empty or on error):

```
User-agent: *
Allow: /
Sitemap: https://www.laptopex.com/sitemap_index.xml
```

The robots.txt is **fully customizable via admin panel**. The current deployed content depends on what's saved in the DB. To check the live content: `curl https://www.laptopex.com/robots.txt`

**Potential issue:** If the DB has custom content that blocks important crawl paths, or if the DB is unreachable, it falls back to the default (permissive). Verify the live robots.txt against what Googlebot is seeing in Google Search Console.

### 5.2 Sitemap Generation

**Primary Sitemap:** `app/sitemap_index.xml/route.js` (dynamic, generated on every request via `force-dynamic`)  
**Note:** `sitemap.xml` → 301 permanent redirect to `sitemap_index.xml`.

**What IS included in the sitemap:**

| URL Type | Pattern | Source |
|----------|---------|--------|
| Products | `/product/{slug}/` | `Product` collection (`isDeleted: false, isActive: true`) |
| Categories | `/{slug}/` | `Category` collection (`isActive: true`) |
| Blog posts | `/{slug}/` | `Blog` collection (`isActive: true, publishedAt <= now`) |
| Blog tags | `/tag/{slug}/` | Extracted from `blog.tagSlugs` |
| Product tags | `/product-tag/{slug}/` | Extracted from `product.tagSlugs` |
| City pages | `/{slug}/` | `CityPage` collection (`status: "public"`) |
| CMS pages | `/{slug}/` | `Page` collection (non-home pages) |
| Default static pages | `/{slug}/` | `getDefaultStaticPageSummaries()` (from `config/static-pages-config.js`) |

**What is NOT in the sitemap (potential issue):**

| Missing URL | Notes |
|-------------|-------|
| `/store/` | Main all-products page — NOT in sitemap |
| `/blogs/` | Blog listing page — NOT in sitemap |
| `/reviews/` | Reviews page — NOT in sitemap |
| `/corporates/` | Corporate page — NOT in sitemap |
| `/search/` | Correctly excluded (search pages should not be indexed) |
| `/cart/`, `/checkout/`, `/my-account/` | Correctly excluded |
| Image sitemap | No image sitemap generated |
| `lastmod` for tags | Tag entries have no `lastmod` date |

**Sitemap format issues:**
- No `<priority>` tags (Google ignores these now, so this is fine)
- No `<changefreq>` tags (Google ignores these too — OK)
- Entries sorted by most recently updated first ✅
- All URLs use trailing slash (consistent with canonical) ✅

**Recommendation:** Add `/store/` and `/blogs/` to the sitemap. These are important indexable pages and are currently missing.

---

## 6. Images & Performance

### 6.1 `next/image` vs `<img>` Tag Usage

**All public-facing image components use `next/image`:** ✅

Files confirmed using `next/image`:
- `components/public/CategoryPage.jsx`
- `components/public/ProductPage.jsx`
- `components/public/blog/BlogCard.jsx`
- `components/public/blog/BlogDetailRenderer.jsx`
- `components/public/blog/BlogHighlightsSection.jsx`
- `components/public/layout/WebsiteHeader.jsx`
- `components/public/layout/footer/FooterOfficeInfo.jsx`
- `components/public/home/ProductDataSetGridSection.jsx`
- `components/public/home/ProductDataSetGridSectionClient.jsx`
- `components/public/ProductReviewsSection.jsx`

**One exception found — raw `<img>` tag:**

```jsx
// File: components/public/cart/CartPageClient.jsx:694
<img src={item.image} alt={item.title} className="h-full w-full object-cover" />
```

This is in the **cart page**, which is not crawled/indexed, so this is low SEO risk. However, it won't benefit from Next.js image optimization (lazy loading, format conversion).

### 6.2 Image Alt Text

**Well-implemented in critical pages:**

| Component | Alt Text Implementation |
|-----------|------------------------|
| `ProductPage.jsx` | `alt={selectedImageAlt}` and `alt={product.title}` — dynamic from product data ✅ |
| `CategoryPage.jsx` | `alt={heroTitle}` and `alt={product.title}` — dynamic ✅ |
| `BlogCard.jsx` | Uses `next/image` with alt (confirm from full file) |
| `WebsiteHeader.jsx` | Logo uses `next/image` |

**Generic/weak alt text found:**

| File | Line | Alt Value | Issue |
|------|------|-----------|-------|
| `ProductReviewsSection.jsx` | 230, 606 | `"Review media"`, `"Customer media"` | Generic — not descriptive |
| `ProductReviewsSection.jsx` | 670 | `item.file.name` | Uses filename — could be `img001.jpg` type |
| `CartPageClient.jsx` | 694 | `item.title` | Uses product title ✅ (but `<img>` not `next/image`) |

### 6.3 Image CDN Configuration

**`next.config.mjs` allowed domains:**
```js
images: {
  remotePatterns: [
    { protocol: "https", hostname: "in-maa-1.linodeobjects.com" },
    { protocol: "https", hostname: "cdn.laptopex.com" }
  ]
}
```

Both CDN domains are configured. Images uploaded via admin will use one of these domains.

---

## 7. Internal Linking

### 7.1 Breadcrumb Implementation

**Breadcrumb schema (JSON-LD) is present** on the following pages:

| Page | Schema BreadcrumbList | Visual Breadcrumb UI |
|------|-----------------------|---------------------|
| Home | ✅ `[Home]` | ❌ None |
| Product | ✅ `[Home → Store → Brand → Product]` | ❌ None |
| Category | ✅ `[Home → Category Name]` | ❌ None |
| Blog post | ✅ `[Home → Blog → Post Title]` | ❌ None |
| City page | ✅ via `buildCityPageStructuredDataGraph` | ❌ None |
| Store | ✅ via `generateStoreSchema` | ❌ None |
| Author | ✅ `[Home → Author]` | ❌ None |
| Product-tag | ❌ No schema | ❌ None |
| Blog-tag | ❌ No schema | ❌ None |
| Reviews | ❌ No schema | ❌ None |

**Critical issue: No visual breadcrumb UI component exists anywhere in the codebase.**

Breadcrumbs are only in JSON-LD structured data, not rendered as visible HTML links. This means:
1. Users see no breadcrumb navigation on any page
2. Google sees the schema breadcrumbs but the visible page has no breadcrumb navigation
3. Google may still show breadcrumbs in SERPs from the JSON-LD, but visual breadcrumbs provide additional internal link equity

**Recommendation:** Add a visible breadcrumb `<nav>` component to Product, Category, Blog, and City pages using `aria-label="Breadcrumb"` and proper `<ol><li>` structure.

### 7.2 Category → Product Internal Linking

**File:** `components/public/CategoryPage.jsx`

- Category pages list products in a grid, each card linking to `/product/{slug}/` via `next/link`
- Pagination supported (12 products per page)
- Filter URLs use query strings: `?brand=dell&ram=16gb&page=2`
- Related products are shown on product detail pages

**Linking chain:**
```
Home → [product dataset sections] → /product/{slug}/
Home → /store → filter → /product/{slug}/
/{category-slug}/ → filter → /product/{slug}/
/blogs → /{blog-slug}/  (blog listing → blog detail)
/{blog-slug}/ → [related blogs?, author link] → /author/{slug}/
```

### 7.3 Header Navigation

**File:** `components/public/layout/WebsiteHeader.jsx` (uses `next/image` and presumably `next/link` for navigation).

The header provides site-wide navigation linking to major sections. Full nav structure would need a runtime audit to enumerate all links.

---

## 8. URL Structure Comparison

### 8.1 Current Next.js URL Patterns

Use this list to compare against `staging.laptopex.com` (old WordPress site).

#### Product Pages
```
/product/{product-slug}/

Examples:
/product/dell-latitude-5490-core-i5-8th-gen-8gb-256gb-ssd/
/product/lenovo-thinkpad-t470-core-i5-7th-gen-8gb-256gb/
```

#### Category Pages (Brand, Processor, Generation, etc.)
```
/{category-slug}/

Examples:
/dell-second-hand-laptop/
/hp-second-hand-laptop/
/lenovo-second-hand-laptop/
/core-i5-laptop/
/core-i7-laptop/
/8gb-laptop/
/16gb-laptop/
/256gb-ssd-laptop/
```

#### Blog Posts
```
/{blog-slug}/

Examples:
/best-refurbished-laptops-under-30000/
/how-to-choose-refurbished-laptop/
```
**Note:** Blog posts share the same top-level URL space as categories.

#### Blog Listing
```
/blogs/
/blogs/?category={category-slug}       (filter by blog category)
```

#### Blog Tags
```
/tag/{tag-slug}/

Examples:
/tag/dell-laptop/
/tag/refurbished-laptop/
```

#### Product Tags
```
/product-tag/{tag-slug}/

Examples:
/product-tag/core-i5/
/product-tag/8gb-ram/
```

#### Author Pages
```
/author/{author-slug}/

Examples:
/author/rahul-sharma/
/author/priya-gupta/
```

#### City / Location Pages
```
/{second-hand-laptop-in-{city}/

Examples:
/second-hand-laptop-in-delhi/
/second-hand-laptop-in-mumbai/
/second-hand-laptop-in-bangalore/
/second-hand-laptop-in-noida/
/second-hand-laptop-in-gurgaon/
/second-hand-laptop-in-hyderabad/
/second-hand-laptop-in-pune/
/second-hand-laptop-in-chennai/
/second-hand-laptop-in-kolkata/
[100+ city pages...]
```

Also accessible at `/city/{slug}/` (duplicate route — same content).

#### Static / Utility Pages
```
/store/              — All products listing
/aboutus/            — About page
/contact/            — Contact page
/reviews/            — Reviews page
/warranty/           — Warranty info
/corporates/         — Corporate enquiries
/search/             — Search results
/cart/               — Cart (not indexed)
/checkout/           — Checkout (not indexed)
/my-account/         — Account (not indexed)
/my-orders/          — Orders (not indexed)
/customer-dashboard/ — Dashboard (not indexed)
/thank-you/          — Order confirmation (not indexed)
/reset-password/     — Password reset (not indexed)
```

#### CMS / Legal Pages (dynamic slug)
```
/{slug}/

Examples:
/privacy-policy/
/terms-of-service/
/refund-policy/
/shipping-policy/
```

#### Legacy / Redirect Routes (not final destinations)
```
/product-category/{slug}/ → 301 → /{category-slug}/
/blogs/{slug}/            → 301 → /{blog-slug}/
/admin/*                  → 301 → https://www.admin.laptopex.com/*
```

---

## Summary of Key Issues to Fix

### Priority 1 — Critical (Direct SEO Impact)

| # | Issue | Fix |
|---|-------|-----|
| 1 | **Missing WordPress product URL redirects** — WordPress `/{product-slug}/` → Next.js `/product/{product-slug}/` redirects are NOT set up automatically | Export all WP product slugs, add 301 redirects via admin panel to MongoDB |
| 2 | **`/store/` and `/blogs/` missing from sitemap** | Add these URLs to `sitemap_index.xml/route.js` |
| 3 | **Product pages are SSR (`force-dynamic`)** — every Googlebot crawl hits the server live | Consider ISR with `revalidate = 300` (5 min) if real-time inventory isn't critical for crawl |
| 4 | **No visual breadcrumb navigation** — only JSON-LD schema, no `<nav>` on any page | Add visible HTML breadcrumb component on Product, Category, Blog, City pages |

### Priority 2 — Important (Best Practice)

| # | Issue | Fix |
|---|-------|-----|
| 5 | **Twitter card (`twitter:card`) missing** — relying on OG fallback only | Add `twitter: { card: "summary_large_image" }` to `buildMetadataWithGlobalSeo()` |
| 6 | **`og:type` is always `"website"`** — product pages should be `"product"` | Set dynamic `og:type` based on page type |
| 7 | **`/reviews/`, `/product-tag/`, `/tag/` pages have no schema** | Add appropriate JSON-LD schema to these pages |
| 8 | **`/city/[slug]/` and `/[slug]/` (city) are duplicate routes** — same city page served at two URLs | Either 301 redirect `/city/{slug}` → `/{slug}`, or canonicalize one to the other |

### Priority 3 — Minor / Polish

| # | Issue | Fix |
|---|-------|-----|
| 9 | Generic alt text in `ProductReviewsSection.jsx` | Use descriptive alt text: `"Customer review photo for {product.title}"` |
| 10 | `<img>` tag in `CartPageClient.jsx` (non-indexed) | Replace with `next/image` for consistency |
| 11 | No image sitemap | Add image sitemap with product/blog images for image search |
| 12 | Sitemap generated on every request (`force-dynamic`) | Cache sitemap with `revalidate = 3600` (1 hour) for performance |
