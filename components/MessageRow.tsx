"use client";
import dynamicQuick from "next/dynamic";
import {memo, useMemo, useState, type RefObject} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import type {WorkspaceArea} from "../lib/workspace/student-workspace";
import {WebSourcePanel} from "./WebSourcePanel";
import {canContinue} from "../lib/chat/completion-state";
import {
  ChevronDown,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  PanelRightOpen,
  Pencil,
  RefreshCw,
  GitBranch,
  ThumbsUp,
  ThumbsDown,
  BarChart3,
  Volume2,
} from "lucide-react";
import { CanvasDoc, Gem, Message } from "../types/nexus";
import {graphForReply} from "../lib/workspace/function-reply";
import {standaloneGreeting} from "../lib/core/greeting-context";
import {withoutInlineWebCitations,resolveWebCitations,auditWebCitations,auditCitedQuantities} from "../lib/core/inline-web-citations";
import { extractThinkingTags } from "../lib/chat/message-content";
import {streamedTokenRate,stageTimingRows} from "../lib/core/response-metrics";
import {sanitizeWebSources} from "../lib/core/web-source";
import {downloadChatFile,serializeChatMarkdown} from "../lib/chat/chat-export";
import { RichText } from "./RichText";
import {KnowledgeStats} from "./KnowledgeStats";
import { ThinkingAccordion } from "./ThinkingAccordion";
import { NexusLogo } from "./NexusBrand";

function GeneratedImageCard({url,caption}:{url:string;caption:string}){
 const [failed,setFailed]=useState(false);
 return <div className="generated-image-card">
  {failed?<p role="status">Görsel şu anda görüntülenemiyor. Sohbet metni korunuyor.</p>:<picture style={{display:"contents"}}><img src={url} alt={caption} loading="lazy" onError={()=>setFailed(true)}/></picture>}
  <div className="generated-image-footer">
   <span>{caption}</span>
   {!failed&&<a href={url} download="nexus-gorsel.jpg" target="_blank" rel="noopener noreferrer" className="icon-button" title="Görseli indir / aç"><Download size={15}/></a>}
  </div>
 </div>;
}

export type MessageActions = {
  onCopyText: (text: string) => void;
  onEditMessage: (message: Message) => void;
  onSpeakText: (text: string) => void;
  onRegenerate: () => void;
  onQuickRefine: (instruction: string) => void;
  onContinue: (message:Message) => void;
  onForkMessage: (message: Message) => void;
  onFeedback: (message: Message, vote: "up" | "down") => void;
  onOpenCanvas: (doc: CanvasDoc) => void;
};

const FunctionGraph=dynamicQuick(()=>import("./MathStudio").then(m=>m.MathStudio),{ssr:false});
const AnswerExtras=dynamicQuick(()=>import("./QuickAnswers").then(m=>m.AnswerExtras),{ssr:false});
type MessageRowProps = MessageActions & {
  message: Message;
  previous?: Message;
  isLastAssistant: boolean;
  isStreaming: boolean;
  targetRef?: RefObject<HTMLElement | null>;
  area: WorkspaceArea;
  activeGem?: Gem;
  hasProject: boolean;
  title?: string;
  email: string;
  busy: boolean;
};

