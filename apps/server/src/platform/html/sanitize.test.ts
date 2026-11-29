import { describe, expect, it } from "vitest";
import { sanitizeJobHtml } from "./sanitize";

/** Classic XSS payloads. None may survive. */
describe("sanitizeJobHtml", () => {
  it.each([
    ["<script>alert(1)</script><p>ok</p>", "<p>ok</p>"],
    ['<img src=x onerror="alert(1)">', ""],
    ['<p onclick="alert(1)">hi</p>', "<p>hi</p>"],
    ['<a href="javascript:alert(1)">x</a>', '<a rel="noopener noreferrer nofollow" target="_blank">x</a>'],
    [
      '<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>',
      '<a rel="noopener noreferrer nofollow" target="_blank">x</a>',
    ],
    ['<iframe src="https://evil.example"></iframe><p>ok</p>', "<p>ok</p>"],
    ['<svg onload="alert(1)"><circle/></svg>', ""],
    ['<p style="background:url(javascript:alert(1))">x</p>', "<p>x</p>"],
    ['<form action="https://evil.example"><input name="cv"></form>', ""],
    ["<style>body{display:none}</style><p>ok</p>", "<p>ok</p>"],
    ['<a href="//evil.example">x</a>', '<a rel="noopener noreferrer nofollow" target="_blank">x</a>'],
  ])("%s", (input, expected) => {
    expect(sanitizeJobHtml(input)).toBe(expected);
  });

  it("keeps the structure of a normal job description", () => {
    const html =
      "<h2>About</h2><p>We build <strong>payments</strong>.</p><ul><li>Go</li></ul><table><tr><td>CTC</td></tr></table>";
    expect(sanitizeJobHtml(html)).toBe(
      "<h2>About</h2><p>We build <strong>payments</strong>.</p><ul><li>Go</li></ul><table><tr><td>CTC</td></tr></table>",
    );
  });

  it("keeps safe links and hardens them", () => {
    expect(sanitizeJobHtml('<a href="https://razorpay.com/jobs" onclick="x()">Apply</a>')).toBe(
      '<a href="https://razorpay.com/jobs" rel="noopener noreferrer nofollow" target="_blank">Apply</a>',
    );
  });

  it("drops classes and ids, which could hijack the UI's own styling", () => {
    expect(sanitizeJobHtml('<div class="content-intro" id="root"><p>Hi</p></div>')).toBe("<div><p>Hi</p></div>");
  });
});
