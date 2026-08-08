import {
  BANGALORE_CANONICAL_URL,
  BANGALORE_META_DESCRIPTION,
  BANGALORE_META_TITLE,
  BANGALORE_PRIMARY_OG_IMAGE,
} from "@/config/bangalore-seo";

export const CITY_TEMPLATE_KEYS = {
  SALES_V1: "city-sales-v1",
  SALES_V2: "city-sales-v2",
  BANGALORE_LP: "city-bangalore-lp",
  NOIDA_LP: "city-noida-lp",
  GURGAON_LP: "city-gurgaon-lp",
};

export const CITY_TEMPLATE_OPTIONS = [
  {
    key: CITY_TEMPLATE_KEYS.SALES_V1,
    label: "City Sales Template V1",
    description: "Home-like city landing page with product blocks, brand info and map.",
  },
  {
    key: CITY_TEMPLATE_KEYS.SALES_V2,
    label: "City Sales Template V2",
    description: "City landing page matching WP city design with hero, quote and partner CTA.",
  },
  {
    key: CITY_TEMPLATE_KEYS.BANGALORE_LP,
    label: "Bangalore LP City Template",
    description: "Bangalore landing page layout with warranty, delivery, store, FAQ and product blocks.",
  },
  {
    key: CITY_TEMPLATE_KEYS.NOIDA_LP,
    label: "Noida LP City Template",
    description:
      "Noida landing page layout: price bands, Sector 3 workshop story, safety comparison, spec guidance, 3-tier delivery and 14 FAQs. Noida-specific copy — do not apply to another city without rewriting it.",
  },
  {
    key: CITY_TEMPLATE_KEYS.GURGAON_LP,
    label: "Gurgaon LP City Template",
    description:
      "Gurgaon landing page layout: Experience Center story, live price bands from the curated grid, warranty-choice block, 3-tier delivery with a 2 PM cutoff, staged inspection list, corporate trial and 15 FAQs. Gurgaon-specific copy — do not apply to another city without rewriting it.",
  },
];

const ALL_CITY_LINKS = [
  "Delhi",
  "Noida",
  "Gurgaon",
  "Hyderabad",
  "Bangalore",
  "Faridabad",
  "Ghaziabad",
  "Meerut",
  "Pune",
  "Lucknow",
  "Kanpur",
  "Agra",
  "Ahmedabad",
  "Ajmer",
  "Aligarh",
  "Ambattur",
  "Amravati",
  "Amritsar",
  "Andaman",
  "Asansol",
  "Aurangabad",
  "Bareilly",
  "Belgaum",
  "Bhavnagar",
  "Bhilai Nagar",
  "Bhiwandi",
  "Bhopal",
  "Bhubaneswar",
  "Bikaner",
  "Chandigarh",
  "Chennai",
  "Coimbatore",
  "Cuttack",
  "Dehradun",
  "Dhanbad",
  "Durgapur",
  "Etawah",
  "Firozabad",
  "Gaya",
  "Goa",
  "Guwahati",
  "Indore",
  "Gorakhpur",
  "Gwalior",
  "Jabalpur",
  "Gulbarga",
  "Haora",
  "Jaipur",
  "Guntur",
  "Hubli and Dharwad",
  "Jalandhar",
  "Jalgaon",
  "Jammu",
  "Jamnagar",
  "Jamshedpur",
  "Jhansi",
  "Jodhpur",
  "Kalyan & Dombivli",
  "Karnataka",
  "Kerala",
  "Kochi",
  "Kolhapur",
  "Kolkata",
  "Kota",
  "Lakshadweep",
  "Loni",
  "Ludhiana",
  "Madurai",
  "Maheshtala",
  "Malegaon",
  "Mangalore",
  "Mathura",
  "Mira Bhayander",
  "Mohali",
  "Moradabad",
  "Mumbai",
  "Nagpur",
  "Nanded Waghala",
  "Nashik",
  "Navi Mumbai",
  "Nellore",
  "Panipat",
  "Patna",
  "Pimpri & Chinchwad",
  "Prayagraj",
  "Puducherry",
  "Punjim",
  "Raipur",
  "Rajkot",
  "Ramgarh",
  "Ranchi",
  "Saharanpur",
  "Salem",
  "Sangli Miraj Kupwad",
  "Siliguri",
  "Solapur",
  "Srinagar",
  "Surat",
  "Thane",
  "Thiruvananthapuram",
  "Tiruchirappalli",
  "Tirunelveli",
  "Trivandrum",
  "Udaipur",
  "Ujjain",
  "Ulhasnagar",
  "Vadodara",
  "Varanasi",
  "Vasai Virar",
  "Vijayawada",
  "Visakhapatnam",
  "Warangal",
];

