"use client";

import {canContinue} from "../lib/chat/completion-state";

import { RefObject, useLayoutEffect, useRef, useState } from "react";
import {isAwayFromLatest} from "../lib/chat/scroll-position";
import {
  ArrowDown,
  BookOpen,
  Globe,
  ChevronDown,
  Code2,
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
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import { CanvasDoc, Chat, Gem, INTRO_MESSAGE, Message } from "../types/nexus";
import {standaloneGreeting} from "../lib/core/greeting-context";
import {withoutInlineWebCitations,resolveWebCitations,auditWebCitations,auditCitedQuantities} from "../lib/core/inline-web-citations";
import { extractThinkingTags } from "../lib/nexus-utils";
import {streamedTokenRate,stageTimingRows} from "../lib/core/response-metrics";
import {sanitizeWebSources} from "../lib/core/web-source";
import {downloadChatFile,serializeChatMarkdown} from "../lib/chat/chat-export";
import { RichText } from "./RichText";
import {KnowledgeStats} from "./KnowledgeStats";
import { ThinkingAccordion } from "./ThinkingAccordion";
import { NexusLogo, NexusWordmark } from "./NexusBrand";
import { renderGemIcon } from "./Sidebar";

function GeneratedImageCard({url,caption}:{url:string;caption:string}){
 const [failed,setFailed]=useState(false);
 return <div className="generated-image-card">
  {failed?<p role="status">Görsel şu anda görüntülenemiyor. Sohbet metni korunuyor.</p>:<img src={url} alt={caption} loading="lazy" onError={()=>setFailed(true)}/>}
  <div className="generated-image-footer">
   <span>{caption}</span>
   {!failed&&<a href={url} download="nexus-gorsel.jpg" target="_blank" rel="noopener noreferrer" className="icon-button" title="Görseli indir / aç"><Download size={15}/></a>}
  </div>
 </div>;
}

type MessageListProps = {
  activeChat: Chat | null;
  activeGem?: Gem;
  email: string;
  busy: boolean;
  streamingMessageId: string | null;
  endRef: RefObject<HTMLDivElement | null>;
  onSelectStarterPrompt: (prompt: string) => void;
  onTriggerFileUpload: () => void;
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

export function MessageList({
  activeChat,
  activeGem,
  email,
  busy,
  streamingMessageId,
  endRef,
  onSelectStarterPrompt,
  onTriggerFileUpload,
  onCopyText,
  onEditMessage,
  onSpeakText,
  onRegenerate,
  onQuickRefine,
  onContinue,
  onForkMessage,
  onFeedback,
  onOpenCanvas,
}: MessageListProps) {
  const scrollRef=useRef<HTMLDivElement>(null);
  const contentRef=useRef<HTMLDivElement>(null);
  const followsLatest=useRef(true);
  const [showJump,setShowJump]=useState(false);
  const chatId=activeChat?.id;
  function jumpToLatest(){
    const el=scrollRef.current;if(!el)return;
    followsLatest.current=true;
    el.scrollTop=el.scrollHeight;
    // The button disappears after activation; keep keyboard focus in the conversation.
    el.focus({preventScroll:true});
    setShowJump(false);
  }
  function onConversationScroll(){
    const el=scrollRef.current;if(!el)return;
    const away=isAwayFromLatest(el);
    followsLatest.current=!away;
    setShowJump(away);
  }
  // New conversations start at their own latest message, not the old scroll offset.
  useLayoutEffect(()=>{
    const el=scrollRef.current,content=contentRef.current;
    if(!el||!content)return;
    followsLatest.current=true;
    el.scrollTop=el.scrollHeight;
    setShowJump(false);
    // Keep streaming text, loaded images and composer/viewport resizing pinned only
    // when the reader has not intentionally scrolled back.
    if(typeof ResizeObserver==="undefined")return;
    const observer=new ResizeObserver(()=>{
      if(followsLatest.current)el.scrollTop=el.scrollHeight;
      else if(!isAwayFromLatest(el)){followsLatest.current=true;el.scrollTop=el.scrollHeight;setShowJump(false);}
    });
    observer.observe(el);observer.observe(content);
    return ()=>observer.disconnect();
  },[chatId]);
  // Fallback for browsers without ResizeObserver, and synchronous updates while pinned.
  useLayoutEffect(()=>{
    const el=scrollRef.current;
    if(el&&followsLatest.current)el.scrollTop=el.scrollHeight;
  });
  const visibleMessages =
    activeChat?.messages.filter(
      (m, i) => {
        if(m.role!=="assistant")return true;
        if(m.id==="intro"||(i===0&&m.content===INTRO_MESSAGE.content))return false;
        if(m.id===streamingMessageId)return true;
        const {cleanContent}=extractThinkingTags(m.content,m.reasoning||"");
        return Boolean(cleanContent.replace(/[\u200B-\u200D\uFEFF]/g,"").trim()||m.imageUrl||m.imageAssetId||m.ragSources?.length||m.webSources?.length);
      }
    ) || [];

  return (
    <div className="conversation-viewport">
    <div className="conversation-scroll" ref={scrollRef} onScroll={onConversationScroll} tabIndex={-1} role="region" aria-label="Sohbet mesajları">
      {activeChat && visibleMessages.length === 0 && (
        <section className="welcome-panel">
          {activeGem ? (
            <div className="active-gem-banner">
              <div className="active-gem-icon">{renderGemIcon(activeGem.icon, 22)}</div>
              <div>
                <span className="gem-tag">
                  AKTİF GEM ASİSTANI
                  {activeGem.documents?.length
                    ? ` · ${activeGem.documents.length} REFERANS DOSYA`
                    : ""}
                </span>
                <h2>{activeGem.name}</h2>
                <p>{activeGem.description}</p>
              </div>
            </div>
          ) : (
            <>
              <div className="nexus-welcome-logo"><NexusWordmark hero size={140}/></div>
              <h1>Tek Platform. Sonsuz Olasılık.</h1>
              <p>Merhaba! Bugün ne üzerinde çalışalım?</p>
            </>
          )}

          <div className="prompt-grid">
            <button
              type="button"
              onClick={() =>
                onSelectStarterPrompt("Bugün çalışmam gereken konular için adım adım bir plan hazırla.")
              }
            >
              <BookOpen size={17} />
              <span>
                <b>Çalışma planı</b>
                <small>Konuları planla ve takip et</small>
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSelectStarterPrompt(
                  "Bana interaktif bir Pomodoro zamanlayıcı React bileşeni yaz."
                )
              }
            >
              <Code2 size={17} />
              <span>
                <b>Canlı React uygulaması</b>
                <small>Canvas 2.0 ile anında çalıştır</small>
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSelectStarterPrompt("Bir fikri geliştirmek istiyorum. Bana birkaç yaratıcı başlangıç öner.")
              }
            >
              <Sparkles size={17} />
              <span>
                <b>Fikir geliştir</b>
                <small>Yaratıcı seçenekleri keşfet</small>
              </span>
            </button>
            <button type="button" onClick={onTriggerFileUpload}>
              <FileText size={17} />
              <span>
                <b>Dosya incele</b>
                <small>PDF, metin veya görsel analiz et</small>
              </span>
            </button>
          </div>
          <div className="welcome-foot">
            <ShieldCheck size={14} /> Sohbetlerin ve hafızan hesabına özel saklanır.
          </div>
        </section>
      )}

      <div className="messages-area" ref={contentRef}>
        {visibleMessages.map((message, index, arr) => {
          const isLastAssistant = message.role === "assistant" && index === arr.length - 1;
          const isStreaming = streamingMessageId === message.id;
          const previous=arr[index-1];
          const simpleGreeting=message.role==="assistant"&&!activeGem&&!activeChat?.projectId&&previous?.role==="user"&&!previous.attachments?.length&&standaloneGreeting(previous.content)&&message.metrics?.thinkingMode==="fast";

          const { thinking, cleanContent: rawContent, isThinkingOpen } =
            message.role === "assistant"
              ? extractThinkingTags(message.content, message.reasoning || "")
              : { thinking: "", cleanContent: message.content, isThinkingOpen: false };
          const sourceRows=sanitizeWebSources(message.webSources);
          const cleanContent=message.role==="assistant"?resolveWebCitations(withoutInlineWebCitations(rawContent,sourceRows.length),sourceRows):rawContent;
          const citationAudit=!isStreaming&&message.role==="assistant"&&sourceRows.length?auditWebCitations(rawContent,sourceRows):null;
          const quantityAudit=citationAudit?.markers?auditCitedQuantities(rawContent,sourceRows):null;

          return (
            <article className={`message-row ${message.role}`} key={message.id}>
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
                        title="Kopyala"
                        aria-label="Kopyala"
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditMessage(message)}
                        title="Düzenle"
                        aria-label="Düzenle"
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
                        <span>Kaynaklar:</span>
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
                    {!message.imageUrl && message.imageAssetId && <p role="status">Kaydedilmiş görsel şu anda görüntülenemiyor.</p>}

                    {!message.imageUrl && (
                      <div className="message-content">
                        <RichText text={cleanContent} onOpenCanvas={onOpenCanvas} />
                        {isStreaming && (!isThinkingOpen || simpleGreeting) && <span className="typing-caret" />}
                      </div>
                    )}

                    {sourceRows.length > 0 && (
                      <details className="web-source-panel">
                        <summary><Globe size={13} aria-hidden="true" /><span>Web kaynakları ({sanitizeWebSources(message.webSources).length})</span><ChevronDown size={13} className="web-source-chevron" aria-hidden="true" /></summary>
                        {citationAudit&&citationAudit.markers===0&&<small role="status">Kaynaklar getirildi. Yanıttaki iddialar için açık bir web atfı bulunamadı.</small>}
                        {citationAudit&&citationAudit.unresolved>0&&<small role="status">Bazı atıflar getirilen kaynaklarla eşleşmedi. İlgili iddiaları ayrıca kontrol edin.</small>}
                         {quantityAudit&&quantityAudit.unmatchedClaims>0&&<small role="status">Bazı yüzde veya para tutarları atıf yapılan alıntılarda aynen bulunamadı. Bu bir yanlış bilgi kararı değildir; birim dönüşümleri veya eksik alıntılar nedeniyle de olabilir.</small>}
                         <ol>{sourceRows.map((src,index)=>(
                          <li key={src.url}>
                            <a href={src.url} target="_blank" rel="noopener noreferrer">[{index+1}] {src.title}</a>
                            <small>{new URL(src.url).hostname}{src.publisherHost && src.publisherHost!==new URL(src.url).hostname ? " · "+src.publisherHost : ""}{src.publishedAt ? " · "+src.publishedAt : ""}{src.coverage ? " · "+src.coverage : ""}</small>
                            {src.excerpt?<blockquote>{src.excerpt}</blockquote>:<small>Bu kaynak için alıntı bulunmuyor.</small>}
                          </li>
                        ))}</ol>
                        <button type="button" className="web-source-copy" onClick={()=>onCopyText(sanitizeWebSources(message.webSources).map((s,i)=>`[${i+1}] ${s.title}\n${s.url}`).join("\n\n"))}>Kaynakları kopyala</button>
                      </details>
                    )}

                    {!isStreaming && message.metrics && (
                      <details className="web-source-panel">
                        <summary><BarChart3 size={13}/><span>Yanıt istatistikleri</span><ChevronDown size={13}/></summary>
                        <div style={{padding:"8px 12px",fontSize:12,lineHeight:1.8,overflowWrap:"anywhere"}}>
                          {message.modelId && <div>Yanıt modeli: <span title="Sunucunun yönlendirdiği model">{message.modelId}</span></div>}
                          {message.metrics.plannerFailure&&<div>Yedek karar nedeni: {({ineligible:"Uygun olmayan istek",timeout:"Zaman aşımı",aborted:"İptal",network:"Ağ hatası",rate_limit:"Sağlayıcı limiti",provider_error:"Sağlayıcı hatası",invalid_response:"Geçersiz yanıt",model_mismatch:"Model uyuşmazlığı",unexpected_cost:"Beklenmedik maliyet",incomplete:"Eksik çıktı",invalid_decision:"Geçersiz karar JSON",quota:"Kota",routing:"Model seçimi",routing_catalog:"Model kataloğu",routing_cooldown:"Model bekleme sınırı",routing_no_model:"Uygun planlayıcı model yok"} as Record<string,string>)[message.metrics.plannerFailure]||"Bilinmeyen hata"}</div>}
                          {message.metrics.plannerMode&&<div>Karar motoru: {message.metrics.plannerMode==="model"?"AI planlayıcı":message.metrics.plannerMode==="fallback"?"Yedek karar motoru":message.metrics.plannerMode==="cached"?"Önbellekteki AI kararı":"Doğrudan işlem"}{message.metrics.plannerModel?" · "+message.metrics.plannerModel:""}{message.metrics.plannerMs!==undefined&&message.metrics.plannerMs>0?" · "+message.metrics.plannerMs+" ms":""}</div>}
                          {message.metrics.thinkingMode&&<div>Yanıt profili: {message.metrics.thinkingMode==="deep"?"Derin analiz":message.metrics.thinkingMode==="fast"?"Hızlı":"Dengeli"}</div>}
                          {message.metrics.researchPasses!==undefined&&message.metrics.researchPasses>0&&<div>Web araştırması: {message.metrics.researchPasses} aşama</div>}
                           {citationAudit&&<div>Atıf eşleştirme: {citationAudit.linkedSources}/{sourceRows.length} kaynak · {citationAudit.unresolved} eşleşmeyen işaret (iddia doğrulaması değil)</div>}
                           {quantityAudit&&quantityAudit.checkedClaims>0&&<div>Sayısal alıntı kontrolü: {quantityAudit.checkedClaims} atıflı ifade · {quantityAudit.unmatchedValues} bulunamayan yüzde/para tutarı</div>}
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
                    {!isStreaming&&message.completionStatus&&message.completionStatus!=="complete"&&!message.imageUrl&&<div className="refine-pills" role="status"><span>{message.completionStatus==="length"?"Yanıt çıktı sınırında kesildi.":message.completionStatus==="stopped"?"Yanıt durduruldu.":message.completionStatus==="filtered"?"Yanıt sağlayıcı tarafından sınırlandırıldı.":"Yanıt tamamlanamadı."}</span>{isLastAssistant&&!busy&&canContinue(message.completionStatus,message.modelId,message.content)&&<button type="button" onClick={()=>onContinue(message)}>Aynı modelle devam et</button>}</div>}
                    {!isStreaming && (cleanContent || message.imageUrl) && (
                      <>
                        <div className="message-toolbar">
                          <button type="button" disabled={!cleanContent.trim()} onClick={() => onCopyText(cleanContent)}>
                            <Copy size={13} /> Kopyala
                          </button>
                          <button type="button" disabled={!cleanContent.trim()} onClick={() => onSpeakText(cleanContent)}>
                            <Volume2 size={13} /> Sesli oku
                          </button>
                          {!message.imageUrl&&!message.imageAssetId&&cleanContent.trim()&&<button type="button" title="Yanıtı Markdown olarak indir" onClick={()=>downloadChatFile(serializeChatMarkdown([{...message,content:rawContent,reasoning:undefined}]),"text/markdown;charset=utf-8","nexus-yanit.md")}>
                            <Download size={13}/> İndir
                          </button>}
                          {!message.imageUrl&&!message.imageAssetId&&cleanContent.trim() && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenCanvas({
                                  title: activeChat?.title || "NEXUS Taslağı",
                                  language: "markdown",
                                  content: cleanContent,
                                })
                              }
                            >
                              <PanelRightOpen size={13} /> Canvas'ta aç
                            </button>
                          )}
                          <button type="button" disabled={busy} onClick={()=>onForkMessage(message)}><GitBranch size={13}/> Yeni dal</button>
                          <button type="button" title="Yararlı" aria-label="Yararlı" aria-pressed={message.feedback==="up"} disabled={busy} onClick={()=>onFeedback(message,"up")}><ThumbsUp size={13}/>{message.feedback==="up"?" Seçildi":""}</button>
                          <button type="button" title="Yararlı değil" aria-label="Yararlı değil" aria-pressed={message.feedback==="down"} disabled={busy} onClick={()=>onFeedback(message,"down")}><ThumbsDown size={13}/>{message.feedback==="down"?" Seçildi":""}</button>
                          {isLastAssistant && !message.imageUrl && !message.imageAssetId && (
                            <button type="button" disabled={busy} onClick={onRegenerate}>
                              <RefreshCw size={13} /> Yeniden üret
                            </button>
                          )}
                        </div>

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
        })}

        {busy && !streamingMessageId && (
          <div className="thinking-row">
            <div className="message-avatar nexus-avatar">
              <Sparkles size={16} />
            </div>
            <div>
              <b>NEXUS hazırlıyor</b>
              <div className="thinking-dots">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
    </div>
    {chatId&&showJump&&<button type="button" className="chat-jump-latest" aria-label="En yeni mesaja dön" title="En yeni mesaja dön" onClick={jumpToLatest}>
      <ArrowDown size={20} aria-hidden="true"/>
    </button>}
    </div>
  );
}