import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#F8F7F4",
        surface: "#FFFFFF",
        hairline: "#E5E3DC",
        ink: "#111827",
        harvest: "#0F766E",
        hydro: "#0369A1",
        dust: "#B45309",
      },
    },
  },
  plugins: [],
};
export default config;
