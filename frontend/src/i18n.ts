import ko from "./locales/ko.json";
import ja from "./locales/ja.json";

export const languages = { en: "English", ko: "한국어", ja: "日本語" } as const;
export type Language = keyof typeof languages;
const catalogs: Record<
  Exclude<Language, "en">,
  Record<keyof typeof ko, string>
> = { ko, ja };

function supported(code: string | null): code is Language {
  return code !== null && Object.hasOwn(languages, code);
}

export function initialLanguage(): Language {
  const saved = localStorage.getItem("lang");
  if (supported(saved)) return saved;
  for (const tag of navigator.languages.length
    ? navigator.languages
    : [navigator.language]) {
    const code = tag.split("-")[0].toLowerCase();
    if (supported(code)) return code;
  }
  return "en";
}

export function translate(lang: Language, key: string): string {
  if (lang === "en" || !Object.hasOwn(catalogs[lang], key)) return key;
  return catalogs[lang][key as keyof typeof ko];
}
