import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGiftAction} from "../lib/billing/gift-policy.ts";
const userId="00000000-0000-4000-8000-000000000001";
const grant={action:"grant",userId,days:7,amount:500000,confirm:true};
test("gifts require an explicit bounded amount and duration",()=>{
 assert.deepEqual(parseGiftAction(grant),grant);
 for(const change of [{confirm:false},{days:0},{days:365},{amount:0},{amount:2000001},{amount:"500000"},{admin:true},{userId:"any"}])assert.equal(parseGiftAction({...grant,...change}),null);
 assert.deepEqual(parseGiftAction({action:"revoke",userId,confirm:true}),{action:"revoke",userId,confirm:true});
 assert.equal(parseGiftAction({action:"revoke",userId,confirm:true,amount:1}),null);
});
test("gift actions stay owner-only; paid chat uses a dedicated reservation and settlement",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("app/api/admin/gift-pro/route.ts");
 assert.match(route,/!isCoreOwnerId\(owner.id\)/);
 assert.match(route,/isCoreAdminId\(action.userId\)/);
 assert.match(route,/invalid_origin/);
 assert.match(route,/!giftEnabled\(\)/);
 const chat=read("app/api/chat/route.ts");
 assert.match(chat,/giftChoice\?"nexus_gift_pro_settle"/);
 assert.match(chat,/rpc\("nexus_gift_pro_reserve"/);
 const sql=read("supabase/setup/gift-pro-v1.sql");
 assert.doesNotMatch(sql,/insert into public.nexus_admin_model_access|update public.nexus_core_limits/i);
 assert.match(sql,/committed\+p_amount>g.allowance/);
 assert.match(sql,/own_cost\+p_amount>cfg.user_budget_microusd/);
 assert.match(sql,/all_cost\+p_amount>cfg.global_budget_microusd/);
});
