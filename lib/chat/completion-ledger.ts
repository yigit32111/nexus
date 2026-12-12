import "server-only";
import type {ReservationCallbacks} from "./reservation-policy";
import {settleKnownCost,type SettlementResult} from "../core/credit-settlement";
import {unexpectedFreeCost} from "../core/response-metrics";
import {noteUnexpectedFreeCost} from "../core/model-router";
import {reportedCost,reserveOwnerChat,reserveRequest} from "../core/budget";
import {createAdminClient} from "../../utils/supabase/admin";

type LedgerOptions={
 userId:string;requestId:string;paidChoice:boolean;giftChoice:boolean;complimentary:boolean;
 paidBudget?:number;useExtra:boolean;addStage:(stage:"billingSettlement",ms:number)=>void;
};
type Quote={model:{id:string};reserve:number};

/** Bind a single verified account and request ID for the complete reservation lifecycle. */
export function createCompletionLedger({userId,requestId,paidChoice,giftChoice,complimentary,paidBudget,useExtra,addStage}:LedgerOptions){
    async function settle(cost:unknown):Promise<SettlementResult>{
      const settlementStarted=Date.now();
      const result=await settleKnownCost(cost,async actual=>{
        const {error}=await createAdminClient().rpc(giftChoice?"nexus_gift_pro_settle":complimentary?"nexus_core_chat_settle":"nexus_billing_settle_tracked",{p_request:requestId,p_actual:actual}).abortSignal(AbortSignal.timeout(2500));
        return {error};
      });
      addStage("billingSettlement",Date.now()-settlementStarted);
      if(result!=="settled")console.error("NEXUS PAID SETTLEMENT UNRESOLVED",requestId,result);
      return result;
    }
    async function checkUnexpectedCost(usage:unknown,effectiveModel:string){
      const cost=reportedCost(usage);
      const freeAnomaly=unexpectedFreeCost(paidChoice,cost);
      if(freeAnomaly){await noteUnexpectedFreeCost(effectiveModel);console.error("NEXUS FREE MODEL COST ANOMALY",effectiveModel);}
      const capAnomaly=paidChoice&&cost!==undefined&&paidBudget!==undefined&&cost>paidBudget;
      if(capAnomaly)console.error("NEXUS CHAT REQUEST COST CAP OVERRUN");
      return freeAnomaly||capAnomaly;
    }
    const costWarning=paidChoice
      ?"Sağlayıcının bildirdiği gerçek maliyet bu istek için ayrılan bütçe tavanını aştı. Kullanım kaydı incelenmeli; otomatik tekrar yapılmadı."
      :"Ücretsiz model beklenmedik ücret bildirdi. Model geçici olarak devre dışı bırakıldı; sağlayıcı kullanım kaydı kontrol edilmeli.";
    function reservations(route:Quote):ReservationCallbacks{
      return {
        owner:()=>reserveOwnerChat(userId,paidChoice?requestId:null,paidChoice?route.reserve:0),
        gift:async()=>{
          const {data,error}=await createAdminClient().rpc("nexus_gift_pro_reserve",{p_user:userId,p_request:requestId,p_amount:route.reserve});
          if(error)throw error;
          return data===true;
        },
        wallet:async()=>{
          const {data,error}=await createAdminClient().rpc("nexus_billing_reserve_tracked",{
            p_user:userId,p_request:requestId,p_model:route.model.id,p_amount:route.reserve,p_extra:useExtra,
          });
          if(error)throw error;
          return Boolean(data);
        },
        complimentary:async()=>{
          const {data,error}=await createAdminClient().rpc("nexus_core_chat_reserve",{
            p_user:userId,p_request:requestId,p_amount:route.reserve,
          });
          if(error)throw error;
          return data===true;
        },
        free:()=>reserveRequest(userId,"chat",0),
      };
    }
    return {settle,checkUnexpectedCost,costWarning,reservations};
}
