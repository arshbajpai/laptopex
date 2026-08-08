import { FOOTER_COLUMNS } from "@/config/website-static-content";

export const DEFAULT_FOOTER_SETTINGS = {
  logoUrl: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/laptopex-logo-white.webp",
  backgroundImage:
    "https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=75&w=1440&auto=format&fit=crop",
  officeBlocks: [
    {
      title: "Head Office",
      // Character-identical to the Noida store block and the Google listing.
      // NAP consistency is a direct local ranking factor — "UP" vs "Uttar
      // Pradesh" or a reordered line is enough to weaken the signal.
      address:
        "D-29, LaptopEx, Refurbished Laptops Provider., Office Number 1, Noida Sector 3, Noida, Uttar Pradesh 201301",
      // CID 8089547106213411144 = 0x7043d83b9ba3b948. Direct and stable, rather
      // than a share.google redirect wrapper.
      mapLink: "https://www.google.com/maps?cid=8089547106213411144",
    },
    {
      title: "Bangalore Office",
      address:
        "Basement, First Office, 78, 14th Main Rd, Sector 6, HSR Layout, Bengaluru, Karnataka 560102",
      // CID 14658254179882372264 = 0xcb6c94838b460ca8 — the same feature id the
      // previous maps/place profile URL carried for "LaptopEx- Bangalore Head
      // Office".
      mapLink: "https://www.google.com/maps?cid=14658254179882372264",
    },
    {
      title: "Gurgaon Office",
      // Must stay character-identical to config/gbp-listings.js `gurgaon`
      // (street + locality + region + postcode) and to the store block on
      // /second-hand-laptop-in-gurgaon/. NAP consistency is a direct local
      // ranking factor, so a "close enough" variant here actively costs us.
      address:
        "1X29 First Floor, ILD Trade Centre, Badshahpur Sohna Road, D1 Block, Sector 47, Gurugram, Haryana 122018",
      // CID 11805060551357892519 = 0xa3d400068baa07a7 — the feature id Google's
      // own Maps embed pairs with "LaptopEx- Refurbished Laptop experience
      // Center". Direct and stable, rather than a share.google redirect wrapper.
      mapLink: "https://www.google.com/maps?cid=11805060551357892519",
    },
  ],
  registeredOfficeLabel: "Reg Office",
  registeredOfficeText: "Noida | Gurgaon | Bangalore",
  columns: FOOTER_COLUMNS,
  supportTitle: "Contact Support",
  supportEmail: "hello@laptopex.com",
  supportPhone: "+91-7303134098",
  legalDescription:
    "LaptopEx, with its registered office located at Ground Floor, Office No. 1, D-29, Sector 3, Noida, Gautam Buddha Nagar, Uttar Pradesh, PIN Code: 201301, is a provider of refurbished commercial laptops.",
  gstLabel: "GST Number",
  gstNumber: "09EESPK6839B1Z0",
  policyPrefix: "By using our services, you agree to our",
  policyLinks: [
    { label: "Terms", href: "/terms-conditions" },
    { label: "Privacy Policy", href: "/privacy-policy" },
    { label: "Return Policy", href: "/returns-exchanges" },
    { label: "Shipping Policy", href: "/shipping-policy" },
  ],
  policySuffix: ".",
  copyrightText: "© 2026 LaptopEx. All rights reserved.",
};

