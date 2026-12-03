import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseImageInventory,imageDeletionEnabled,verifiedObjectAbsent} from "../lib/providers/image-management.ts";
const id="00000000-0000-4000-8000-000000000001";
const row={asset_id:id,asset_state:"stored",asset_bytes:1024,reference_count:0,inventory_complete:true};
test("only complete unreferenced stored assets can be selected",()=>{
 assert.equal(parseImageInventory([row])[0].canDelete,true);
 for(const patch of [{reference_count:2},{asset_state:"reserved"},{inventory_complete:false,reference_count:null}]){
  assert.equal(parseImageInventory([{...row,...patch}])[0].canDelete,false);
 }
});
test("malformed or duplicate inventories fail closed",()=>{
 for(const rows of [[row,row],[{...row,asset_id:"../secret"}],[{...row,reference_count:null}],[{...row,inventory_complete:false}],[{...row,asset_bytes:-1}],[{...row,asset_state:"unknown"}]])assert.equal(parseImageInventory(rows),null);
});
test("exact object absence requires a complete bounded listing",()=>{
 assert.equal(verifiedObjectAbsent([],id+".jpg"),true);
 assert.equal(verifiedObjectAbsent([{name:id+".jpg"}],id+".jpg"),false);
 assert.equal(verifiedObjectAbsent(Array.from({length:100},()=>({name:"other"})),id+".jpg"),false);
 assert.equal(verifiedObjectAbsent([{}],id+".jpg"),false);
 assert.equal(verifiedObjectAbsent(null,id+".jpg"),false);
 assert.equal(imageDeletionEnabled({}),false);
 assert.equal(imageDeletionEnabled({NEXUS_IMAGE_STORAGE_DELETE_ENABLED:"true"}),true);
});
test("management endpoints scope inventory and deletion to verified owner",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("app/api/admin/image-assets/route.ts");
 assert.match(route,/ownerImageInventory\(user.id\)/);
 assert.match(route,/removeOwnerImage\(user.id,id\)/);
 assert.match(route,/validSpecialOrigin\(req/);
 assert.match(route,/!imageDeletionEnabled\(process.env\)/);
 assert.match(route,/parseImageDeleteRequest\(body.value\)/);
 const server=read("lib/providers/image-management-server.ts");
 assert.match(server,/imageAssetPath\(ownerId,assetId\)/);
 assert.match(server,/store.remove\(\[path\]\)/);
 assert.match(server,/verifiedObjectAbsent\(data,filename\)/);
 assert.doesNotMatch(server,/requestProviderImage|\.emptyBucket\(/);
 assert.match(read("app/admin/page.tsx"),/isCoreOwnerId\(admin.id\)&&<ImageAssetManagement\/>/);
});