export const STATIC_CITY_PAGES = {
  "second-hand-laptop-in-bangalore": {
    slug: "second-hand-laptop-in-bangalore",
    cityName: "Bangalore",
    templateKey: CITY_TEMPLATE_KEYS.BANGALORE_LP,
    seo: {
      metaTitle: BANGALORE_META_TITLE,
      metaDescription: BANGALORE_META_DESCRIPTION,
      ogTitle: BANGALORE_META_TITLE,
      ogDescription: BANGALORE_META_DESCRIPTION,
      ogImage: BANGALORE_PRIMARY_OG_IMAGE,
      canonical: BANGALORE_CANONICAL_URL,
      index: true,
    },
    datasets: {
      trending: "high-performance",
      premiumThreeYear: "3-year-warranty",
    },
    happyCustomersPriorityCity: "Bangalore",
    content: {},
  },
  // NOTE — deliberately left on SALES_V1 with its legacy copy.
  //
  // This entry is the SEED for "City Template 1", used when an admin creates a
  // NEW city page. It is read from this file, never from the DB, so flipping the
  // live Gurgaon row to city-gurgaon-lp does not touch it. Rewriting it here
  // would silently change the defaults for every future Template-1 page.
  //
  // It still carries the "best deals in Delhi" string in infoCards[1] — present
  // in 115 of 115 city page rows. Flagged, not fixed here: it needs its own
  // migration across the other rows. See brief 15.1 A5.
  "second-hand-laptop-in-gurgaon": {
    slug: "second-hand-laptop-in-gurgaon",
    cityName: "Gurgaon",
    templateKey: CITY_TEMPLATE_KEYS.SALES_V1,
    seo: {
      metaTitle: "Best Refurbished Laptops | Second Hand Laptop in Gurgaon",
      metaDescription:
        "Looking for Second Hand Laptop in Gurgaon, our refurbished laptops are quality tested with warranty and doorstep delivery.",
      canonical: "https://www.laptopex.com/second-hand-laptop-in-gurgaon/",
      index: true,
    },
    datasets: {
      trending: "recent-added",
      premiumThreeYear: "3-year-warranty",
      premiumOneYear: "1-year-warranty",
    },
    content: {
      heroHome: {
        titlePrefix: "BUY REFURBISHED LAPTOPS WITH",
        highlightText: "3 YEAR WARRANTY IN GURGAON",
        subtitle: "Get Free Trial Before Buying, No Need To Pay If You are Not Satisfied.",
        imageUrl:
          "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp",
        imageAlt: "second hand laptop",
      },
      trendingHeading: "Top Trending Second Hand Laptops In Gurgaon",
      trendingLimit: 8,
      premiumThreeYearHeading: "Premium A++ Quality Laptops 3-Year Warranty",
      premiumThreeYearLimit: 8,
      premiumOneYearHeading: "Premium A++ Quality Laptops 1-Year Warranty",
      premiumOneYearLimit: 8,
      refurbishedHeading: "Refurbished Laptops In Gurgaon",
      trendingDescription:
        "Examine the most popular refurbished laptops in Gurgaon with LaptopEx, a reliable source for used business laptops. Featuring the most popular models from Dell, Lenovo, and HP, our carefully chosen collection includes names that are known for dependability, performance, and durability. We have products for every need and price, whether you're a businessperson looking for tools to help you get things done or a student looking for a reliable study buddy. For high quality standards and customer happiness, each laptop goes through strict refurbishment processes. Increase the quality of your computing experience and join the many happy customers in Gurgaon who have found the right laptop for them through LaptopEx.",
      topDealsHeading: "Top Deals On Refurbished & Second Hand Laptop in Gurgaon",
      topDealsDescription:
        "Find the best deals on used and refurbished laptops in Gurgaon at LaptopEx. We only sell laptops from Dell, Lenovo, and HP, and our prices on high-quality business laptops are hard to refuse. Our carefully chosen selection has something for everyone, from business professionals to students to casual users. Each laptop is carefully fixed up to make sure it works well and is reliable. This is all part of our promise to make you happy, the customer. Feel good about your purchases and improve your computing experience without spending a lot of money. Don't miss out on LaptopEx's great deals on used and refurbished laptop in Gurgaon.",
      infoCards: [
        {
          title: "3 Year Warranty",
          description:
            "Each laptop is guaranteed to be reliable and meet your needs thanks to strict quality checks and repair processes.",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/warranty.webp",
        },
        {
          title: "Imported Business Laptop",
          description:
            "LaptopEx offers high-quality imported business laptops with the best deals in Delhi.",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/imported.webp",
        },
        {
          title: "20 Days Return / Replacement",
          description:
            "LaptopEx offers a 20-day return and replacement policy to ensure peace of mind with your purchase.",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/20-days-Retrun-Replacement.webp",
        },
      ],
      refurbishedIntro:
        "Welcome to LaptopEx, the best place in Gurgaon to buy used laptops. As the best online store for used commercial laptops, we're proud to offer top-notch goods with benefits that can't be beat. One thing that makes us different from others is that every laptop comes with a full 3-year guarantee, which gives you peace of mind and long-term dependability. Our 20-day return policy gives you peace of mind, because we put customer happiness first. Plus, you can try out the quality of our laptops before you pay for them because we offer a convenient \"pay-after-delivery\" choice. Plus, our large network of service centers all over India makes sure that you get help quickly whenever you need it. Become a channel partner with us and help us reach our goal of giving the people of Gurgaon great laptops and great service.",
      brandsHeading: "Best Refurbished Laptop Brands In Gurgaon",
      brandsIntro:
        "Utilize LaptopEx to find the top refurbished laptop in Gurgaon. Our carefully chosen collection of commercial-series laptops, which includes Dell, Lenovo, and HP models, guarantees fast performance at great prices. To meet our high standards for quality, dependability, and performance, we put each laptop through a series of strict restore steps. Our selection of used laptops has something for everyone, from professionals looking for high-performance tools to students needing a reliable device to learn on. Please trust LaptopEx to provide excellent value. Our comprehensive insurance coverage gives you peace of mind with every purchase. Upgrade your computing experience by shopping at LaptopEx for the best brands of second hand laptop in Gurgaon.",
      brandRows: [
        {
          title: "Dell Refurbished Laptops",
          href: "/dell-second-hand-laptop",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/dell-1-600x600.webp",
          description:
            "The most dependable, quick, and durable laptops are used Dells, which is why we only sell them at LaptopEx in Gurgaon. People who like laptops from Dell like how long they last, how well they work, and how tech-forward they are. When people in Gurgaon use Dell laptops, they can be as busy and happy as they want to be. These laptops have powerful processors, stylish looks, and great battery lives. You can count on LaptopEx to give you high-quality Dell second hand laptop that will help you do your work better.",
        },
        {
          title: "HP Refurbished Laptops",
          href: "/hp-second-hand-laptop",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/HP-1-300x300.webp",
          description:
            "We specialize in selling HP refurbished laptops in Gurgaon at LaptopEx because they are the most reliable, work the best, and come with the latest technology. Ultra-modern technology, sleek designs, and long-lasting performance make HP laptops famous. HP laptops in Gurgaon will keep our customers happy and productive with features like high-quality screens, powerful processors, and long battery lives. Refurbished high-quality HP laptops from LaptopEx will make your working experience better.",
        },
        {
          title: "Lenovo Refurbished Laptops",
          href: "/lenovo-second-hand-laptop",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/lenovo-600x619.webp",
          description:
            "LaptopEx is dedicated to providing Lenovo used laptops in Gurgaon because they are very reliable, work well, and have new features. Lenovo laptops are known for being strong, having fast processors, and being designed to be comfortable to use. This makes them great for both work and play. Lenovo laptops make it easy to use laptops because they have features like long battery life, high-resolution screens, and great sound quality. You can trust LaptopEx to sell you high-quality used Lenovo laptops that meet all of your needs.",
        },
      ],
      channelPartnersHeading: "Our Refurbished Laptops Channel Partners In India",
      channelPartnersDescription:
        "At LaptopEx, we are proud of our extensive network of over 90 channel partners and retailers across India. This makes it easier for our consumers to receive what they need while also providing them with the finest possible service. We're actively seeking for additional local sellers in Gurgaon and beyond to help us reach more people and bring high-quality refurbished laptops to all corners of the country. Our channel partners are critical to our goal of providing exceptional goods and services, demonstrating our commitment to customer happiness and quality. Join us as we aim to transform the 2nd hand laptop business in India with LaptopEx.",
      cityLinks: ALL_CITY_LINKS,
      office: {
        heading: "Visit Our Gurgaon Office",
        address:
          "1X29 First Floor, ILD TRADE CENTRE, Badshahpur Sohna Rd Hwy, D1 Block, Malibu Town, Sector 47, Gurugram, Haryana 122018",
        mapEmbedUrl:
          "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d28070.579315412266!2d77.00424201083986!3d28.42461489999999!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x390d19e46f4c640f%3A0xa3d400068baa07a7!2sLaptopEx-%20Refurbished%20Laptop%20experience%20Center!5e0!3m2!1sen!2sin!4v1763716971135!5m2!1sen!2sin",
      },
    },
  },
  "second-hand-laptop-in-amravati": {
    slug: "second-hand-laptop-in-amravati",
    cityName: "Amravati",
    templateKey: CITY_TEMPLATE_KEYS.SALES_V2,
    seo: {
      metaTitle: "Buy Second hand laptop in Amravati | 3 year Warranty - Laptopex",
      metaDescription:
        "Get the highest quality second hand laptop in Amravati for personal or professional use at the best price. Best Prices, Quality Assurance, A++ grade.",
      canonical: "https://www.laptopex.com/second-hand-laptop-in-amravati/",
      index: true,
    },
    datasets: {
      trending: "recent-added",
    },
    content: {
      hero: {
        title: "SECOND HAND LAPTOP IN AMRAVATI",
        features: [
          {
            text: "3 Year Warranty",
            iconClassName: "fa-solid fa-shield",
            colorClassName: "text-[#0d6efd]",
          },
          {
            text: "Pay After Delivery",
            iconClassName: "fa-solid fa-money-bill-wave",
            colorClassName: "text-[#198754]",
          },
          {
            text: "20 Days Replacement",
            iconClassName: "fa-solid fa-arrows-rotate",
            colorClassName: "text-[#0dcaf0]",
          },
        ],
        callbackHref: "#callback",
        callbackLabel: "Get a Call Back",
        chatHref: "//web.whatsapp.com/send?phone=917983990134&text=Hi%0A",
        chatLabel: "Let's Chat",
        imageUrl: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/laptopex-banner.webp",
        imageAlt: "Laptop Offer",
      },
      quote: {
        imageUrl:
          "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/premium-quality-refurbished-laptop.webp",
        imageAlt: "Premium Quality Refurbished Laptop",
      },
      trendingHeading: "Top Trending Second Hand Laptops In Amravati",
      trendingLimit: 8,
      refurbishedHeading: "Refurbished Laptops In Amravati",
      trendingDescription:
        "LaptopEx, your trusted online store for refurbished commercial-series laptops, has the newest and most popular used laptops in Amravati. Focusing only on Dell, Lenovo, and HP names, we bring you the most popular models that are making waves in the market right now. Our carefully chosen collection of used laptops has the best performance and dependability, with powerful processors and sleek designs. LaptopEx's top-trending refurbished laptops will help you stay ahead of the curve whether you're a student, a worker, or just a casual user. Check out our selection today and find the best deal on high-quality used laptops in Amravati at LaptopEx.",
      topDealsHeading: "Top Deals On Refurbished & Second Hand Laptop in Amravati",
      topDealsDescription:
        "LaptopEx allows you to get the best discounts on refurbished laptops and old in Amravati. We only sell HP, Lenovo, and Dell laptops, and our prices are really competitive for such high-quality laptops. When you shop our carefully curated assortment of the best offers on used laptops from the business series, you'll get the best value for your money. LaptopEx caters to a wide range of customers, including students, professionals, and those who simply like using laptops for fun. Our laptops are ideal for efficient work due to their long battery life, fast CPUs, and stylish designs. Remember, LaptopEx is the only location in Amravati where you can get the best rates on old and refurbished laptops.",
      infoCards: [
        {
          title: "3 Year Warranty",
          description:
            "Each laptop is guaranteed to be reliable and meet your needs thanks to strict quality checks and repair processes.",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/warranty.webp",
        },
        {
          title: "Imported Business Laptop",
          description:
            "LaptopEx offers high-quality imported business laptops with the best deals in Delhi.",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/imported.webp",
        },
        {
          title: "20 Days Return / Replacement",
          description:
            "LaptopEx offers a 20-day return and replacement policy to ensure peace of mind with your purchase.",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/20-days-Retrun-Replacement.webp",
        },
      ],
      refurbishedIntro:
        "Welcome to LaptopEx, the best place in Amravati, India to buy used laptops. As a reliable online store that sells used laptops from the commercial series, we put customer happiness and ease of use first. With the help of our local vendors and channel partners, we make sure that shipping and service go smoothly in Amravati and beyond. Our unique selling points at LaptopEx make us stand out. These include a generous 3-year guarantee, an easy 20-day replacement policy, a pay-after-delivery option, and a large network of service centers all over India. Check out our wide selection of used laptops that have been carefully fixed up to meet your needs and go above and beyond your hopes. LaptopEx in Amravati today to get reliable and affordable service.",
      brandsHeading: "Best Refurbished Laptop Brands In Amravati",
      brandsIntro:
        "The best place in Amravati to find used laptops from the best brands. We have high-quality refurbished commercial-series laptops from Dell, Lenovo, and HP that are great for a wide range of needs. Our carefully refurbished laptops from these well-known names offer the best performance, dependability, and value for your money. LaptopEx has the right laptop for everyone, whether you're a student, a worker, or just someone who likes to use laptops for fun. Our range includes a lot of different laptops, from strong Dell Inspiron to stylish Lenovo ThinkPads to flexible HP ProBooks. LaptopEx has the best selected brands of second hand laptop in Amravati. Each one has been carefully checked out and approved to make sure you're happy.",
      brandRows: [
        {
          title: "Dell Refurbished Laptops",
          href: "/dell-second-hand-laptop",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/dell-1-600x600.webp",
          description:
            "At LaptopEx, we focus on selling Dell refurbished laptops in Amravati because they are so reliable and work so well. Dell laptops are known for being strong, having fast processors, and looking good. This makes them perfect for many jobs. Dell laptops are better for computing because they have features like long-lasting batteries, strong security choices, and advanced connectivity. You can trust LaptopEx to have the best selection of used Dell laptops in Amravati. Every buy from them will be of good value and quality.",
        },
        {
          title: "HP Refurbished Laptops",
          href: "/hp-second-hand-laptop",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/HP-1-300x300.webp",
          description:
            "At LaptopEx, we focus on selling HP 2nd hand laptop in Amravati because they are so reliable and work so well. HP laptops are known for being strong, having fast processors, and looking good. This makes them great for many jobs. HP laptops are easy to use because they have features like long battery life, bright screens, and improved security options. You can trust LaptopEx to have the best selection of used HP laptops in Amravati. They guarantee quality and your happiness with every purchase.",
        },
        {
          title: "Lenovo Refurbished Laptops",
          href: "/lenovo-second-hand-laptop",
          image:
            "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/lenovo-600x619.webp",
          description:
            "At LaptopEx, we focus on selling Lenovo refurbished laptops in Amravati because they are super reliable and cool. Lenovo laptops are strong, with features like long-lasting battery and nice keyboards. They look sleek too. So if you want a laptop that's great for school or work, check out Lenovo laptops at LaptopEx.",
        },
      ],
      channelPartnersHeading: "Our Refurbished Laptops Channel Partners In India",
      channelPartnersDescription:
        "Explore about our vast network of over 90 channel partners and vendors across India, which is what makes LaptopEx's dedication to excellence possible. These reliable partners make it easy for our valued customers across the country to get high-quality refurbished commercial-series laptops. As part of our ongoing effort to get better, LaptopEx is always looking for new local vendors in Delhi and other Indian towns. We want to improve service delivery and customer happiness by growing our network. This shows that we are still committed to giving people and businesses the best refurbished laptops and the best customer service possible. Help LaptopEx get better at second hand laptop options by joining us.",
      cityLinks: ALL_CITY_LINKS,
      partnerCta: {
        heading: "We are Looking Channel Partners",
        backgroundImage:
          "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/corporate-banner-11-copy1-copy.webp",
      },
    },
  },
};

export function getStaticCityPageBySlug(slug) {
  if (!slug) return null;
  return STATIC_CITY_PAGES[slug] || null;
}
