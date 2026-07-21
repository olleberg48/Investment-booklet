import type { Config } from "tailwindcss";

/**
 * House colour conventions extracted from the Investeringsbok workbook.
 * Dark-blue headers, medium-blue sub-headers, light-blue data fills, and the
 * Events-grid sentiment palette (green / amber / red on tinted backgrounds).
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Workbook blues
        headerblue: "#1E4E7A",
        subblue: "#2E6DA4",
        datablue: "#EAF2FA",
        // Sentiment (Events & Catalysts grid)
        posfg: "#375623",
        posbg: "#E2EFDA",
        neufg: "#7F6000",
        neubg: "#FFF2CC",
        negfg: "#A61C1C",
        negbg: "#FCE4E4",
        // Semantic app surfaces
        ink: "#0f2033",
        muted: "#5b6b7b",
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica", "Arial", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
