/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
    // Content configs carry real class names — delivery-tier badge and pill
    // colours, brand logo classes, icon wells. Without this glob Tailwind never
    // sees them, and a class used ONLY in config silently produces no CSS.
    //
    // That is what made the Next-Day delivery badge render invisible: its
    // bg-[#2b88c8] / bg-[#eff7fd] / border-[#bcd8ec] / text-[#1d5f8c] appear
    // nowhere outside config/ncr-lp-content.js, while the 6-Hour and Same-Day
    // colours happened to be duplicated in component files and so survived.
    "./config/**/*.{js,ts}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
