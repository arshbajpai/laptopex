# LaptopEx Speed Audit Root-Cause Report

Date: 2026-07-02
Scope: product page mobile TBT/LCP, homepage mobile TBT, city page CLS, image optimization, category-page comparison.

No implementation files were changed for this audit. Evidence used:
- Existing production `.next/app-build-manifest.json` and static chunk sizes.
- Code review of route files and child components.
- Live HTML/image URL sampling for two product pages and two city pages.

Note on bundle analyzer:
- `@next/bundle-analyzer` is not installed in `apps/frontend` (`npm ls @next/bundle-analyzer --depth=0` returns empty).
- I did not add it or run a rebuild because this app's `.next` directory is used by the live PM2 process.
- The bundle comparison below uses the existing Next production build manifest instead of a full module-level analyzer.

## Executive Summary

The biggest root cause is not general site slowness. It is page-specific client hydration and mobile main-thread work.

Priority order:
1. Product page: `components/public/ProductPage.jsx` is one large `"use client"` island, and it eagerly includes reviews and video-call modal logic. This is the strongest reason product mobile TBT is much worse than category pages.
2. Homepage: global client code plus delayed/lazy client home sections create repeated hydration, API fetches, and event listeners after load.
3. City page CLS: delayed sections are inserted after load without reserved space, and some city image containers do not reserve a stable aspect-ratio.
4. Images: product detail images are mostly served unoptimized from object storage, including heavy PNGs. Category/home dataset cards are structurally better because they use stable boxes and, in some places, Next image optimization.

## Route Bundle Comparison

From `.next/app-build-manifest.json`:

| Route | Total route assets | Main route chunk | Notes |
|---|---:|---:|---|
| `/product/[slug]/page` | 566.9 KiB | 84.8 KiB | Worst route-specific JS. Loads full product UI, reviews, modal code. |
| `/[slug]/page` category/city/cms resolver | 528.7 KiB | 24.0 KiB | Shared route resolver, but category UI is mostly server-rendered. |
| `/page` homepage | 509.3 KiB | 8.6 KiB | Most homepage work comes from shared/client chunks and lazy client sections. |
| `/city/[slug]/page` | 508.3 KiB | 7.7 KiB | City route chunk small, but templates pull deferred client sections. |
| `/store/page` | 460.0 KiB | 6.6 KiB | Lighter listing route. |
| `/product-category/[slug]/page` | 294.6 KiB | 0.2 KiB | This is only a redirect helper, not the real category listing baseline. |

Important interpretation:
- Product route adds only about 38 KiB over `/[slug]` in total assets, but its own page chunk is 3.6x larger than `/[slug]`.
- The larger issue is hydration/execution: category cards render server-side and hydrate only a small mobile filter drawer; product detail hydrates nearly the whole page.

## Findings: Product Page Mobile TBT

### P1. Whole product detail page is a large client component

File/component:
- `components/public/ProductPage.jsx:1`
- `components/public/ProductPage.jsx:978`
- `components/public/ProductPage.jsx:1053-1118`
- `components/public/ProductPage.jsx:1814-1835`

Evidence:
- `ProductPage.jsx` is `"use client"` and is 1,872 lines.
- It owns image gallery, lightbox, variation selection, quantity, add-to-cart, buy-now, sticky gallery behavior, review navigation, JSON-LD mutation, related products, and modal state.
- Even static sections like USP text, product highlights, detailed description, specs, and related product cards are inside the same client island.

Estimated impact: High

Risk to fix: Medium

Reason:
- Splitting this into server-rendered static content plus smaller client islands should reduce hydration and TBT materially on mobile.
- Risk is medium because product purchase behavior, selected variants, cart payloads, and schema updates need careful regression testing.

Suggested fix direction:
- Keep product description/spec/highlights/related products as server components.
- Create separate client islands for:
  - image gallery/lightbox,
  - variation/quantity/cart actions,
  - review actions,
  - video-call trigger/modal.

### P2. Reviews widget loads and fetches immediately, even though it is below the fold

File/component:
- `components/public/ProductPage.jsx:1814-1818`
- `components/public/ProductReviewsSection.jsx:1`
- `components/public/ProductReviewsSection.jsx:255-324`
- `components/public/ProductReviewsSection.jsx:390-393`

Evidence:
- `ProductReviewsSection.jsx` is `"use client"` and 759 lines.
- On mount it fetches form configuration (`fetchFormConfiguration`) and reviews (`/api/reviews?...`) immediately.
- It has many states for sort, filters, form inputs, upload previews, gallery, lightbox, submit states, and pagination.
- The section is rendered near the bottom of the product page, but it still hydrates and fetches during initial page load.

Estimated impact: High

Risk to fix: Low to Medium

