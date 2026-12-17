import { parse, type DefaultTreeAdapterMap } from "parse5";

export const MAX_STATIC_PREVIEW_CHARS = 100_000;
export const MAX_INTERACTIVE_PREVIEW_CHARS = 100_000;
export type CanvasPreviewSource = {language:string;content:string};
export function interactiveCanvasApproved(approved:CanvasPreviewSource|null,current:CanvasPreviewSource){
 return approved!==null&&current.content.length<=MAX_INTERACTIVE_PREVIEW_CHARS&&approved.language===current.language&&approved.content===current.content;
}
export function canvasShareUrl(value:unknown,origin:string):string|null{
 if(!value||typeof value!=="object")return null;
 const row=value as Record<string,unknown>;
 if(typeof row.shareId!=="string"||!/^[0-9a-f]{32}$/.test(row.shareId)||typeof row.url!=="string")return null;
 try{
  const url=new URL(row.url);
  if(url.origin!==new URL(origin).origin||url.username||url.password||url.search||url.hash||url.pathname!=="/share/"+row.shareId)return null;
  return url.href;
 }catch{return null;}
}

const htmlTags = new Set("body main article aside section header footer address nav div span p h1 h2 h3 h4 h5 h6 strong b em i u small s del ins sub sup mark kbd samp code pre blockquote q ul ol li dl dt dd figure figcaption details summary table caption thead tbody tfoot tr th td colgroup col time abbr a button label img br hr wbr".split(" "));
const svgTags = new Set("svg g defs symbol use text tspan title desc path rect circle ellipse line polyline polygon image linearGradient radialGradient stop clipPath mask pattern".split(" "));
const voidTags = new Set(["img", "br", "hr", "wbr", "col"]);
const commonAttrs = new Set("class id style title lang dir role width height".split(" "));
const htmlAttrs = new Set("alt colspan rowspan scope open start reversed datetime span".split(" "));
const svgAttrs = new Set("viewBox preserveAspectRatio x y x1 x2 y1 y2 cx cy r rx ry d points transform fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-opacity opacity clip-path clip-rule mask text-anchor font-family font-size font-weight dominant-baseline dx dy rotate offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits fx fy fr".split(" "));
const raster = /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z\d+/]+={0,2}$/i;
const policy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

type PreviewNode = DefaultTreeAdapterMap["childNode"];
// Encode each original character once, with separate text/attribute contexts.
const entities:Record<string,string>={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"};
const escapeText=(text:string)=>text.replace(/[&<>]/g,ch=>entities[ch]);
const escapeAttribute=(text:string)=>text.replace(/[&<>"]/g,ch=>entities[ch]);

export function canvasPreviewKind(language: string, source: string): "static" | "react" | null {
  const lang = language.trim().toLowerCase();
  if (["html", "svg", "xml"].includes(lang)) return "static";
  if (["jsx", "tsx", "react"].includes(lang)) return "react";
  if (source.trimStart().startsWith("<")) return "static";
  if (["js", "ts", "javascript", "typescript"].includes(lang) &&
      /export\s+default\s+function|useState\s*\(|import\s+.*from\s+['"]react['"]/.test(source)) return "react";
  return null;
}

function render(node: PreviewNode, depth = 0): string {
  if (depth > 80) return "";
  if ("value" in node) return escapeText(node.value);
  if (!("tagName" in node)) return "";
  const { tagName: tag, attrs, childNodes } = node;
  const svg = node.namespaceURI === "http://www.w3.org/2000/svg";
  const html = node.namespaceURI === "http://www.w3.org/1999/xhtml";
  if (html && tag === "style") {
    const css = childNodes.map(child => "value" in child ? child.value : "").join("");
    return /<\/style/i.test(css) ? "" : `<style>${css}</style>`;
  }
  if (!(svg && svgTags.has(tag)) && !(html && htmlTags.has(tag))) return "";

  const safeAttrs = attrs.flatMap(({ name, value, prefix }) => {
    const global = commonAttrs.has(name) || /^aria-[a-z-]+$/.test(name);
    const presentation = (svg ? svgAttrs : htmlAttrs).has(name);
    const image = ((tag === "img" && name === "src") || (tag === "image" && name === "href")) && raster.test(value);
    const fragment = tag === "use" && name === "href" && /^#[\w.-]+$/.test(value);
    if (prefix || !(global || presentation || image || fragment)) return [];
    return [` ${name}="${escapeAttribute(value)}"`];
  }).join("");
  const open = `<${tag}${safeAttrs}>`;
  if (html && voidTags.has(tag)) return open;
  return open + childNodes.map(child => render(child, depth + 1)).join("") + `</${tag}>`;
}

export function buildStaticCanvasPreview(source: string): string | null {
  if (source.length > MAX_STATIC_PREVIEW_CHARS) return null;
  const document = parse(source);
  const root = document.childNodes.find(node => "tagName" in node && node.tagName === "html");
  if (!root || !("childNodes" in root)) return null;
  const head = root.childNodes.find(node => "tagName" in node && node.tagName === "head");
  const body = root.childNodes.find(node => "tagName" in node && node.tagName === "body");
  const styles = head && "childNodes" in head ? head.childNodes.map(node => render(node)).join("") : "";
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width, initial-scale=1">${styles}</head>${body ? render(body) : "<body></body>"}</html>`;
}
