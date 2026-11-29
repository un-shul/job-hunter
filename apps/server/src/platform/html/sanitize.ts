import sanitizeHtml from "sanitize-html";

/**
 * Allow-list sanitizer for job descriptions (ADR 0007). Job HTML comes from third parties and is shown
 * in a UI that can reach your local data, so anything outside this list is removed:
 * - no scripts, styles, iframes, forms, or event-handler or style attributes;
 * - no images, which are also tracking pixels;
 * - links: http(s) and mailto only, opened in a new tab without leaking the referrer.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "hr",
    "div",
    "span",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "sub",
    "sup",
    "ul",
    "ol",
    "li",
    "blockquote",
    "pre",
    "code",
    "a",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
  allowedAttributes: { a: ["href", "title", "rel", "target"] },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "title"],
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer nofollow", target: "_blank" }),
  },
};

export function sanitizeJobHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS).trim();
}
