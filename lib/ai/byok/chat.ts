import "server-only";
import {answerCorrection,answerPolicy} from "../../core/answer-quality";
import {accountJson} from "../../core/account-http";
import {CHAT_ACCOUNT_HEADER} from "../../chat/turn-ownership";
import {createAdapter,estimateCost} from "../providers/adapter";
import {failure,messages,personalTarget,PersonalError,uuid,type Turn,type Usage} from "../types";
import {allowed,connections,database,flagsOf,readCredential} from "./store";
import {ceiling,quote} from "./policy";
import {configured} from "./vault";

export async function personalChat(req:Request,user:string,body:Record<string,unknown>,history:Turn[]){
 const en=body.language==="en";
 const target=personalTarget(body.model);
 const requestId=body.personalRequestId;
 const started=Date.now();
 const usage:Usage={};
 const reject=(e:unknown)=>{
  const code=failure(e);
  return accountJson({code,error:messages[code][en?1:0]},code==="RATE_LIMIT_EXCEEDED"?429:400);
 };
 try{
  if(req.headers.get(CHAT_ACCOUNT_HEADER)!==user)throw new PersonalError("ACCOUNT_MISMATCH");
  if(!target||!configured(process.env)||!uuid(requestId))throw new PersonalError("CONNECTION_DISABLED");
  if(body.funding!=="personal_api"||body.recipient!==target.provider||(body.consent!=="history"&&body.consent!=="latest")||
   history.at(-1)?.role!=="user"||body.projectId||body.memory||body.preferences||body.gemId||body.comparison||body.attachments||body.useExtra)
   throw new PersonalError("UNSUPPORTED_CAPABILITY");
  const query=history.at(-1)!.content;
  const review=answerPolicy(query).review;
  const turns=body.consent==="history"?history:history.slice(-1);
  const db=database();
  const [flags,rows]=await Promise.all([flagsOf(db),connections(db,user)]);
  const row=rows.find(r=>r.id===target.id&&r.provider===target.provider);
  if(!row?.enabled||row.status!=="CONNECTED"||!allowed(flags).includes(row.provider))throw new PersonalError("CONNECTION_DISABLED");
  const model=row.models.find(m=>m.id===target.model);
  if(!model)throw new PersonalError("MODEL_NOT_FOUND");
  const upper=ceiling(row.provider,model.id,process.env.NEXUS_BYOK_RATES);
  const reserved=quote(upper,turns,model.context);
  if(!upper&&row.budget&&[row.budget.daily,row.budget.monthly,row.budget.perRequest].some(n=>n!==null))
   throw new PersonalError("PRICE_UNAVAILABLE");
  const key=await readCredential(db,row);
  req.signal.throwIfAborted();
  const result=await db.rpc("nexus_byok_reserve",{p_user:user,p_request:requestId,p_id:row.id,p_revision:row.revision,p_model:model.id,p_quote:reserved});
  if(result.error||!["OK","WARN"].includes(result.data)){
   if(result.data==="DUPLICATE")return accountJson({code:"DUPLICATE",error:en?"Already submitted.":"İstek daha önce gönderildi."},409);
   throw new PersonalError(result.data==="BUDGET_EXCEEDED"?"BUDGET_EXCEEDED":result.data==="RATE_LIMIT_EXCEEDED"?"RATE_LIMIT_EXCEEDED":"CONNECTION_DISABLED");
  }
  const adapter=createAdapter(row.provider,key,req.signal);
  const warning=result.data==="WARN"?(en?"Personal spending threshold reached.":"Kişisel harcama uyarı eşiğine ulaştın."):undefined;
  let settlementStarted=false;
  const finish=async(status:string)=>{
   // Never reclassify a completed generation when the final DB write or
   // downstream transport fails. Unconfirmed holds remain pending.
   if(settlementStarted)return;
   settlementStarted=true;
   const estimated=estimateCost(upper??model.rate,usage.input,usage.output);
   const rejected=["INVALID_API_KEY","REVOKED_API_KEY","INSUFFICIENT_BALANCE","RATE_LIMIT_EXCEEDED","MODEL_ACCESS_DENIED","MODEL_NOT_FOUND"].includes(status);
   const data={status,estimated:status==="success"?estimated:rejected?0:null,reported:usage.reported,
    input_tokens:usage.input,output_tokens:usage.output,cached_tokens:usage.cached,latency_ms:Date.now()-started};
   const saved=await db.from("nexus_byok_usage").update(data).eq("user_id",user).eq("request_id",requestId).eq("status","pending");
   if(saved.error)console.error("BYOK_USAGE_PENDING");
   if(status==="INVALID_API_KEY"||status==="REVOKED_API_KEY"){
    await db.from("nexus_provider_connections").update({status}).eq("user_id",user).eq("id",row.id).eq("revision",row.revision);
   }
  };
  const metrics=()=>({model:body.model,promptTokens:usage.input,completionTokens:usage.output,cachedTokens:usage.cached,latencyMs:Date.now()-started});
  try{
   req.signal.throwIfAborted();
   if(body.stream===false){
    const res=await adapter.createCompletion(model.id,turns);
    Object.assign(usage,res.usage);
    if(!res.text)throw new PersonalError("STREAM_INTERRUPTED");
    await finish("success");
    return accountJson({model:body.model,reply:answerCorrection(query,res.text)??res.text,usage:metrics(),completionNotice:warning,completionStatus:res.limited?"length":"complete"});
   }
   const iterator=adapter.createStreamingCompletion(model.id,turns);
   let current=await iterator.next();
   if(current.done)throw new PersonalError("STREAM_INTERRUPTED");
   const encoder=new TextEncoder();
   let closed=false,limited=false,chars=0;
   const buffered:string[]=[];
   const stream=new ReadableStream({
    async start(controller){
     const send=(frame:object|string)=>{if(!closed)controller.enqueue(encoder.encode("data: "+(typeof frame==="string"?frame:JSON.stringify(frame))+"\n\n"));};
     try{
      send({type:"response_model",model:body.model});
      if(warning)send({type:"completion_notice",text:warning});
      while(!current.done){
       const frame=current.value;
       limited||=frame.limited;
       // Streaming counters are cumulative. Empty or zero placeholders on
       // later frames must not erase previously reported consumption.
       for(const field of ["input","output","cached","reported"] as const){
        const count=frame.usage[field];
        if(count!==undefined)usage[field]=Math.max(count,usage[field]??0);
       }
       chars+=frame.text.length;
       if(chars>1048576||closed)throw new PersonalError("STREAM_INTERRUPTED");
       if(review)buffered.push(frame.text);
       else if(frame.text)send({type:"content",text:frame.text});
       current=await iterator.next();
      }
      if(!chars||closed||req.signal.aborted)throw new PersonalError("STREAM_INTERRUPTED");
      await finish("success");
      if(review){
       const text=buffered.join("");
       send({type:"content",text:answerCorrection(query,text)??text});
      }
      send({type:"usage",usage:metrics()});
      send({type:"completion_status",status:limited?"length":"complete"});
      send("[DONE]");
     }catch{
      await finish("STREAM_INTERRUPTED").catch(()=>{});
      send({type:"error"});
     }finally{
      adapter.cancelRequest();
      await iterator.return(undefined).catch(()=>{});
      if(!closed)controller.close();
     }
    },
    cancel(){closed=true;adapter.cancelRequest();},
   });
   return new Response(stream,{headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"private, no-store","X-Accel-Buffering":"no"}});
  }catch(e){
   adapter.cancelRequest();
   await finish(failure(e)).catch(()=>{});
   return reject(e);
  }
 }catch(e){return reject(e);}
}
