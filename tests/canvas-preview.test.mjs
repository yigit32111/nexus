import test from "node:test";
import assert from "node:assert/strict";
import { buildStaticCanvasPreview, canvasPreviewKind, MAX_STATIC_PREVIEW_CHARS } from "../lib/workspace/canvas-preview.ts";

test("static Canvas keeps local presentation and produces an isolated document", () => {
  const output = buildStaticCanvasPreview(`<!doctype html><html><head><style>.demo{color:red}</style></head>
    <body class="demo"><h2>Merhaba &amp; dünya</h2><svg viewBox="0 0 10 10"><defs><rect id="tile" width="10" height="10"/></defs>
    <use href="#tile"/></svg><img src="data:image/png;base64,AA==" alt="Dekor"><a href="#tile">Başlık</a></body></html>`);
  assert.match(output, /Content-Security-Policy.*default-src 'none'.*img-src data:/);
  assert.match(output, /<style>\.demo\{color:red\}<\/style>/);
  assert.match(output, /<body class="demo"><h2>Merhaba &amp; dünya<\/h2>/);
  assert.match(output, /<svg viewBox="0 0 10 10">/);
  assert.match(output, /<use href="#tile"><\/use>/);
  assert.match(output, /<img src="data:image\/png;base64,AA==" alt="Dekor">/);
  assert.match(output, /<a>Başlık<\/a>/);
});

test("static Canvas omits active markup, navigation and remote attributes", () => {
  const output = buildStaticCanvasPreview(`<head><meta http-equiv="refresh" content="2;url=/fixture"><base href="/fixture/"></head>
    <body><h2 onclick="void 0">Örnek</h2><script>void 0</script><iframe src="/fixture"></iframe>
    <img src="/fixture.png" srcset="/fixture.png 1x" alt="Görsel"><a href="/fixture">Bağlantı</a>
    <svg><foreignObject><p>Nested document</p></foreignObject><use href="/fixture.svg#tile"/></svg></body>`);
  assert.doesNotMatch(output, /<script|<iframe|<base|refresh|onclick|srcset|\/fixture|foreignObject|Nested document/i);
  assert.match(output, /<h2>Örnek<\/h2>/);
  assert.match(output, /<img alt="Görsel">/);
  assert.match(output, /<a>Bağlantı<\/a>/);
  assert.equal(buildStaticCanvasPreview("x".repeat(MAX_STATIC_PREVIEW_CHARS + 1)), null);
  assert.equal(canvasPreviewKind("HTML", "<div>useState()</div>"), "static");
  assert.equal(canvasPreviewKind("text", "<!-- Preview --><script>useState()</script>"), "static");
  assert.equal(canvasPreviewKind("markdown", "Örnek useState() açıklaması"), null);
  assert.equal(canvasPreviewKind("jsx", "<div>Örnek</div>"), "react");
});
