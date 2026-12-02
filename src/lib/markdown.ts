// Shared Markdown -> sanitized HTML renderer.
// Used server-side (in info/[slug]/page.tsx, for real SSR content Google can index)
// and client-side (in PremiumInfoGate.tsx, after a paid user's plan is verified).

import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";

marked.setOptions({
  gfm: true,
  breaks: true,
});

export function renderMarkdown(source: string): string {
  const raw = marked.parse(source || "", { async: false }) as string;
  return DOMPurify.sanitize(raw, {
    ALLOWED_TAGS: [
      "p", "br", "strong", "em", "b", "i", "u", "s", "del",
      "h1", "h2", "h3", "h4", "h5", "h6",
      "ul", "ol", "li", "blockquote", "hr",
      "a", "img", "table", "thead", "tbody", "tr", "th", "td",
      "code", "pre", "span",
    ],
    ALLOWED_ATTR: ["href", "src", "alt", "title", "target", "rel", "class"],
  });
}

// Plain-text excerpt from markdown, used for <meta description> / JSON-LD
// when a dedicated summary isn't long enough.
export function markdownToExcerpt(source: string, maxLen = 155): string {
  const text = (source || "")
    .replace(/!\[.*?\]\(.*?\)/g, "")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > maxLen ? `${text.slice(0, maxLen - 1).trim()}…` : text;
}