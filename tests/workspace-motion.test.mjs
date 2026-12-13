import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = (path) => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const css = read("app/nexus-workspace-motion.css");

test("workspace motion loads after mobile and chat styles",()=>{
  const layout=read("app/layout.tsx");
  const index=layout.indexOf('import "./nexus-workspace-motion.css";');
  assert.ok(index>layout.indexOf('import "./nexus-chat.css";'));
  assert.ok(index>layout.indexOf('import "./nexus-mobile.css";'));
});
test("send button style excludes the stop action and disabled buttons",()=>{
  assert.match(css,/\.composer-send button:not\(\.stop-button\):not\(:disabled\)/);
});
test("motion respects the operating system preference",()=>{
  assert.match(css,/@media\(prefers-reduced-motion:no-preference\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/animation:none!important/);
  assert.match(css,/transition:none!important/);
});
test("motion styles do not change workspace scroll or overlay stacking",()=>{
  const stripped=css.replace(/\/\*[\s\S]*?\*\//g,"");
  assert.doesNotMatch(stripped,/(?:^|[;{])\s*(?:position|z-index|overflow(?:-x|-y)?|pointer-events|display)\s*:/m);
});
test("icon actions have explicit localized names",()=>{
  const composer=read("components/Composer.tsx");
  const topbar=read("components/TopBar.tsx");
  for(const label of ["Gönder","Durdur"]) assert.ok(composer.includes('aria-label={t("'+label+'")}'));
  for(const label of ["Menü","Temayı değiştir","Sohbeti dışa aktar"]) assert.ok(topbar.includes('aria-label={t("'+label+'")}'));
});
