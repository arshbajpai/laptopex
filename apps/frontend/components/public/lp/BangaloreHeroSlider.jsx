"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

export const DEFAULT_BANGALORE_HERO_SLIDES = [
  { src: "/lp/second-hand-laptop-bangalore/hero-laptop-1.webp", alt: "Refurbished second hand laptop available in Bangalore" },
  { src: "/lp/second-hand-laptop-bangalore/hero-laptop-2.webp", alt: "Refurbished business laptop with 3 year warranty" },
  { src: "/lp/second-hand-laptop-bangalore/hero-laptop-3.webp", alt: "Second hand laptop tested and certified by LaptopEx" },
  { src: "/lp/second-hand-laptop-bangalore/hero-laptop-4.webp", alt: "Refurbished laptop deal for Bangalore customers" },
  { src: "/lp/second-hand-laptop-bangalore/hero-laptop-5.webp", alt: "Second hand laptop with on-site warranty support" },
  { src: "/lp/second-hand-laptop-bangalore/hero-laptop-6.webp", alt: "Refurbished laptop ready for delivery in Bangalore" },
];

const SLIDE_INTERVAL_MS = 3200;

function normalizeSlides(slides) {
  const resolvedSlides = Array.isArray(slides) && slides.length > 0 ? slides : DEFAULT_BANGALORE_HERO_SLIDES;
  const validSlides = resolvedSlides
    .map((slide) => ({
      src: slide?.src || slide?.image || slide?.url || "",
      alt: slide?.alt || "",
    }))
    .filter((slide) => slide.src);

  return validSlides.length > 0 ? validSlides : DEFAULT_BANGALORE_HERO_SLIDES;
}

export default function BangaloreHeroSlider({ slides }) {
  const resolvedSlides = normalizeSlides(slides);
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoplayEnabled, setAutoplayEnabled] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    const enableTimer = setTimeout(() => setAutoplayEnabled(true), 1800);
    return () => clearTimeout(enableTimer);
  }, []);

  useEffect(() => {
    if (!autoplayEnabled) {
      return undefined;
    }

    timerRef.current = setInterval(() => {
      setActiveIndex((previous) => (previous + 1) % resolvedSlides.length);
    }, SLIDE_INTERVAL_MS);

    return () => clearInterval(timerRef.current);
  }, [autoplayEnabled, resolvedSlides.length]);

  useEffect(() => {
    setActiveIndex(0);
  }, [resolvedSlides.length]);

  return (
    <div className="relative flex min-h-[210px] w-full max-w-[360px] items-center justify-center md:min-h-[420px] md:max-w-[560px]">
      <div className="pointer-events-none absolute inset-x-0 inset-y-[8%] rounded-full bg-[radial-gradient(circle_at_50%_60%,rgba(242,200,74,0.22),rgba(37,211,102,0.08)_36%,transparent_68%)] blur-[10px]" />

      <div className="relative h-[210px] w-full max-w-[360px] md:h-[420px] md:max-w-[560px]">
        {resolvedSlides.map((slide, index) => (
          <Image
            key={slide.src}
            src={slide.src}
            alt={index === activeIndex ? slide.alt : ""}
            aria-hidden={index === activeIndex ? undefined : true}
            fill
            priority={index === 0}
            loading={index === 0 ? undefined : "lazy"}
            sizes="(max-width: 768px) 90vw, 560px"
            className={`object-contain transition-opacity duration-[1100ms] ease-in-out ${
              index === activeIndex ? "opacity-100" : "opacity-0"
            }`}
            style={{ filter: "drop-shadow(0 30px 36px rgba(0,0,0,0.55))" }}
          />
        ))}
      </div>
    </div>
  );
}
