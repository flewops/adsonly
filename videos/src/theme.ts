import { loadFont } from "@remotion/google-fonts/Inter";

// Adsonly "Daylight" tokens (light theme, orange accent as shipped in product.css). Never write raw colours in screens.
export const C = {
  bg: "#f4f5f4",
  surface: "#ffffff",
  surface2: "#f1f3f2",
  ink: "#121413",
  ink2: "#3a3e3c",
  ink3: "#5a615e",
  line: "rgba(18,20,19,0.08)",
  line2: "rgba(18,20,19,0.14)",
  accent: "#c2410c",
  accentSoft: "rgba(194,65,12,0.1)",
  ok: "#0f7a47",
  okSoft: "rgba(15,122,71,0.1)",
};

// The stage around the phones (Apple-style soft studio grey).
export const STAGE = {
  bg: "linear-gradient(180deg,#f7f7f9 0%,#e9e9ee 100%)",
  text: "#1d1d1f",
  sub: "#6e6e73",
};

export const { fontFamily: FONT } = loadFont("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const SCREEN_W = 390;
export const SCREEN_H = 844;
