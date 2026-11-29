import { describe, expect, it } from "vitest";
import { decodeHtmlEntities, htmlToText } from "./html";

describe("decodeHtmlEntities", () => {
  it("decodes Greenhouse's escaped content exactly once", () => {
    expect(decodeHtmlEntities("&lt;p&gt;Razorpay is one of India&rsquo;s leading&lt;/p&gt;")).toBe(
      "<p>Razorpay is one of India’s leading</p>",
    );
    // Double-escaped text keeps one level of escaping, so a literal "&lt;" in the HTML stays literal.
    expect(decodeHtmlEntities("&amp;lt;script&amp;gt;")).toBe("&lt;script&gt;");
  });

  it("decodes numeric entities and leaves unknown ones alone", () => {
    expect(decodeHtmlEntities("&#8377;10 LPA &#x2014; &unknownentity;")).toBe("₹10 LPA — &unknownentity;");
    expect(decodeHtmlEntities("&#0; &#99999999;")).toBe("&#0; &#99999999;");
  });
});

describe("htmlToText", () => {
  it("keeps block structure as newlines and list items as bullets", () => {
    const html = "<h2>About</h2><p>Build <b>payments</b>.</p><ul><li>Go</li><li>Kafka</li></ul>";
    expect(htmlToText(html)).toBe("About\nBuild payments .\n• Go\n• Kafka");
  });

  it("drops scripts and styles entirely", () => {
    expect(htmlToText("<style>p{}</style><p>Hi</p><script>alert(1)</script>")).toBe("Hi");
  });

  it("decodes entities and normalises whitespace, keeping at most one blank line", () => {
    expect(htmlToText("<p>Tom&nbsp;&amp;&nbsp;Jerry</p>\n\n\n<p>x</p>")).toBe("Tom & Jerry\n\nx");
  });
});