Reason:
- Lazy-loading this below fold with an IntersectionObserver or dynamic import can reduce initial product TBT without changing above-the-fold UI.
- Risk is mostly around SEO/user expectations if reviews must be crawlable. A good compromise is SSR summary/recent reviews and lazy-load the full form/filter UI.

Suggested fix direction:
- Server-render review summary and first few approved reviews.
- Lazy-load interactive review form, media lightbox, filters, and upload UI only when the reviews area approaches viewport.

### P3. Product video-call modal is bundled and fetches config before it is opened

File/component:
- `components/public/ProductPage.jsx:10`
- `components/public/ProductPage.jsx:1831-1835`
- `components/public/product/ProductVideoCallModal.jsx:1`
- `components/public/product/ProductVideoCallModal.jsx:48-81`

Evidence:
- `ProductVideoCallModal.jsx` is `"use client"` and 388 lines.
- It is always imported by `ProductPage`.
- It returns `null` when closed, but its component still mounts and its first `useEffect` fetches video-call form config on page load.

Estimated impact: Medium to High

Risk to fix: Low

Suggested fix direction:
- Dynamically import the modal only after the user clicks "Schedule Video Call".
- Fetch form config only when `open === true`.

### P4. Product images are unoptimized on product detail

File/component:
- `components/public/ProductPage.jsx:1367-1372`
- `components/public/ProductPage.jsx:1417-1422`
- `components/public/ProductPage.jsx:915-920`
- `components/public/ProductPage.jsx:1849-1854`

Evidence:
- Main product image, thumbnails, lightbox image, and related product images use `unoptimized`.
- The main product image has fixed `width={860}` and `height={860}`, but no `sizes` and no `priority`.
- Live sampled product page image sizes include heavy original PNGs:
  - `2025/05/1-1.png`: 418.6 KiB
  - `2025/05/3-1.png`: 244.6 KiB
  - `2025/05/2-1.png`: 242.5 KiB

Estimated impact: High for LCP, Medium for bandwidth, Low for TBT

Risk to fix: Medium

Reason:
- Switching product images to optimized Next images can improve LCP and mobile bandwidth.
- Risk is medium because remote object-store configuration and image quality expectations need verification.

Suggested fix direction:
- Use `canUseNextImageOptimization()` like home dataset sections do.
- Add `sizes` for main product image and thumbnails.
- Add `priority` only to the above-the-fold main product image.
- Convert heavy PNG product photos to WebP/AVIF in the media pipeline.

### P5. Client-side JSON-LD mutation runs on product mount

File/component:
- `components/public/ProductPage.jsx:299`
- `components/public/ProductPage.jsx:1178-1190`

Evidence:
- Product page mutates a head JSON-LD script client-side when selected variant changes.
- Initial structured data is already generated server-side in `app/product/[slug]/page.js:559-576`.

Estimated impact: Low to Medium

Risk to fix: Medium

Suggested fix direction:
- Keep initial schema server-side.
- Only update dynamic variant schema after actual variant interaction, not on initial mount.

### P6. Product page is forced dynamic and uses no-store fetch

File/component:
- `app/product/[slug]/page.js:13`
- `app/product/[slug]/page.js:29-32`

Evidence:
- `export const dynamic = "force-dynamic"`.
- Product fetch uses `cache: "no-store"`.

Estimated impact: Medium for TTFB/LCP, Low for TBT

Risk to fix: Medium

Suggested fix direction:
- If product inventory can tolerate short caching, use tagged revalidation or short TTL.
- Keep price/stock dynamic only where needed.

## Findings: Homepage Mobile TBT

### H1. Global layout mounts several client systems on every public page

File/component:
- `app/layout.tsx:7-12`
- `app/layout.tsx:177-193`
- `components/public/layout/WebsiteHeader.jsx:1`
- `components/public/popup/LeadCapturePopup.jsx:1`
- `components/public/layout/FloatingLeadActions.jsx:1`
- `components/public/whatsapp/WhatsAppLeadClient.jsx:1`
- `components/public/layout/PublicTrackingClientShell.jsx:1`

Evidence:
- Header is a client component with scroll listener, cart sync, header settings fetch, customer fetch, location cookie bootstrap, favicon mutation, and account/auth handling.
- Lead popup is mounted on all public pages and fetches popup settings plus form configuration.
- WhatsApp tracking and floating lead actions attach global click/observer logic.
- Visitor tracking is deferred but still attaches scroll/click/cart listeners.

Estimated impact: High for homepage TBT, also affects all pages

Risk to fix: Medium

Suggested fix direction:
- Convert header data/rendering to a server component, with tiny client islands for mobile menu, cart count, and account menu.
- Mount `LeadCapturePopup` only after eligibility is known and preferably after idle.
- Keep global tracking, but delay non-critical listeners until after first idle period.

### H2. Homepage has multiple delayed client product sections that fetch after mount

