"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, AudioLines, Mic, MicOff, PhoneOff, Radio, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import {NexusLogo} from "./NexusBrand";
import {createVoiceSpeechQueue,voicePlaybackTimeout} from "../lib/core/voice-stream";
import {chooseLocalVoice,localVoicesForLanguage,voicePause,type VoicePause} from "../lib/core/voice-preferences";

import {speechError, speechLanguage, speechText, spokenReply, speechCanAutoFinish, VOICE_START_TIMEOUT_MS, VOICE_LISTEN_TIMEOUT_MS, VOICE_FINISH_TIMEOUT_MS, type VoiceLanguage} from "../lib/core/speech";

type LiveVoiceModalProps = {
  open: boolean;
  onClose: () => void;
  onSendVoiceMessage: (transcript: string, language: VoiceLanguage, signal: AbortSignal, onProgress:(text:string)=>void) => Promise<string>;
};

type SpokenReply = { text: string; language: VoiceLanguage };

function availableVoices():SpeechSynthesisVoice[]{
  try{return window.speechSynthesis?.getVoices?.()??[];}catch{return [];}
}
function playReply(reply: SpokenReply, rate: number, voiceUri:string|undefined, onEnd: () => void, onError: () => void) {
  if (typeof SpeechSynthesisUtterance !== "function" || !window.speechSynthesis?.speak || !reply.text) return false;
  try {
    const utterance = new SpeechSynthesisUtterance(reply.text);
    utterance.lang = reply.language;
    utterance.rate = rate;
    const voice=chooseLocalVoice(availableVoices(),reply.language,voiceUri);
    if (voice) utterance.voice = voice;
    utterance.onend = onEnd;
    utterance.onerror = onError;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function LiveVoiceModal({ open, onClose, onSendVoiceMessage }: LiveVoiceModalProps) {
 const {t}=useInterfaceLanguage();
  const [status, setStatus] = useState<"starting" | "listening" | "finalizing" | "thinking" | "speaking" | "muted">(
    "muted"
  );
  const [userTranscript, setUserTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("Başlamak için mikrofonu aç.");
  const [audioNotice,setAudioNotice]=useState("");
  const muted = status === "muted";
  const dialogRef=useRef<HTMLDivElement>(null);
  const micButtonRef=useRef<HTMLButtonElement>(null);

  const recognitionRef = useRef<any>(null);
  const finishRef=useRef<(() => void)|null>(null);
  const recognitionTimers=useRef<{deadline?:number;pause?:number}>({});
  const clearRecognitionTimers=useCallback(()=>{
    window.clearTimeout(recognitionTimers.current.deadline);
    window.clearTimeout(recognitionTimers.current.pause);
    recognitionTimers.current={};
  },[]);
  const pendingTurn = useRef<AbortController | null>(null);
  const playbackRef=useRef<ReturnType<typeof createVoiceSpeechQueue>|null>(null);
  const playbackTimer=useRef<number|undefined>(undefined);
  const [language,setLanguage]=useState<VoiceLanguage>("tr-TR");
  const [rate,setRate]=useState(1);
  const [pause,setPause]=useState<VoicePause>(1000);
  const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
  const [voiceChoices,setVoiceChoices]=useState<Partial<Record<VoiceLanguage,string>>>({});
  const refreshVoices=useCallback(()=>setVoices(availableVoices()),[]);
  const voiceSettings=useRef({language,rate,pause,voiceChoices});
  voiceSettings.current={language,rate,pause,voiceChoices};
  const generation=useRef(0);
  const sendRef=useRef(onSendVoiceMessage);sendRef.current=onSendVoiceMessage;
  const [lastReply,setLastReply]=useState<SpokenReply | null>(null);
  const activeRef = useRef(open);
  activeRef.current = open;

  const playSpeech=useCallback((reply:SpokenReply,speed:number,onEnd:()=>void,onError:()=>void)=>{
    window.clearTimeout(playbackTimer.current);
    let settled=false;
    const finish=(failed:boolean)=>{
      if(settled||playbackTimer.current!==timer)return;
      settled=true;
      window.clearTimeout(timer);
      playbackTimer.current=undefined;
      if(failed){window.speechSynthesis?.cancel();onError();}
      else onEnd();
    };
    const timer=window.setTimeout(()=>finish(true),voicePlaybackTimeout(reply.text,speed));
    playbackTimer.current=timer;
    if(!playReply(reply,speed,voiceSettings.current.voiceChoices[reply.language],()=>finish(false),()=>finish(true)))finish(true);
    return true; // all failures are reported through the guarded callback
  },[]);

  const stopAllAudio = useCallback(() => {
    generation.current++;
    finishRef.current=null;
    clearRecognitionTimers();
    window.clearTimeout(playbackTimer.current);
    playbackTimer.current=undefined;
    playbackRef.current?.cancel();
    playbackRef.current=null;
    pendingTurn.current?.abort();
    pendingTurn.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend=null;
        recognitionRef.current.onerror=null;
        recognitionRef.current.onresult=null;
        recognitionRef.current.onstart=null;
        recognitionRef.current.onspeechstart=null;
        recognitionRef.current.abort();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }
  }, [clearRecognitionTimers]);

  const startListening = useCallback(() => {
    if(!activeRef.current||document.visibilityState==="hidden")return;
    stopAllAudio();
    refreshVoices();
    const w = window as any;
    const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Speech) {
      setStatus("muted");
      setAiResponse("Bu tarayıcı canlı ses tanımayı desteklemiyor (Chrome/Edge önerilir).");
      return;
    }

    let rec;
    try { rec = new Speech(); } catch { setStatus("muted"); setAiResponse(speechError("")); return; }
    const turn=generation.current;
    const turnLanguage = voiceSettings.current.language;
    const turnPause=voiceSettings.current.pause;
    rec.lang = turnLanguage;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setStatus("starting");
    setAudioNotice("");
    setLastReply(null);
    setAiResponse("");
    setUserTranscript("");

    let finalTranscript = "";
    let visibleTranscript = "";
    let finishing=false;
    const current=()=>activeRef.current&&turn===generation.current;
    const fail=(message:string)=>{
      if(!current())return;
      stopAllAudio();setStatus("muted");setAiResponse(message);
    };
    const deadline=(delay:number,callback:()=>void)=>{
      window.clearTimeout(recognitionTimers.current.deadline);
      recognitionTimers.current.deadline=window.setTimeout(()=>{if(current())callback();},delay);
    };
    const finish=()=>{
      if(!current()||finishing)return;
      finishing=true;
      clearRecognitionTimers();
      setStatus("finalizing");
      // A broken browser implementation may never send onend after stop().
      deadline(VOICE_FINISH_TIMEOUT_MS,()=>fail("Konuşma tamamlanamadı. Mikrofonu yeniden açıp tekrar dene."));
      try{rec.stop();}catch{fail("Konuşma tamamlanamadı. Mikrofonu yeniden açıp tekrar dene.");}
    };
    finishRef.current=finish;
    rec.onstart=()=>{
      if(!current()||finishing)return;
      setStatus("listening");
      deadline(VOICE_LISTEN_TIMEOUT_MS,finish);
    };
    rec.onspeechstart=()=>{if(current())window.clearTimeout(recognitionTimers.current.pause);};
    rec.onresult = (event: any) => {
      if (turn !== generation.current) return;
      finalTranscript = speechText(event.results, true);
      visibleTranscript = speechText(event.results);
      setUserTranscript(visibleTranscript);
      window.clearTimeout(recognitionTimers.current.pause);
      if(!finishing&&speechCanAutoFinish(event.results))recognitionTimers.current.pause=window.setTimeout(finish,turnPause);
    };

    rec.onend = async () => {
      if (turn !== generation.current || !activeRef.current) return;
      recognitionRef.current = null;
      finishRef.current=null;
      clearRecognitionTimers();
      rec.onend = rec.onresult = rec.onerror = rec.onstart = rec.onspeechstart = null;
      const clean = finalTranscript;
      if (!clean) {
        setAiResponse(visibleTranscript ? "Konuşma metni kesinleşmedi. Mikrofonu açıp tekrar konuş." : speechError("no-speech"));
        setStatus("muted");
        return;
      }
      setStatus("thinking");
      setUserTranscript(clean);
      const controller = new AbortController();
      pendingTurn.current = controller;
      const isCurrent = () => activeRef.current && turn === generation.current;
      let audioFailed=false,networkFinished=false;
      const playback=createVoiceSpeechQueue({
        speak:(text,end,error)=>isCurrent()&&playSpeech({text,language:turnLanguage},voiceSettings.current.rate,end,error),
        onStart:()=>{},
        onPlaying:()=>{if(isCurrent())setStatus("speaking");},
        onWaiting:()=>{if(isCurrent())setStatus("thinking");},
        onDrained:()=>{if(isCurrent())startListening();},
        onError:()=>{audioFailed=true;if(isCurrent()){setAudioNotice("Seslendirme tamamlanamadı. Yanıtı okuyabilir veya yeniden seslendirebilirsin.");setStatus(networkFinished?"muted":"thinking");}},
      });
      playbackRef.current=playback;

      try {
        const reply=await sendRef.current(clean,turnLanguage,controller.signal,text=>{
          if(!isCurrent())return;
          setAiResponse(spokenReply(text)||text);
          playback.push(text);
        });
        if(!isCurrent())return;
        if(!reply.trim()){
          playback.cancel();window.clearTimeout(playbackTimer.current);playbackTimer.current=undefined;window.speechSynthesis?.cancel();
          setStatus("muted");
          setAiResponse(previous=>previous?previous+"\nYanıt tamamlanamadı.":"Yanıt alınamadı. Tekrar konuşmak için mikrofonu aç.");
          return;
        }
        const spoken={text:spokenReply(reply),language:turnLanguage};
        setLastReply(spoken.text?spoken:null);
        setAiResponse(spoken.text||reply);
        networkFinished=true;
        playback.finish(reply);
        if(audioFailed)setStatus("muted");
      } catch {
        if (!isCurrent()) return;
        playback.cancel();window.clearTimeout(playbackTimer.current);playbackTimer.current=undefined;window.speechSynthesis?.cancel();
        setAiResponse("Bağlantı sırasında bir sorun oluştu. Tekrar denemek için mikrofonu aç.");
        setStatus("muted");
      } finally {
        if (pendingTurn.current === controller) pendingTurn.current = null;
      }
    };

    rec.onerror = (event: any) => {
      if (turn !== generation.current) return;
      stopAllAudio();
      setStatus("muted");
      setAiResponse(speechError(event.error));
    };
    deadline(VOICE_START_TIMEOUT_MS,()=>fail("Mikrofon başlatılamadı. Tarayıcı izinlerini kontrol edip tekrar dene."));
    try { rec.start(); } catch (err) {
      stopAllAudio();
      setStatus("muted");
      setAiResponse(speechError(err instanceof Error ? err.name : ""));
    }
  }, [stopAllAudio,clearRecognitionTimers,playSpeech,refreshVoices]);

  useEffect(() => {
    if (open) {
      setStatus("muted");
      setUserTranscript("");
      setLastReply(null);
      setAudioNotice("");
      setAiResponse("Başlamak için mikrofonu aç.");
    }
    return stopAllAudio;
  }, [open, stopAllAudio]);

  useEffect(()=>{
    if(!open)return;
    const previous=document.activeElement;
    micButtonRef.current?.focus();
    return ()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
  },[open]);

  useEffect(()=>{
    if(!open)return;
    refreshVoices();
    const synthesis=window.speechSynthesis;
    synthesis?.addEventListener?.("voiceschanged",refreshVoices);
    return ()=>synthesis?.removeEventListener?.("voiceschanged",refreshVoices);
  },[open,refreshVoices]);

  useEffect(()=>{
    if(!open)return;
    const suspend=()=>{
      stopAllAudio();setStatus("muted");
      setAudioNotice("Uygulama arka plana geçti. Devam etmek için mikrofonu yeniden aç.");
    };
    const visibility=()=>{if(document.visibilityState==="hidden")suspend();};
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("pagehide",suspend);
    return ()=>{document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",suspend);};
  },[open,stopAllAudio]);

  if (!open) return null;

  const matchingVoices=localVoicesForLanguage(voices,language);
  const chosenVoice=matchingVoices.find(voice=>voice.voiceURI===voiceChoices[language])?.voiceURI??"";
  const endCall=()=>{stopAllAudio();onClose();};
  const statusLabel={
    starting:"Mikrofon açılıyor…",
    listening:"Dinliyor…",
    finalizing:"Konuşma tamamlanıyor…",
    thinking:"NEXUS düşünüyor…",
    speaking:"NEXUS konuşuyor…",
    muted:"Mikrofon sessize alındı",
  }[status];
  const guidance={
    starting:"Mikrofon bağlantısı hazırlanıyor.",
    listening:"Doğal şekilde konuş. Konuşman kesinleşince gönderilir.",
    finalizing:"Konuşmanın son bölümü işleniyor.",
    thinking:"Yanıt hazırlanıyor. İstersen yeni bir konuşma başlat.",
    speaking:"Yanıtı dinleyebilir veya istediğin zaman kesebilirsin.",
    muted:"Hazır olduğunda mikrofonu aç.",
  }[status];

  return (
    <div ref={dialogRef} className="live-voice-overlay live-v21" data-voice-state={status} role="dialog" aria-modal="true" aria-label={t("NEXUS Live sesli sohbet")} onKeyDown={event=>{
      if(event.key==="Escape"){event.preventDefault();endCall();return;}
      if(event.key!=="Tab")return;
      const controls=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled),select:not(:disabled),input:not(:disabled)")??[]).filter(el=>el.getClientRects().length>0);
      const first=controls[0],last=controls.at(-1);
      if(!first||!last)return;
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }}>
      <header className="live-voice-header">
        <div className="live-brand-lockup"><NexusLogo size={34} decorative/><div><strong>NEXUS <span>Live</span></strong><small>{t("Sesli sohbet · 2.3")}</small></div></div>
        <button className="live-close" type="button" aria-label={t("Sohbete dön")} title={t("Sohbete dön")} onClick={endCall}><X size={22}/></button>
      </header>

      <main className="live-voice-center">
        <section className="live-stage" aria-label={t("Konuşma durumu")}>
          <div className="live-badge"><span className="live-state-dot" aria-hidden="true"/>{t("Canlı sesli sohbet")}</div>
          <div className={`live-orb ${status}`} aria-hidden="true">
            <div className="live-orb-ring"/>
            <div className="live-orb-ring-inner"/>
            <div className="live-orb-core"><NexusLogo size={86} decorative/></div>
            <span className="live-orb-state-icon">{status==="speaking"?<AudioLines size={19}/>:status==="thinking"||status==="finalizing"?<Radio size={19}/>:muted?<MicOff size={19}/>:<Mic size={19}/>}</span>
          </div>
          <h1 className="live-status-text" role="status">{t(statusLabel)}</h1>
          <p className="live-guidance">{t(guidance)}</p>
        </section>

        <section className="live-caption-panel" aria-label={t("Konuşma metni")}>
          <div className="live-caption-heading"><span><AudioLines size={15}/> {t("Konuşma")}</span><small>{t("Altyazılar")}</small></div>
          {userTranscript&&<div className="live-caption-turn"><span>{t("Sen")}</span><p className="live-user-caption">“{userTranscript}”</p></div>}
          {aiResponse&&<div className="live-caption-turn live-caption-answer"><span>NEXUS</span><p className="live-ai-caption">{aiResponse}</p></div>}
          {!userTranscript&&!aiResponse&&<p className="live-caption-empty">{t("Konuşma metni burada görünecek.")}</p>}
          {audioNotice&&<p className="live-caption-empty" role="status">{t(audioNotice)}</p>}
          {lastReply&&typeof window.speechSynthesis?.speak==="function"&&<button className="live-replay" type="button" onClick={()=>{
            stopAllAudio();
            const turn=generation.current;
            const mutedIfCurrent=()=>{if(turn===generation.current)setStatus("muted");};
            setAudioNotice("");setStatus("speaking");
            playSpeech(lastReply,rate,mutedIfCurrent,()=>{if(turn===generation.current){setAudioNotice("Seslendirme tamamlanamadı. Tekrar deneyebilirsin.");mutedIfCurrent();}});
          }}><RotateCcw size={15}/> {t("Yanıtı seslendir")}</button>}
        </section>
      </main>

      <footer className="live-bottom">
        <div className="live-voice-settings">
          <div className="live-settings-title"><SlidersHorizontal size={15}/> {t("Ses ayarları")}</div>
          <div className="live-settings-fields">
            <label>{t("Dil")}<select aria-label={t("Konuşma dili")} value={language} disabled={!muted} onChange={e=>{setLanguage(speechLanguage(e.target.value)??"tr-TR");refreshVoices();}}><option value="tr-TR">Türkçe</option><option value="en-US">English</option><option value="de-DE">Deutsch</option></select></label>
            <label className="live-rate">{t("Hız")} <output>{rate.toFixed(1)}×</output><input aria-label={t("Konuşma hızı")} type="range" min=".7" max="1.4" step=".1" value={rate} disabled={!muted} onChange={e=>setRate(Number(e.target.value))}/></label>
            <label>{t("Ses")}<select aria-label={t("Ses seçimi")} value={chosenVoice} disabled={!muted} onChange={e=>{const uri=e.target.value;setVoiceChoices(previous=>({...previous,[language]:uri}));}}><option value="">{t("Otomatik")}</option>{matchingVoices.map(voice=><option key={voice.voiceURI} value={voice.voiceURI}>{voice.name}</option>)}</select></label>
            <label>{t("Duraklama")}<select aria-label={t("Konuşma duraklaması")} value={pause} disabled={!muted} onChange={e=>setPause(voicePause(Number(e.target.value)))}><option value={1000}>{t("Hızlı")}</option><option value={1600}>{t("Dengeli")}</option><option value={2200}>{t("Uzun")}</option></select></label>
          </div>
          <p className="live-settings-note">{matchingVoices.length?t("Cihazındaki seslerden seçim yapabilirsin."):t("Bu dil için yerel ses bulunamadı; otomatik mod tarayıcının varsayılan sesini kullanabilir.")}</p>
        </div>
        <div className="live-turn-actions">
          <button type="button" disabled={status!=="listening"} onClick={()=>finishRef.current?.()}><ArrowUp size={17}/> {t("Konuşmayı gönder")}</button>
          <button type="button" disabled={status!=="thinking"&&status!=="speaking"} onClick={startListening}><AudioLines size={17}/> {t("Yanıtı kes")}</button>
        </div>
        <div className="live-voice-controls">
          <button ref={micButtonRef} type="button" className={`live-ctrl-btn ${muted?"muted":""}`} onClick={()=>{if(muted)startListening();else{stopAllAudio();setStatus("muted");}}} title={muted?t("Mikrofonu aç"):t("Sessize al")}>{muted?<Mic size={21}/>:<MicOff size={21}/>}<span>{muted?t("Mikrofonu aç"):t("Sessize al")}</span></button>
          <button type="button" className="live-end-btn" onClick={endCall} title={t("Canlı sohbeti bitir")}><PhoneOff size={21}/><span>{t("Bitir")}</span></button>
        </div>
        <p className="live-service-note">{t("Konuşma tanıma ve seslendirme tarayıcının ses servislerini kullanır.")}</p>
      </footer>
    </div>
  );
}
