/** Every interface language. `locale` formats dates and lists; `og` is the Open Graph spelling. */
export const LANGUAGES = {
  en: { name: 'English', locale: 'en-GB', og: 'en_US' },
  de: { name: 'Deutsch', locale: 'de-DE', og: 'de_DE' },
  es: { name: 'Español', locale: 'es-ES', og: 'es_ES' },
  fr: { name: 'Français', locale: 'fr-FR', og: 'fr_FR' },
  pl: { name: 'Polski', locale: 'pl-PL', og: 'pl_PL' },
} as const;
export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_CODES = Object.keys(LANGUAGES) as Language[];
