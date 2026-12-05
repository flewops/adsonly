/** What the video shows. Boards, prices and counts are the real ones the Adsonly planner returns for this brief. */
import { inr } from "../format";

export const BRIEF = {
  start: "16 Nov",
  end: "13 Dec",
  range: "16 Nov to 13 Dec",
  rangeDow: "Mon, 16 Nov to Sun, 13 Dec",
  days: "28 days",
  crowd: "IT corridor, Colleges",
  kind: "Static · Up to ₹5,00,000",
  budget: 500000,
  name: "IT corridor and more campaign · 16 Nov",
};

export type Pick = { name: string; area: string; reach: string; rent: number; size: string; photo: string };

/** The 12 boards that fit, in the planner's order. */
export const FIT: Pick[] = [
  { name: "Manapakkam Tech Park Frontage", area: "Manapakkam", reach: "54K", rent: 86800, size: "12 × 6 ft", photo: "photo-21" },
  { name: "Ramapuram Tech Park Frontage", area: "Ramapuram", reach: "57K", rent: 102666.67, size: "20 × 15 ft", photo: "photo-01" },
  { name: "Mogappair Main Road Board", area: "Mogappair", reach: "35K", rent: 49466.67, size: "30 × 20 ft", photo: "photo-20" },
  { name: "Madipakkam Main Road Board", area: "Madipakkam", reach: "55K", rent: 62533.33, size: "30 × 20 ft", photo: "photo-17" },
  { name: "Thiruvanmiyur Tech Park Frontage", area: "Thiruvanmiyur", reach: "44K", rent: 114800, size: "30 × 10 ft", photo: "photo-10" },
  { name: "Karapakkam Tech Park Frontage", area: "Karapakkam", reach: "26K", rent: 63466.67, size: "20 × 10 ft", photo: "photo-16" },
  { name: "Vandalur Highway Hoarding", area: "Vandalur", reach: "34K", rent: 52266.67, size: "12 × 6 ft", photo: "photo-15" },
  { name: "Sholinganallur Metro Exit Board", area: "Sholinganallur", reach: "29K", rent: 86800, size: "20 × 15 ft", photo: "photo-14" },
  { name: "Saidapet College Gate Board", area: "Saidapet", reach: "52K", rent: 94266.67, size: "20 × 10 ft", photo: "photo-18" },
  { name: "Guindy Signal Junction Board", area: "Guindy", reach: "38K", rent: 53200, size: "20 × 10 ft", photo: "photo-05" },
  { name: "Guindy Bus Stop Board", area: "Guindy", reach: "35K", rent: 69066.67, size: "40 × 20 ft", photo: "photo-24" },
  { name: "Taramani Tidel Road Board", area: "Taramani", reach: "34K", rent: 44800, size: "30 × 15 ft", photo: "photo-06" },
];

/** The four boards the advertiser ticks, as indexes into FIT, in the order they are ticked. */
export const PICKED = [0, 4, 7, 8];

export const EXPLORE: { name: string; price: string; photo: string; chips: string }[] = [
  { name: "Adyar Signal Frontage", price: "₹60,000", photo: "photo-07", chips: "20 × 10 ft · Static" },
  { name: "Anna Nagar Roundtana Screen", price: "₹90,000", photo: "photo-14", chips: "12 × 6 ft · Digital" },
  { name: "Porur Junction Hoarding", price: "₹52,000", photo: "photo-21", chips: "20 × 10 ft · Static" },
  { name: "Kilpauk Medical College Board", price: "₹48,000", photo: "photo-02", chips: "20 × 10 ft · Static" },
  { name: "Besant Nagar Beach Road Screen", price: "₹55,000", photo: "photo-09", chips: "12 × 6 ft · Digital" },
  { name: "Koyambedu Market Road Board", price: "₹32,000", photo: "photo-16", chips: "20 × 10 ft · Static" },
  { name: "Ambattur Industrial Estate Board", price: "₹26,000", photo: "photo-23", chips: "20 × 10 ft · Static" },
  { name: "Alwarpet Market Junction Board", price: "₹34,000", photo: "photo-04", chips: "20 × 10 ft · Static" },
];

/** Rupees with Indian grouping and two decimals only when the amount is not whole, as the product shows them. */
export const rupees = (n: number): string => {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  if (whole) return inr(Math.round(n));
  const [i, d] = n.toFixed(2).split(".");
  return `${inr(Number(i))}.${d}`;
};

/** Total with the 5% platform fee and 18% GST on top of the rent, rounded as the product rounds it. */
export const withFees = (rent: number): number => Math.round(rent * 1.05 * 1.18);

export const pickedRent = (n: number): number => PICKED.slice(0, n).reduce((s, i) => s + FIT[i].rent, 0);
export const pickedTotal = (n: number): number => withFees(pickedRent(n));
export const TOTAL = pickedTotal(PICKED.length); // 474124
