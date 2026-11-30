import { marked } from "marked";
import type { Language } from "./i18n";
import en from "../../docs/user-guide.md?raw";
import ko from "../../docs/ko/user-guide.md?raw";
import ja from "../../docs/ja/user-guide.md?raw";

const guides = { en, ko, ja };

export default function UserGuide({ lang }: { lang: Language }) {
  // The dialog supplies the title and locale. Render only the checked-in guide sections.
  const source = guides[lang];
  const html = marked.parse(source.slice(source.indexOf("## ")), {
    async: false,
  });
  return (
    <article className="guide" dangerouslySetInnerHTML={{ __html: html }} />
  );
}
