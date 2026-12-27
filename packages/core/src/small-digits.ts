/** Raised and lowered digits as the plain ones he types (B₁₂ to B12, m² to m2), one letter for one so places stay
 *  put. Search, Find and the lists all match through this. */
export const plainDigits = (s: string): string => s.replace(/[²³¹⁰⁴-⁹₀-₉]/g, (d) => d.normalize("NFKC"));
