import assert from "node:assert/strict";

export async function checkWorkRecovery(context, base, user, render) {
  const page=await context.newPage();
  const id="16c64485-6304-4251-b679-3e5bb31ec672";
  const task={id,topic:"Sunucudaki çalışma",output:"txt",updatedAt:123,steps:[
    {instruction:"Plan",reply:"Tamamlanan plan",model:"fixture"},
    {instruction:"Write"},
  ]};
  let job={id,status:"interrupted",task,expires_at:new Date().toISOString(),mode:"remaining"};
  let release;
  const delayed=new Promise(resolve=>{release=resolve;});
  const posts=[];
  const reads=[];
  try{
    await page.route(base+"/workspace",render);
    let plan="free";
    for(const path of ["status","models"])await page.route(base+"/api/"+path,route=>route.fulfill({json:{accountId:user.id,plan,models:[],configured:true,model:"auto"}}));
    await page.route("https://example.supabase.co/**",route=>route.fulfill({
      json:route.request().url().includes("/auth/v1/user")?user:[],
    }));
    await page.route(base+"/api/work/jobs",async route=>{
      const req=route.request();
      assert.equal(req.headers()["x-nexus-account"],user.id);
      if(req.method()==="POST"){
        const body=req.postDataJSON();
        posts.push(body);
        job={...job,id:body.id,status:"running",task:{...task,id:body.id,updatedAt:124}};
        // The server committed the new ID, but the client lost the acknowledgement.
        return route.abort("failed");
      }
      reads.push(req.headers()["x-nexus-work-version"]);
      if(reads.length===1)await delayed;
      if(reads.length===3)return route.fulfill({json:{unchanged:true}});
      if(reads.length>=4)job={...job,status:"completed",task:{...job.task,updatedAt:125,
        steps:[task.steps[0],{instruction:"Write",reply:"Son aşama kaydedildi",model:"fixture"}]}};
      return route.fulfill({json:{job}});
    });
    await page.goto(base+"/workspace#workflow");
    await page.getByRole("dialog",{name:"Çalışma modu için abonelik gerekiyor"}).waitFor();
    assert.equal(await page.getByRole("textbox",{name:"Konu",exact:true}).count(),0);
    assert.equal(reads.length,0);
    assert.equal(posts.length,0);
    console.log("OK Free account cannot restore a Work job");
    await page.waitForURL(base+"/#workflow");
    plan="pro";
    await page.goto(base+"/workspace#workflow");
    const input=page.getByRole("textbox",{name:"Konu",exact:true});
    await input.fill("Yerel düzenleme");
    release();
    const open=page.getByRole("button",{name:"Sunucudaki görevi aç"});
    await open.waitFor();
    assert.equal(await input.inputValue(),"Yerel düzenleme");
    page.once("dialog",d=>d.accept());
    await open.click();
    await page.getByText("Tamamlanan plan",{exact:true}).waitFor();
    const retry=page.getByRole("button",{name:"Aşamayı tekrar dene"});
    page.once("dialog",d=>d.dismiss());
    await retry.click();
    assert.equal(posts.length,0);
    page.once("dialog",d=>d.accept());
    await retry.click();
    await page.getByText(/Görev sunucuda çalışıyor/).waitFor();
    assert.equal(posts.length,1);
    assert.equal(posts[0].action,"resume");
    assert.equal(posts[0].previous,id);
    assert.equal(posts[0].confirmRetry,true);
    assert.equal(posts[0].task,undefined);
    await page.getByText(/2\/2 aşama tamamlandı/).waitFor();
    assert.ok(reads[2]?.startsWith(posts[0].id+":running:"));
    assert.equal(posts.length,1);
    assert.equal(await input.inputValue(),task.topic);
    assert.equal(await page.getByText("Tamamlanan plan",{exact:true}).count(),1);
    console.log("OK Work preserves local edits, confirms retry, reconnects after lost POST, and finishes without replay");
  }finally{
    release();
    await page.close();
  }
}