File/component:
- `components/public/home/StaticHomeContent.jsx:79-109`
- `components/public/home/StaticHomeContent.jsx:115-145`
- `components/public/home/LazyProductDataSetGridSection.jsx:1-13`
- `components/public/home/ProductDataSetGridSectionClient.jsx:1`
- `components/public/home/ProductDataSetGridSectionClient.jsx:260-355`

Evidence:
- Premium product sections are rendered through `DeferredClientMount`, then dynamically import a client grid.
- `ProductDataSetGridSectionClient` fetches `/api/product-datasets/...` and sometimes `/api/products?...` on the client.
- These sections could be server-rendered like the first product dataset section.

Estimated impact: Medium to High

Risk to fix: Low to Medium

Suggested fix direction:
- Server-render all homepage product dataset sections.
- Keep only admin inline controls or hover-only behavior as small client islands.

### H3. Homepage/city form and carousel components add extra hydration

File/component:
- `components/public/common/QuoteLeadForm.jsx:1`
- `components/public/common/QuoteLeadForm.jsx:72-101`
- `components/public/home/GoogleReviewsCarouselClient.jsx:1`
- `components/public/home/GoogleReviewsCarouselClient.jsx:326-347`

Evidence:
- Quote forms fetch config on mount.
- Google reviews carousel reads viewport width and attaches resize listener.

Estimated impact: Medium

Risk to fix: Low

Suggested fix direction:
- Server-render form config where possible.
- Use CSS responsive grid/scroll-snap for reviews instead of JS viewport state.

### H4. Third-party tracking can still load after interaction/timeout

File/component:
- `app/layout.tsx:128`
- `app/layout.tsx:182-186`
- `utils/seoIntegrations.js:469-563`

Evidence:
- GTM/gtag/custom scripts are injected by `buildTrackingBootstrapScript`.
- jQuery can be loaded for migrated GTM compatibility (`utils/seoIntegrations.js:511-528`).
- The bootstrap is deferred until load/interaction/idle, not eager, which is good. But on mobile, early interaction can still trigger extra main-thread work while the page is settling.

Estimated impact: Medium

Risk to fix: Medium

Suggested fix direction:
- Keep third-party scripts behind consent/idle where possible.
- Avoid jQuery compatibility unless a configured custom script actually needs it.
- Audit current SEO integration settings in admin to see what is enabled in production.

## Findings: City Page CLS

### C1. Deferred city sections can insert content after load without reserved space

File/component:
- `components/public/city/templates/CitySalesTemplate.jsx:103-168`
- `components/public/city/templates/CitySalesTemplateV2.jsx:108-113`
- `components/public/layout/DeferredClientMount.jsx:215-235`

Evidence:
- City template defers product sections, happy customers, and Google reviews.
- `DeferredClientMount` returns `null` until after load plus delay.
- When the deferred component finally mounts, it inserts full sections into the document and can push content down.

Estimated impact: High for CLS

Risk to fix: Low to Medium

Suggested fix direction:
- Reserve vertical space with placeholders/skeletons for deferred sections.
- Or server-render the section shell and lazy-load only interactive child controls.

### C2. City quote image container does not reserve a stable aspect-ratio

File/component:
- `components/public/city/CityQuoteFormSection.jsx:326-336`
- `components/public/city/inline/CityInlineEditors.jsx:459-468`

Evidence:
- The quote image wrapper has no explicit aspect-ratio/min-height.
- The image is `className="h-full w-full object-cover"` inside a grid column. Before the image resolves, the container can collapse or resize.

Estimated impact: Medium to High

Risk to fix: Low

Suggested fix direction:
- Add a stable aspect ratio or min-height to the wrapper, for example `aspect-[4/3]` or responsive min heights.

### C3. Generic city image helper uses one default intrinsic ratio for many image types

File/component:
- `components/public/city/inline/CityInlineEditors.jsx:459-468`
- Used by `CityHeroBannerSection`, `CityTopDealsSection`, `CityBrandRowsSection`, `CityQuoteFormSection`.

Evidence:
- `CityInlineEditableImage` always sets `width={1200}` and `height={800}` unless CSS constrains it.
- This 3:2 intrinsic ratio is not correct for every city image type: square brand logos, wide banners, and tall product/hero images.

Estimated impact: Medium

Risk to fix: Medium

Suggested fix direction:
- Allow width/height or aspect-ratio props per usage.
- For fixed logo/card images, reserve exact CSS dimensions.
- For hero/quote images, pass correct `sizes`, `priority` where applicable, and a stable wrapper ratio.

## Image Optimization Findings

### Current image behavior

Product detail:
- Main/detail images use `next/image` but with `unoptimized`, so original JPG/PNG/WebP files are delivered.
- No `sizes` or `priority` on the main product image.

Category listing:
- Product cards use fixed image containers and `sizes`, but still set `unoptimized`.
- Layout is stable even if bandwidth is not optimal.

