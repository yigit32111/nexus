import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("dashboard uses neutral surfaces and gold chart, navigation and filter accents",()=>{
 const css=read("app/dashboard/panel.module.css");
 assert.match(css,/\.shell\{min-height:100dvh;background:#080808/);
 assert.match(css,/\.ranges button\[aria-pressed=true\]\{background:#ffd500;color:#080808/);
 assert.match(css,/\.bar\{width:100%;background:#ffd500/);
 assert.match(css,/\.track i\{display:block;height:100%;background:#ffd500/);
 assert.match(css,/\.sidebar nav button\[aria-current=page\][^{]*\{[^}]*#ffe36b/);
 assert.doesNotMatch(css,/#(?:709cff|6e9aff|25344f|2c3b58|85a9ff|10141c|12151d|090b10)\b/i);
});
test("home has no right rail while management and help remain accessible",()=>{
 const home=read("app/ChatWorkspace.tsx"),actions=read("components/NexusHomeActions.tsx"),sidebar=read("components/Sidebar.tsx"),settings=read("components/SettingsModal.tsx"),help=read("app/help/HelpContent.tsx");
 assert.doesNotMatch(home,/NexusHomeRail/);
 assert.doesNotMatch(actions,/NexusHomeRail|nexus-rail/);
 assert.match(sidebar,/isAdmin&&<Link href="\/admin"/);
 for(const href of ["/workspace","/dashboard","/help"])assert.ok(sidebar.includes('href="'+href+'"'),href);
 assert.ok(settings.includes('"/plans"'));
 for(const id of ["faq","support-tickets"])assert.ok(help.includes(id),id);
 const css=read("app/nexus-brand.css");
 assert.doesNotMatch(css,/\.nexus-rail/);
 assert.match(css,/\.brand-home\{min-width:0;overflow-x:hidden;overflow-y:auto\}/);
});
