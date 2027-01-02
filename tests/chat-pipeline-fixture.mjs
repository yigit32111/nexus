import {build} from "esbuild";

// Exercise the real POST through both transports. Nothing in this bundle can
// use the machine's provider configuration or fetch a remote completion.
export async function buildChatFixture({observe=false,routerV2=false,cacheOwner=""}={}){
const bundle = await build({
  stdin: {resolveDir:process.cwd(), contents:`
    export {POST} from "./app/api/chat/route.ts";
    export {withJobDeadline} from "./lib/chat/job-limits.ts";
    export {fixture} from "chat-fixture";
    ${routerV2?'export {routingSnapshot} from "./lib/core/routing-window.ts";':""}
    ${observe?'export {chatPerformance} from "./lib/chat/performance.ts";':""}
  `},
  platform:"node", format:"esm", write:false, bundle:true,
  define:{"process.env":JSON.stringify({OPENROUTER_API_KEY:"fixture",NEXUS_PAID_STREAMING_ENABLED:"true",NEXUS_ADMIN_USER_ID:cacheOwner,...(routerV2?{NEXUS_ROUTER_V2:"shadow",NEXUS_PROMPT_COMPRESSION_V2:"true"}:{})})},
  banner:{js:'const fetch = () => { throw Error("Unexpected network request"); };'},
  plugins:[{name:"chat-fixtures", setup(builder){
    builder.onResolve({filter:/^(.*\/billing\/work-access|chat-fixture|^\.\/(gift-pro|server)$|next\/server|server-only|.*\/utils\/supabase\/(admin|server)|.*\/core\/(model-router|persistent-model-health|pdf-text)|.*\/billing\/(server|gift-pro))$/},
      ()=>({path:"fixture",namespace:"fixture"}));
    builder.onResolve({filter:/\/provider-request$/},()=>({path:"provider",namespace:"fixture"}));
    builder.onLoad({filter:/^provider$/,namespace:"fixture"},()=>({resolveDir:process.cwd(),contents:`
      import {fixture} from "chat-fixture";
      export const providerCompletionTimeout = () => 30000;
      export async function requestProviderCompletion(options) {
        fixture.events.push("provider");
        fixture.requests.push(options);
        return fixture.response();
      }
    `}));
    builder.onLoad({filter:/^fixture$/,namespace:"fixture"},()=>({contents:`
     export const hasWorkAccess=async()=>true;
     export const workRequired=()=>Response.json({code:"subscription_required"},{status:403});

      export const fixture = {};
      export const NextResponse = Response;
      export const createClient = () => ({
        auth:{getUser:async()=>({data:{user:fixture.user}})},
        from:table=>{
          if(table!=="nexus_user_settings"||!fixture.settings)throw Error("Unexpected database read");
          return {select(){return this},eq(k,v){fixture.settingsReads.push([k,v]);return this},
            abortSignal(){return this},async maybeSingle(){return fixture.settings}};
        }
      });
      export const createAdminClient = () => ({
        from:table=>fixture.adminFrom(table),
        rpc: (name,args) => {
          if(name==="nexus_free_trial")return fixture.trial?.(args)??{data:-2};
          if(name.startsWith("nexus_contribution_"))return fixture.contribution?.(name,args)??{error:true};
          if(name==="nexus_core_chat_remaining") return {data:700000};
          if(name==="nexus_billing_settle_tracked") return {
            abortSignal:async()=>{fixture.settlements.push(args);return {error:null};}
          };
          fixture.events.push(name);
          fixture.reservations.push(args);
          fixture.onReserve?.();
          return {data: fixture.allow};
        }
      });
      export const writeUsageLog = async row => {
        await new Promise(resolve=>setImmediate(resolve));
        fixture.logs.push(row);
        fixture.logged?.();
      };
      export const createRequestBillingReader = () => ({
        balance:async()=>({pro:fixture.pro,monthly:fixture.pro?500000:0,extra:fixture.extra??0}),
        billingAvailability:async()=>({premiumModels:[{id:"fixture/paid"}],budget:600000}),
      });
      export const giftEnabled = () => true;
      export const inactiveGift = {active:false};
      export const giftStatus = async () => inactiveGift;
      export const giftAvailability = async () => null;
      export const getFreeCatalog = async () => [];
      export const routeModel = async input => {
        fixture.events.push("route");
        fixture.routes.push(input);
        const price = {prompt:fixture.price,completion:0,image:0,request:0};
        const paid=input.requested==="fixture/paid";
        return {hasFallback:fixture.backup,model:{id:paid?"fixture/paid":input.exclude&&fixture.backup?"fixture/backup":"fixture/free",...price},reserve:paid?200:0,maxPrice:fixture.maxPrice??price,maxCompletionTokens:1024};
      };
      export const noteFreeRateLimit = () => {};
      export const noteUnexpectedFreeCost = () => {};
      export const notePlannerOutcome = () => {};
      export const observeModelHealth = async () => {};
      export const PDF_PAGE_LIMIT = 10;
      export const extractPdfText = () => {throw Error("Unexpected PDF")};
      export const extractPdfPages = extractPdfText;
    `}));
  }}],
});
return import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
}
export const usage = {cost:0,prompt_tokens:12,completion_tokens:3};
export const answer = {content:"Merhaba!",reasoning:"internal"};
export const request = (body={},signal) => new Request("https://fixture.invalid/api/chat", {
  method:"POST",signal,headers:{"Content-Type":"application/json"},
  body:JSON.stringify({messages:[{role:"user",content:"Merhaba"}],stream:false,...body}),
});
export function resetChatFixture(fixture){
  Object.assign(fixture,{
    user:{id:crypto.randomUUID()},settings:null,settingsReads:[],events:[],requests:[],routes:[],logs:[],reservations:[],
    allow:true,backup:false,price:0,maxPrice:undefined,onReserve:null,pro:false,settlements:[],logged:null,
    response:()=>Response.json({choices:[{message:answer,finish_reason:"stop"}],usage}),
  });
}