Home/city dataset sections:
- `ProductDataSetGridSection` and `ProductDataSetGridSectionClient` use `canUseNextImageOptimization()` and `sizes`, so they can use Next optimization for supported remote images.

City inline images:
- `CityInlineEditableImage` only optimizes if `optimizeImage` is passed.
- Many city usages do not pass `optimizeImage`, so remote images can remain unoptimized.

Next config:
- `next.config.mjs` has remote patterns for `in-maa-1.linodeobjects.com` and `cdn.laptopex.com`.
- No explicit `images.formats` is configured. Next default is WebP; AVIF is not explicitly enabled.

### Heaviest sampled product/city images

Sample pages:
- `/product/refurbished-dell-latitude-e7490-i7`
- `/product/refurbished-dell-latitude-5420-i7`
- `/second-hand-laptop-in-gurgaon`
- `/second-hand-laptop-in-amravati`

| Size | Format | URL / asset |
|---:|---|---|
| 418.6 KiB | PNG | `.../uploads/2025/05/1-1.png` |
| 244.6 KiB | PNG | `.../uploads/2025/05/3-1.png` |
| 242.5 KiB | PNG | `.../uploads/2025/05/2-1.png` |
| 124.5 KiB | PNG via Next image | `/_next/image?.../uploads/2025/05/1-1.png&w=3840&q=75` |
| 120.0 KiB | WebP | `.../uploads/2024/03/laptopex-banner.webp` |
| 117.7 KiB | WebP | `/images/product-badges/3-year-warranty.webp` |
| 101.8 KiB | PNG | `.../uploads/2025/05/5-1.png` |
| 100.4 KiB | PNG | `.../uploads/2025/05/4-1.png` |
| 87.7 KiB | WebP | `/images/product-badges/imported-commercial-laptop.webp` |
| 77.5 KiB | PNG via Next image | `/_next/image?.../uploads/2025/05/2-1.png&w=3840&q=75` |

Image impact:
- Product detail LCP is likely hurt by original PNG/JPG delivery and lack of priority/sizes.
- City/category product cards can still waste bytes if the fallback `src` selects a large optimized URL, but browser `srcset` should usually choose smaller candidates when `sizes` is correct.

## Why Category Pages Score Better

Reference files:
- `app/[slug]/page.js:295-301`
- `components/public/CategoryPage.jsx:1`
- `components/public/CategoryPage.jsx:208-220`
- `components/public/CategoryPage.jsx:566-707`
- `components/public/category/MobileFilterDrawer.jsx:1-67`

Structural differences:
- Category listing is mostly a server component.
- Filters are standard GET forms; sorting/filtering does not require a big client-side state machine.
- Only `MobileFilterDrawer` is a notable category-specific client component, and it is 235 lines with two small effects.
- Product cards use stable fixed-height image boxes:
  - `components/public/CategoryPage.jsx:586-610`
- No eager reviews widget.
- No eager video-call modal.
- No product variation/cart state machine on initial render.
- Less client-side DOM mutation after hydration.

This explains why category pages can score high even when they share much of the global layout JS.

## Recommended Fix Priority

1. Product page split:
   - Convert static product sections to server components.
   - Keep gallery/variation/cart as small client islands.
   - Expected impact: High.
   - Risk: Medium.

2. Lazy-load product reviews and video-call modal:
   - Defer `ProductReviewsSection` below fold.
   - Dynamically import `ProductVideoCallModal` only on click.
   - Expected impact: High.
   - Risk: Low to Medium.

3. Product image optimization:
   - Remove unconditional `unoptimized` where remote patterns allow optimization.
   - Add `sizes` and `priority` for the main product image.
   - Convert heavy PNG product photos to WebP/AVIF.
   - Expected impact: High for LCP.
   - Risk: Medium.

4. Homepage product sections:
   - Server-render deferred product dataset sections.
   - Keep only admin inline controls/client-only controls hydrated.
   - Expected impact: Medium to High.
   - Risk: Low to Medium.

5. City CLS:
   - Reserve space for all deferred city sections.
   - Add aspect-ratio/min-height to quote/hero image wrappers.
   - Expected impact: High for CLS.
   - Risk: Low.

6. Global client shell:
   - Move header data/rendering server-side.
   - Delay popup/tracking/floating actions more aggressively.
   - Expected impact: Medium to High across all pages.
   - Risk: Medium.

## Verification Plan For Future Fixes

After fixes, verify:
- Product mobile Lighthouse/PageSpeed TBT drops below 300 ms.
- Product LCP stays below 2.5 s on mobile.
- City CLS drops below 0.05, ideally below 0.02.
- Category score remains stable.
- Product purchase flow:
  - variation selection,
  - add to cart,
  - buy now,
  - image gallery,
  - review form,
  - video-call form.