export const MessageRow=memo(function MessageRow({
  message, previous, isLastAssistant, isStreaming, targetRef, area,
  activeGem, hasProject, title, email, busy,
  onCopyText, onEditMessage, onSpeakText, onRegenerate, onQuickRefine,
  onContinue, onForkMessage, onFeedback, onOpenCanvas,
}: MessageRowProps) {
  const {t,language}=useInterfaceLanguage();
  const expression=area==="work"&&!isStreaming?graphForReply(previous,message):null;
  const simpleGreeting=message.role==="assistant"&&!activeGem&&!hasProject&&previous?.role==="user"&&!previous.attachments?.length&&standaloneGreeting(previous.content)&&message.metrics?.thinkingMode==="fast";
  // Citation audits depend on this immutable message and its streaming state.
  const presentation=useMemo(()=>{
    const {thinking,cleanContent:rawContent,isThinkingOpen}=message.role==="assistant"
      ?extractThinkingTags(message.content,message.reasoning||"")
      :{thinking:"",cleanContent:message.content,isThinkingOpen:false};
    const sourceRows=sanitizeWebSources(message.webSources);
    const cleanContent=message.role==="assistant"?resolveWebCitations(withoutInlineWebCitations(rawContent,sourceRows.length),sourceRows,language):rawContent;
    const citationAudit=!isStreaming&&message.role==="assistant"&&sourceRows.length?auditWebCitations(rawContent,sourceRows):null;
    const quantityAudit=citationAudit?.markers?auditCitedQuantities(rawContent,sourceRows):null;
    return {thinking,rawContent,isThinkingOpen,sourceRows,cleanContent,citationAudit,quantityAudit};
  },[message,isStreaming,language]);
  const {thinking,rawContent,isThinkingOpen,sourceRows,cleanContent,citationAudit,quantityAudit}=presentation;

  return (
    <article className={`message-row ${message.role}`}
      tabIndex={targetRef ? -1 : undefined} ref={targetRef}>
      <div
        className={`message-avatar ${
          message.role === "assistant" ? "nexus-avatar" : "user-avatar-small"
        }`}
      >
        {message.role === "assistant" ? (
          <NexusLogo size={26} decorative />
        ) : (
          email.charAt(0).toUpperCase() || "Y"
        )}
      </div>

      <div
        className={`message-main ${
          message.role === "user" ? "user-message-main" : "assistant-message-main"
        }`}
      >
        {message.role === "user" ? (
          <>
            <div
              className={`message-bubble ${
                message.content.trim().length <= 24 ? "compact" : "expanded"
              }`}
            >
              <div className="message-content">
                <RichText text={cleanContent} />
              </div>
              {message.attachments?.length ? (
                <div className="message-files">
                  {message.attachments.map((a, i) => (
                    <span key={`${a.name}-${i}`}>
                      {a.type.startsWith("image/") ? (
                        <ImageIcon size={13} />
                      ) : (
                        <FileText size={13} />
                      )}{" "}
                      {a.name}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="message-toolbar user-message-toolbar">
              <button
                type="button"
                onClick={() => onCopyText(message.content)}
                title={t("Kopyala")}
                aria-label={t("Kopyala")}
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                onClick={() => onEditMessage(message)}
                title={t("Düzenle")}
                aria-label={t("Düzenle")}
              >
                <Pencil size={14} />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="message-heading">
              <b>{activeGem ? activeGem.name : "NEXUS"}</b>
              <time>
                {new Date(message.createdAt).toLocaleTimeString("tr-TR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </div>

            {/* RAG Citations from Gem Knowledge Base */}
            {message.ragSources && message.ragSources.length > 0 && (
              <div className="rag-sources-bar">
                <span>{t("Kaynaklar:")}</span>
                {message.ragSources.map((src, si) => (
                  <details key={si} className="rag-source-pill"><summary>
                    <FileText size={11} /> {si+1}. {src.fileName}</summary>
                    <p>{src.snippet}</p></details>
                ))}
              </div>
            )}

            {thinking && !simpleGreeting && (
              <ThinkingAccordion
                thinking={thinking}
                isStreaming={isStreaming && isThinkingOpen}
              />
            )}

            {/* URL keys reset the failure state when a different preview is available. */}
            {message.imageUrl && <GeneratedImageCard key={message.imageUrl} url={message.imageUrl} caption={cleanContent}/>}
            {!message.imageUrl && message.imageAssetId && <p role="status">{t("Kaydedilmiş görsel şu anda görüntülenemiyor.")}</p>}

            {!message.imageUrl && (
              <div className="message-content">
                <RichText text={cleanContent} workTools={area==="work"} onOpenCanvas={area==="work"?onOpenCanvas:undefined} />
                {expression&&<FunctionGraph key={expression} initialExpression={expression}/>}
                {isStreaming && (!isThinkingOpen || simpleGreeting) && <span className="typing-caret" />}
              </div>
            )}

            {sourceRows.length > 0 && (
              <WebSourcePanel sources={sourceRows} text={rawContent} audit={citationAudit}
                quantities={quantityAudit} onCopy={onCopyText}/>
            )}

            {!isStreaming && message.metrics && !message.modelId?.startsWith("verified/") && (
              <details className="web-source-panel">
                <summary><BarChart3 size={13}/><span>{t("Yanıt istatistikleri")}</span><ChevronDown size={13}/></summary>
                <div style={{padding:"8px 12px",fontSize:12,lineHeight:1.8,overflowWrap:"anywhere"}}>
                  {message.modelId && <div>{t("Yanıt modeli:")} <span title={t("Sunucunun yönlendirdiği model")}>{message.modelId}</span></div>}
                  {message.metrics.plannerFailure&&<div>Yedek karar nedeni: {({ineligible:"Uygun olmayan istek",timeout:"Zaman aşımı",aborted:"İptal",network:"Ağ hatası",rate_limit:"Sağlayıcı limiti",provider_error:"Sağlayıcı hatası",invalid_response:"Geçersiz yanıt",model_mismatch:"Model uyuşmazlığı",unexpected_cost:"Beklenmedik maliyet",incomplete:"Eksik çıktı",invalid_decision:"Geçersiz karar JSON",quota:"Kota",routing:"Model seçimi",routing_catalog:"Model kataloğu",routing_cooldown:"Model bekleme sınırı",routing_no_model:"Uygun planlayıcı model yok"} as Record<string,string>)[message.metrics.plannerFailure]||"Bilinmeyen hata"}</div>}
                  {message.metrics.plannerMode&&<div>Karar motoru: {message.metrics.plannerMode==="model"?"AI planlayıcı":message.metrics.plannerMode==="fallback"?"Yedek karar motoru":message.metrics.plannerMode==="cached"?"Önbellekteki AI kararı":"Doğrudan işlem"}{message.metrics.plannerModel?" · "+message.metrics.plannerModel:""}{message.metrics.plannerMs!==undefined&&message.metrics.plannerMs>0?" · "+message.metrics.plannerMs+" ms":""}</div>}
                  {message.metrics.thinkingMode&&<div>Yanıt profili: {message.metrics.thinkingMode==="deep"?"Derin analiz":message.metrics.thinkingMode==="fast"?"Hızlı":"Dengeli"}</div>}
                  {message.metrics.researchPasses!==undefined&&message.metrics.researchPasses>0&&<div>Web araştırması: {message.metrics.researchPasses} aşama</div>}
                   {citationAudit&&<div>{t("Atıf eşleştirme")} · {citationAudit.linkedSources}/{sourceRows.length} {t("kaynak")} · {citationAudit.unresolved} {t("eşleşmeyen işaret (iddia doğrulaması değil)")}</div>}
                   {quantityAudit&&quantityAudit.checkedClaims>0&&<div>{t("Sayısal alıntı kontrolü")} · {quantityAudit.checkedClaims} {t("atıflı ifade")} · {quantityAudit.unmatchedValues} {t("bulunamayan yüzde/para tutarı")}</div>}
                  {message.metrics.searchMode&&<div>Web araması: {message.metrics.searchMode==="manual"?"Kullanıcı tarafından etkinleştirildi":"Sistem tarafından seçildi"}</div>}
                  {message.metrics.costAnomaly&&<div role="alert">Sağlayıcının bildirdiği maliyet beklenen sınırı aştı. Kullanım kaydı incelenmeli.</div>}
                  {message.metrics.sourceCacheHit&&<div>Kaynaklar kısa süreli önbellekten alındı</div>}
                  {message.metrics.historySavedBytes!==undefined&&message.metrics.historySavedBytes>0&&<div>Sohbet bağlamı: {message.metrics.historySavedBytes.toLocaleString("tr-TR")} bayt azaltıldı</div>}
                  {message.metrics.compressedChars!==undefined&&message.metrics.compressedChars>0&&<div>Kaynak bağlamı: {message.metrics.compressedChars.toLocaleString("tr-TR")} karakter azaltıldı</div>}
                  {message.metrics.cacheHit&&<div>Önbellekten tekrar kullanıldı · yeni yanıt modeli çağrısı yok</div>}
                  <div>{message.metrics.estimated?"Tahmini tokenler":"Sağlayıcı tokenleri"}: {message.metrics.promptTokens.toLocaleString("tr-TR")} giriş · {message.metrics.completionTokens.toLocaleString("tr-TR")} çıkış</div>
                  {message.metrics.costMicrousd!==undefined && <div>Model maliyeti: ${(message.metrics.costMicrousd/1e6).toFixed(6)} (harici arama ücreti hariç)</div>}
                  {message.metrics.cachedTokens!==undefined && <div>Önbellekten okunan giriş: {message.metrics.cachedTokens.toLocaleString("tr-TR")} token</div>}
                  {message.metrics.reasoningTokens!==undefined && <div>Akıl yürütme (çıkışa dahil): {message.metrics.reasoningTokens.toLocaleString("tr-TR")} token</div>}
                   {message.metrics.outputDiagnostics&&<div style={{marginTop:8,borderTop:"1px solid var(--line)",paddingTop:6}}>
                     <div>Ayrılan çıktı tavanı: {message.metrics.outputDiagnostics.allocatedTokens.toLocaleString("tr-TR")} token</div>
                     <div>Tavan nedeni: {message.metrics.outputDiagnostics.limitReason==="budget"?"Bütçe rezervasyonu":message.metrics.outputDiagnostics.limitReason==="profile"?"Yanıt profili":"Model / bağlam sınırı"}</div>
                     <div>Sağlayıcı bitiş nedeni: {({stop:"Normal bitiş",length:"Token sınırı",content_filter:"İçerik sınırı",error:"Sağlayıcı hatası",tool_calls:"Araç çağrısı",function_call:"İşlev çağrısı",unknown:"Bildirilmedi"})[message.metrics.outputDiagnostics.finishReason]}</div>
                     <div>Tahmini maliyet rezervasyonu: ${(message.metrics.outputDiagnostics.reservedMicrousd/1e6).toFixed(6)}</div>
                     <div>İstek zaman sınırı: {message.metrics.outputDiagnostics.deadlineMs/1000} sn</div>
                   </div>}
                  {message.metrics.latencyMs!==undefined && <div>Toplam sunucu süresi: {(message.metrics.latencyMs/1000).toFixed(2)} sn</div>}
                  {message.metrics.firstTokenMs!==undefined && <div>İlk görünür yanıt: {(message.metrics.firstTokenMs/1000).toFixed(2)} sn</div>}
                  {streamedTokenRate(message.metrics)!==undefined && <div>Sağlayıcı çıkış hızı (yaklaşık): {streamedTokenRate(message.metrics)} token/sn</div>}
                  {message.metrics.stageMs&&<div style={{marginTop:8,borderTop:"1px solid var(--line)",paddingTop:6}}>
                    <strong>İşlem süreleri</strong>
                    {stageTimingRows(message.metrics.stageMs).map(({key,label,ms})=><div key={key}>{label}: {(ms/1000).toFixed(3)} sn</div>)}
                    <small>Alt aşamalar örtüşebilir; süreler toplanmamalıdır.</small>
                  </div>}
                  {message.metrics.knowledge&&<KnowledgeStats metrics={message.metrics.knowledge}/>}
                  {message.metrics.webSourceCount!==undefined && <div>Web kaynağı: {message.metrics.webSourceCount}</div>}
                </div>
              </details>
            )}
            {!isStreaming&&message.completionStatus&&message.completionStatus!=="complete"&&!message.imageUrl&&<div className="refine-pills" role="status"><span>{message.completionStatus==="length"?t("Yanıt çıktı sınırında kesildi."):message.completionStatus==="stopped"?t("Yanıt durduruldu."):message.completionStatus==="filtered"?t("Yanıt sağlayıcı tarafından sınırlandırıldı."):t("Yanıt tamamlanamadı.")}</span>{isLastAssistant&&!busy&&canContinue(message.completionStatus,message.modelId,message.content)&&<button type="button" onClick={()=>onContinue(message)}>{t("Aynı modelle devam et")}</button>}</div>}
            {!isStreaming && (cleanContent || message.imageUrl) && (
              <>
                <div className="message-toolbar">
                  <button type="button" disabled={!cleanContent.trim()} onClick={() => onCopyText(cleanContent)}>
                    <Copy size={13} /> {t("Kopyala")}
                  </button>
                  <button type="button" disabled={!cleanContent.trim()} onClick={() => onSpeakText(cleanContent)}>
                    <Volume2 size={13} /> {t("Sesli oku")}
                  </button>
                  {!message.imageUrl&&!message.imageAssetId&&cleanContent.trim()&&<button type="button" title={t("Yanıtı Markdown olarak indir")} onClick={()=>downloadChatFile(serializeChatMarkdown([{...message,content:rawContent,reasoning:undefined}],language),"text/markdown;charset=utf-8","nexus-yanit.md")}>
                    <Download size={13}/> {t("İndir")}
                  </button>}
                  {area==="work"&&!message.imageUrl&&!message.imageAssetId&&cleanContent.trim() && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenCanvas({
                          title: title || "NEXUS Taslağı",
                          language: "markdown",
                          content: cleanContent,
                        })
                      }
                    >
                      <PanelRightOpen size={13} /> {t("Canvas'ta aç")}
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={()=>onForkMessage(message)}><GitBranch size={13}/> {t("Yeni dal")}</button>
                  <button type="button" title={t("Yararlı")} aria-label={t("Yararlı")} aria-pressed={message.feedback==="up"} disabled={busy} onClick={()=>onFeedback(message,"up")}><ThumbsUp size={13}/>{message.feedback==="up"?t(" Seçildi"):""}</button>
                  <button type="button" title={t("Yararlı değil")} aria-label={t("Yararlı değil")} aria-pressed={message.feedback==="down"} disabled={busy} onClick={()=>onFeedback(message,"down")}><ThumbsDown size={13}/>{message.feedback==="down"?t(" Seçildi"):""}</button>
                  {isLastAssistant && !message.imageUrl && !message.imageAssetId && (
                    <button type="button" disabled={busy} onClick={onRegenerate}>
                      <RefreshCw size={13} /> Yeniden üret
                    </button>
                  )}
                </div>

                {message.modelId?.startsWith("verified/") && (message.feedback || !/\/(manual|community)$/.test(message.modelId)) &&
                  <AnswerExtras key={message.modelId} model={message.modelId} question={previous?.content??""} en={language==="en"} feedback={message.feedback}/>}
                {isLastAssistant && !busy && !message.imageUrl && !message.imageAssetId && (
                  <div className="refine-pills">
                    <span>Yanıtı ayarla:</span>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickRefine("Son yanıtını daha kısa ve maddeler halinde özetle.")
                      }
                    >
                      Daha kısa
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickRefine(
                          "Son yanıtını daha detaylı, örneklerle ve adım adım genişlet."
                        )
                      }
                    >
                      Daha detaylı
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickRefine(
                          "Son yanıtını hiç teknik terim bilmeyen birine anlatır gibi sadeleştir."
                        )
                      }
                    >
                      Daha basit
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </article>
  );
});
