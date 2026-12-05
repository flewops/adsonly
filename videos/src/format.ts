/** Rupee amounts in Indian grouping (₹34,692, ₹1,31,688). */
export const inr = (n: number): string => {
  const s = String(Math.round(n));
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  return "₹" + (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," : "") + last3;
};
