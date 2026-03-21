import CategoryGridSection from "@/components/sections/CategoryGridSection";
import FaqSection from "@/components/sections/FaqSection";
import HeroSection from "@/components/sections/HeroSection";
import ImageTextSection from "@/components/sections/ImageTextSection";
import ProductGridSection from "@/components/sections/ProductGridSection";
import TextBlockSection from "@/components/sections/TextBlockSection";

export default function SectionRenderer({ sections = [] }) {
  if (!Array.isArray(sections) || sections.length === 0) {
    return null;
  }

  return (
    <div className="space-y-12 md:space-y-16">
      {sections.map((section, index) => {
        const key = `${section?.type || "section"}-${index}`;
        const data = section?.data || {};

        switch (section?.type) {
          case "hero":
            return <HeroSection key={key} {...data} />;
          case "textBlock":
            return <TextBlockSection key={key} {...data} />;
          case "imageText":
            return <ImageTextSection key={key} {...data} />;
          case "productGrid":
            return <ProductGridSection key={key} {...data} />;
          case "categoryGrid":
            return <CategoryGridSection key={key} {...data} />;
          case "faq":
            return <FaqSection key={key} {...data} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
