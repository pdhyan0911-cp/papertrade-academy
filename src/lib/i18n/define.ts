/**
 * Every message module must provide the same keys in English and Hindi.
 * TypeScript fails the build if a Hindi key is missing.
 */
export function defineMessages<K extends string>(m: {
  en: Record<K, string>;
  hi: Record<K, string>;
}) {
  return m;
}
