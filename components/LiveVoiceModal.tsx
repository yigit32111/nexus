"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Radio, Volume2 } from "lucide-react";

import {speechError, speechLanguage, speechText, spokenReply, speechCanAutoFinish, VOICE_FINAL_PAUSE_MS, VOICE_START_TIMEOUT_MS, VOICE_LISTEN_TIMEOUT_MS, VOICE_FINISH_TIMEOUT_MS, type VoiceLanguage} from "../lib/core/speech";

type LiveVoiceModalProps = {
  open: boolean;
  onClose: () => void;
  onSendVoiceMessage: (transcript: string, language: VoiceLanguage, signal: AbortSignal) => Promise<string>;
};

type SpokenReply = { text: string; language: VoiceLanguage };

function playReply(reply: SpokenReply, rate: number, onEnd: () => void, onError: () => void) {
  if (typeof SpeechSynthesisUtterance !== "function" || !window.speechSynthesis?.speak || !reply.text) return false;
  try {
    const utterance = new SpeechSynthesisUtterance(reply.text);
    utterance.lang = reply.language;
    utterance.rate = rate;
    const locale = reply.language.toLowerCase();
    const voices = window.speechSynthesis.getVoices?.().filter(voice => voice.localService) ?? [];
    const voice = voices.find(voice => voice.lang.toLowerCase() === locale) ??
      voices.find(voice => voice.lang.toLowerCase().split("-")[0] === locale.split("-")[0]);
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
  const [status, setStatus] = useState<"starting" | "listening" | "finalizing" | "thinking" | "speaking" | "muted">(
    "muted"
  );
  const [userTranscript, setUserTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("Başlamak için mikrofonu aç.");
  const muted = status === "muted";

  const recognitionRef = useRef<any>(null);
  const finishRef=useRef<(() => void)|null>(null);
  const recognitionTimers=useRef<{deadline?:number;pause?:number}>({});
  const clearRecognitionTimers=useCallback(()=>{
    window.clearTimeout(recognitionTimers.current.deadline);
    window.clearTimeout(recognitionTimers.current.pause);
    recognitionTimers.current={};
  },[]);
  const pendingTurn = useRef<AbortController | null>(null);
  const [language,setLanguage]=useState<VoiceLanguage>("tr-TR");
  const [rate,setRate]=useState(1);
  const voiceSettings = useRef({ language, rate });
  voiceSettings.current = { language, rate };
  const generation=useRef(0);
  const sendRef=useRef(onSendVoiceMessage);sendRef.current=onSendVoiceMessage;
  const [lastReply,setLastReply]=useState<SpokenReply | null>(null);
  const activeRef = useRef(open);
  activeRef.current = open;

  const stopAllAudio = useCallback(() => {
    generation.current++;
    finishRef.current=null;
    clearRecognitionTimers();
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
    if (!activeRef.current) return;
    stopAllAudio();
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
    rec.lang = turnLanguage;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setStatus("starting");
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
      if(!finishing&&speechCanAutoFinish(event.results))recognitionTimers.current.pause=window.setTimeout(finish,VOICE_FINAL_PAUSE_MS);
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

      try {
        const reply = await sendRef.current(clean, turnLanguage, controller.signal);
        if (!isCurrent()) return;
        if (!reply.trim()) { setStatus("muted"); setAiResponse("Yanıt alınamadı. Tekrar konuşmak için mikrofonu aç."); return; }
        const spoken = { text: spokenReply(reply), language: turnLanguage };
        setLastReply(spoken.text ? spoken : null);
        setAiResponse(spoken.text || reply);
        setStatus("speaking");
        const mutedIfCurrent = () => { if (isCurrent()) setStatus("muted"); };
        if (!playReply(spoken, voiceSettings.current.rate, () => {
          if (isCurrent()) startListening();
        }, mutedIfCurrent)) mutedIfCurrent();
      } catch {
        if (!isCurrent()) return;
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
  }, [stopAllAudio,clearRecognitionTimers]);

  useEffect(() => {
    if (open) {
      setStatus("muted");
      setUserTranscript("");
      setLastReply(null);
      setAiResponse("Başlamak için mikrofonu aç.");
    }
    return stopAllAudio;
  }, [open, stopAllAudio]);

  if (!open) return null;

  return (
    <div className="live-voice-overlay" role="dialog" aria-modal="true" aria-label="NEXUS Live sesli sohbet">
      <div className="live-voice-header">
        <span className="live-badge">
          <Radio size={14} /> NEXUS LIVE 2.1
        </span>
      </div>

      <div className="live-voice-center">
        <p className="live-service-note">Tarayıcının konuşma tanıma ve seslendirme servisleri kullanılır. Konuşmanı bitirdiğinde gönderilir.</p>
        <div className={`live-orb ${status}`}>
          <div className="live-orb-ring" />
          <div className="live-orb-core">
            {status === "speaking" ? <Volume2 size={32} /> : <Mic size={32} />}
          </div>
        </div>

        <div className="live-status-text" role="status">
          {status === "starting" && "Mikrofon açılıyor…"}
          {status === "listening" && "Dinliyor…"}
          {status === "finalizing" && "Konuşma tamamlanıyor…"}
          {status === "thinking" && "NEXUS düşünüyor…"}
          {status === "speaking" && "NEXUS konuşuyor…"}
          {status === "muted" && "Mikrofon sessize alındı"}
        </div>

        {userTranscript && <p className="live-user-caption">“{userTranscript}”</p>}
        <p className="live-ai-caption">{aiResponse}</p>
        {lastReply && typeof window.speechSynthesis?.speak === "function" && <button type="button" onClick={()=>{
          stopAllAudio();
          const turn=generation.current;
          const mutedIfCurrent = () => { if (turn === generation.current) setStatus("muted"); };
          setStatus("speaking");
          if (!playReply(lastReply,rate,mutedIfCurrent,mutedIfCurrent)) mutedIfCurrent();
        }}>Yanıtı seslendir</button>}
      </div>

      <div className="live-voice-settings">
        <button type="button" disabled={status!=="listening"} onClick={()=>finishRef.current?.()}>Konuşmayı gönder</button>
        <select aria-label="Konuşma dili" value={language} onChange={e=>setLanguage(speechLanguage(e.target.value)??"tr-TR")}><option value="tr-TR">Türkçe</option><option value="en-US">English</option><option value="de-DE">Deutsch</option></select>
        <label>Hız <input type="range" min=".7" max="1.4" step=".1" value={rate} onChange={e=>setRate(Number(e.target.value))}/></label>
        <button type="button" disabled={status!=="thinking"&&status!=="speaking"} onClick={startListening}>Yanıtı kes</button>
      </div>
      <div className="live-voice-controls">
        <button
          type="button"
          className={`live-ctrl-btn ${muted ? "muted" : ""}`}
          onClick={() => {
            if (muted) startListening();
            else { stopAllAudio(); setStatus("muted"); }
          }}
          title={muted ? "Mikrofonu aç" : "Sessize al"}
        >
          {muted ? <Mic size={20} /> : <MicOff size={20} />}
          <span>{muted ? "Mikrofonu aç" : "Sessize al"}</span>
        </button>

        <button
          type="button"
          className="live-end-btn"
          onClick={() => {
            stopAllAudio();
            onClose();
          }}
          title="Canlı sohbeti bitir"
        >
          <PhoneOff size={20} />
          <span>Bitir</span>
        </button>
      </div>
    </div>
  );
}
