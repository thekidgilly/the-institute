/** AK-Ultra brand images (in public/brand), resolved against the app's base path. */
const base = import.meta.env.BASE_URL;
export const BRAND_NAME = 'AK-Ultra';
export const BRAND = {
  symbol: `${base}brand/ak-symbol.png`,
  logo: `${base}brand/ak-ultra-logo.png`,
  wordmark: `${base}brand/ak-ultra-wordmark.png`,
};
