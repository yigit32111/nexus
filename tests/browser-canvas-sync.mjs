import assert from "node:assert/strict";

// Runs after the first successful manual upload to the simulated Canvas route.
export async function checkCanvasSync(page,base,editor,group){
 const editorPanel=page.locator(".canvas-panel");
 const cloudButton=name=>group.getByRole("button",{name,exact:true});
 const save=async()=>{
  page.once("dialog",dialog=>dialog.accept());
  await cloudButton("Buluta kaydet").click();
 };
 const routeUrl=base+"/api/canvas/cloud";
 const differs=group.getByText("Son bulut kopyasından farklı",{exact:true});
 const current=group.getByText("Bulut kopyası mevcut",{exact:true});
 const notice=page.locator(".notice-bar");
 const first="<h2>Kayda gönderilen</h2>", latest="<h2>Kayıt sırasında düzenlenen</h2>";
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 const delay=async route=>{await gate;await route.fallback()};
 await page.route(routeUrl,delay);
 let key;
 try{
  await editor.fill(first);
  await differs.waitFor();
  const submitted=page.waitForRequest(request=>request.method()==="POST"&&request.url()===routeUrl);
  await save();
  const request=await submitted;
  key="nexus_canvas_draft_v1_"+request.headers()["x-nexus-canvas-account"];
  assert.equal(request.postDataJSON().doc.content,first);
  await group.getByText("Bulut işlemi…").waitFor();
  await editor.fill(latest);
  release();
  await differs.waitFor();
  assert.equal(await editor.inputValue(),latest);
  assert.match(await notice.textContent(),/Son düzenlemelerin için yeniden buluta kaydet/u);
 }finally{
  release();
  await page.unroute(routeUrl,delay);
 }
 await save();
 await current.waitFor();

 const readDraft=()=>page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)).doc,key);
 const retry=editorPanel.getByRole("button",{name:"Kaydı tekrar dene"});
 async function failStorage(action){
  const previous=await readDraft();
  await page.evaluate(key=>{
   const write=Storage.prototype.setItem;
   window.restoreCanvasStorage=()=>{Storage.prototype.setItem=write;delete window.restoreCanvasStorage};
   Storage.prototype.setItem=function(name,value){
    if(this===sessionStorage&&name===key)throw new DOMException("Fixture","QuotaExceededError");
    return write.call(this,name,value);
   };
  },key);
  try{
   await action();
   await retry.waitFor();
   assert.match(await notice.textContent(),/Canvas sekme kaydı güncellenemedi/u);
   assert.deepEqual(await readDraft(),previous);
  }finally{
   await page.evaluate(()=>window.restoreCanvasStorage());
  }
  await retry.click();
  await retry.waitFor({state:"detached"});
  return readDraft();
 }
 const before=await readDraft();
 const saved=await failStorage(()=>editorPanel.getByTitle("Yeni sürüm kaydet").click());
 assert.equal(saved.content,latest);
 assert.equal(saved.versions.length,before.versions.length+1);
 await differs.waitFor();
 await editor.fill("<h2>Yeni yerel sürüm</h2>");
 const restored=await failStorage(async()=>{
  page.once("dialog",dialog=>dialog.accept());
  await cloudButton("Yükle").click();
 });
 assert.deepEqual(restored,before);
 assert.equal(await editor.inputValue(),latest);
 await current.waitFor();
 console.log("OK Canvas mid-upload edits, version mismatch, failed tab save and restore retries");
}
