/** Artificial Kontrol brand images (in public/brand), resolved against the app's base path. */
const base = import.meta.env.BASE_URL;
export const BRAND_NAME = 'Artificial Kontrol';
export const BRAND_SUB = 'Behavioral Research System';
export const BRAND = {
  symbol: `${base}brand/symbol.png`,
  logo: `${base}brand/logo.png`,
  wordmark: `${base}brand/wordmark.png`,
  /** The header lockup: symbol, wordmark, blue rule and BEHAVIORAL RESEARCH SYSTEM (transparent). */
  header: `${base}brand/header.png`,
};
