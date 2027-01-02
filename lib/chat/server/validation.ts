import type {createFreeTrial} from "../../billing/free-trial";
import {screenTurn} from "../../cache/contribution-policy";
import {needsWork} from "../../core/work-access";
import {hasWorkAccess,workRequired} from "../../billing/work-access";
import {needsMemorySettings,memoryConsent} from "../../workspace/memory-consent";
import {referencesPrivateProject} from "../../core/research-scope";
import {readMemorySettings} from "../memory-service";
import {matchesChatOwner} from "../turn-ownership";
import {fail} from "../route-error";
import {parseChatTarget} from "../request-target";
import type {createChatTimings} from "../timings";
import {parseChatHistory} from "../request-history";
import {chatRateDecision} from "../../core/distributed-rate-gate";
import {FixedWindowRateGate} from "../../core/fixed-window-rate-gate";
import {MAX_ATTACHMENTS, type Attachment} from "../../core/chat-attachments";
import {readJsonLimited} from "../../core/request-guard";
import {asksForDeveloper, developerCreditResponse} from "../../core/developer-credit";
import {NextRequest, NextResponse} from "next/server";
import {createClient} from "../../../utils/supabase/server";

type SafeMessage = { role: "user" | "assistant"; content: string | any[] };

const rateGate = new FixedWindowRateGate();

export async function validateChatRequest(
  req: NextRequest,
  timings: ReturnType<typeof createChatTimings>,
  requestStarted: number,
  requestId: string,
  trial: ReturnType<typeof createFreeTrial>,
) {
  const {timed} = timings;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await timed("auth",()=>supabase.auth.getUser());
  if (authError || !user) return fail("Devam etmek için hesabına giriş yap.", 401);

  if(!matchesChatOwner(user.id,req.headers))return fail("Oturum değişti. Sayfayı yenile.",409,"account_changed");

  const rateDecision=await timed("rateGate",()=>chatRateDecision(user.id,process.env,rateGate,req.signal));
  if(rateDecision==="unavailable")return fail("İstek kontrolü geçici olarak kullanılamıyor.",503);
  if (rateDecision==="limited") {
    return fail("Çok fazla istek gönderildi. Lütfen bir dakika bekleyip tekrar dene.", 429);
  }

  const parsedBody=await timed("requestBody",()=>readJsonLimited(req,25165824));
  if(!parsedBody.ok)return NextResponse.json({error:parsedBody.error},{status:parsedBody.status});
  const body=parsedBody.value;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("İstek biçimi geçersiz.");
  }

  if(!matchesChatOwner(user.id,req.headers,body.preferences))return fail("Oturum değişti. Sayfayı yenile.",409,"account_changed");

  if(needsWork(body)&&!await hasWorkAccess(user.id))return workRequired();
  const history=parseChatHistory(body.messages);
  if(!history.ok)return fail(history.error,history.status);
  // Resolve personal funding before planner, memory, cache or platform reservations.
  if(body.funding!==undefined||body.personalRequestId!==undefined||String(body.model??"").trim().startsWith("byok/")){
    if(user.is_anonymous)return fail("Oturum gerekli.",401);
    const {personalChat}=await import("../../ai/byok/chat");
    return personalChat(req,user.id,body,history.messages);
  }
  const messages:SafeMessage[]=history.messages;
  const lastUserIndex=history.lastUserIndex;
  const latestUserQuery=history.latestUserQuery;

  const attachments: Attachment[] = Array.isArray(body.attachments) ? body.attachments : [];
  if (attachments.length > MAX_ATTACHMENTS) {
    return fail(`Bir mesajda en fazla ${MAX_ATTACHMENTS} dosya ekleyebilirsin.`);
  }
  if (body.preferences?.webSearch !== true && !attachments.length && body.comparison !== true &&
      lastUserIndex === messages.length - 1 && asksForDeveloper(latestUserQuery)) {
    return developerCreditResponse(body.stream !== false);
  }
  const target=parseChatTarget(body);
  if(!target.ok)return fail(target.error);
  const {projectId,chatId,model}=target;
  const denied=await trial.admit(user.id,model,body.useExtra===true && body.comparison!==true);
  if(denied)return denied;
  const preferences =
    body.preferences && typeof body.preferences === "object" ? {...body.preferences} : {};
  // The engine checks the audience for exact replies separately from the
  // opt-in public Auto catalog. A hit returns before planning or billing.
  if(!user.is_anonymous&&(preferences.ownerQuickReply===true||process.env.NEXUS_GLOBAL_CACHE_ENABLED==="true")){
    const cached=await import("../../cache/engine").then(({cachedAnswer})=>cachedAnswer(user.id,body,req.signal)).catch(()=>undefined);
    if(cached)return cached;
  }
  // Check the original context before memory consent sanitizes the request.
  const contribution=!user.is_anonymous && req.headers.get("X-Nexus-Chat-Account")===user.id ? screenTurn(body) : undefined;
  const wantsMemory=needsMemorySettings(preferences,body.memory,body.messages.length);
  const memorySettings=wantsMemory?await timed("memoryRead",()=>readMemorySettings(supabase,user,req.signal)):undefined;
  const privateProject=referencesPrivateProject(latestUserQuery,body.memory);
  const {memory,...consent}=memoryConsent(preferences,body.memory,memorySettings?.prefs,latestUserQuery,!!projectId);
  body.memory=memory;
  Object.assign(preferences,consent);
  // Whitespace-only custom instructions are not a custom context.
  for(const field of ["systemPrompt","gemInstruction"]){if(typeof preferences[field]==="string"&&!preferences[field].trim())preferences[field]="";}

  return {
    req, timings, requestStarted, requestId, user, supabase, trial,
    body, messages, lastUserIndex, latestUserQuery, attachments, preferences,
    projectId, chatId, model, memorySettings, privateProject, contribution,
  };
}

export type ChatInput = Exclude<Awaited<ReturnType<typeof validateChatRequest>>, Response>;
