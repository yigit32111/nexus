import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("mobile redesign is opt-in through viewport width and keeps desktop shell",()=>{
 const css=read("app/nexus-mobile.css");
 assert.match(css,/\.nexus-mobile-nav\{display:none\}\s*@media\(max-width:820px\)/);
 assert.match(css,/\.nexus-app \.nexus-mobile-nav\{order:3;flex:0 0 auto;display:grid/);
 assert.match(css,/env\(safe-area-inset-bottom\)/);
 assert.match(read("app/layout.tsx"),/import "\.\/nexus-mobile\.css"/);
});
test("mobile controls use the real existing application actions",()=>{
 const nav=read("components/NexusMobileNav.tsx"), page=read("app/ChatWorkspace.tsx");
 for(const action of ["onHistory","onNew","onAccount"])assert.ok(nav.includes("onClick={"+action+"}"));
 assert.match(nav,/href="\/workspace"/);
 assert.match(nav,/disabled=\{busy\}/);
 assert.ok(page.includes('onNew={()=>{setSearch("");setMobileMenu(false);createChat();}}'));
 assert.match(page,/setSettingsTab\("account"\);setShowSettings\(true\)/);
});
test("keyboard handling uses visual viewport only for mobile editing and does not intercept pinch zoom",()=>{
 const nav=read("components/NexusMobileNav.tsx");
 assert.match(nav,/window\.visualViewport/);
 assert.match(nav,/media\.matches&&editing&&Math\.abs\(viewport\.scale-1\)<0\.02/);
 assert.match(nav,/removeEventListener\("resize",update\)/);
 assert.match(read("app/nexus-mobile.css"),/\.nexus-app\.mobile-keyboard \.nexus-mobile-nav,\.nexus-app\.mobile-keyboard \.nexus-home-actions\{display:none\}/);
});
