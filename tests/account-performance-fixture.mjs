// Real account routes and billing checks. Inject only storage, auth and model catalog I/O.
import {build} from "esbuild";

const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {GET as status} from "./app/api/status/route";
    export {GET as models} from "./app/api/models/route";
    export {db} from "fixture";
  `},
  platform:"node",format:"esm",write:false,bundle:true,
  banner:{js:'const fetch=()=>{throw Error("Unexpected network request")};'},
  define:{"process.env":JSON.stringify({
    NEXUS_BILLING_MODE:"live",NEXUS_GIFT_PRO_ENABLED:"true",OPENROUTER_API_KEY:"fixture",
    LEMON_API_KEY:"fixture",LEMON_STORE_ID:"fixture",LEMON_WEBHOOK_SECRET:"fixture",
    LEMON_VARIANT_PRO:"1",LEMON_VARIANT_PLUS:"2",LEMON_VARIANT_EXTRA:"3",
  })},
  plugins:[{name:"account-fixture",setup(builder){
    builder.onResolve({filter:/^(fixture|server-only|.*\/utils\/supabase\/(admin|server)|.*\/core\/model-router)$/},
      ()=>({path:"fixture",namespace:"stub"}));
    builder.onLoad({filter:/.*/,namespace:"stub"},()=>({contents:`
      export const db={};
      export const createClient=()=>({auth:{getUser:async()=>({data:{user:db.user}})}});
      export const createAdminClient=()=>({
        rpc:(name,args)=>db.read(name,args.p_user),
        from:table=>({select:fields=>({eq:()=>({
          maybeSingle:()=>db.read(table),single:()=>db.read(table,fields)
        })})})
      });
      export const getFreeCatalog=async()=>[];
      export const getPremiumCatalog=async()=>[{id:"fixture/premium",prompt:1,completion:1}];
    `}));
  }}],
});
export const {status,models,db}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

export function resetAccountFixture({pro=true,gift=true,mode="live",wait=()=>{}}={}){
  const reads=[];
  db.user={id:"00000000-0000-4000-8000-000000000042"};
  db.read=async(name,arg)=>{
    reads.push([name,arg]);
    await wait(name,arg);
    switch(name){
      case "nexus_billing_environment":return {data:{mode}};
      case "nexus_billing_balance":return {data:{pro,monthly:200000,extra:0,pending:0,spendable:40000,monthlyAllowance:2000000}};
      case "nexus_gift_pro_status":return {data:{active:gift,remaining:200000,expiresAt:"2099-01-01T00:00:00Z"}};
      case "nexus_core_limits":return {data:{paid_enabled:true,user_budget_microusd:200000}};
      default:throw Error("Unexpected database query");
    }
  };
  return reads;
}
