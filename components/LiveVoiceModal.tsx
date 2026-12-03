"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Radio, Volume2 } from "lucide-react";

import {speechError, speechLanguage, speechText, spokenReply, type VoiceLanguage} from "../lib/core/speech";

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
  const [status, setStatus] = useState<"listening" | "thinking" | "speaking" | "muted">(
    "muted"
  );
  const [userTranscript, setUserTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("Başlamak için mikrofonu aç.");
  const muted = status === "muted";

  const recognitionRef = useRef<any>(null);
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
    pendingTurn.current?.abort();
    pendingTurn.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend=null;
        recognitionRef.current.onerror=null;
        recognitionRef.current.onresult=null;
        recognitionRef.current.abort();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }
  }, []);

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
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setStatus("listening");
    setAiResponse("");
    setUserTranscript("");

    let finalTranscript = "";
    let visibleTranscript = "";
    rec.onresult = (event: any) => {
      if (turn !== generation.current) return;
      finalTranscript = speechText(event.results, true);
      visibleTranscript = speechText(event.results);
      setUserTranscript(visibleTranscript);
    };

    rec.onend = async () => {
      if (turn !== generation.current || !activeRef.current) return;
      recognitionRef.current = null;
      rec.onend = rec.onresult = rec.onerror = null;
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
    try { rec.start(); } catch (err) {
      stopAllAudio();
      setStatus("muted");
      setAiResponse(speechError(err instanceof Error ? err.name : ""));
    }
  }, [stopAllAudio]);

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
    <div className="live-voice-overlay">
      <div className="live-voice-header">
        <span className="live-badge">
          <Radio size={14} /> NEXUS LIVE 2.0
        </span>
      </div>

      <div className="live-voice-center">
        <p>Konuşma tanıma ve seslendirme tarayıcının ses servislerini kullanır.</p>
        <div className={`live-orb ${status}`}>
          <div className="live-orb-ring" />
          <div className="live-orb-core">
            {status === "speaking" ? <Volume2 size={32} /> : <Mic size={32} />}
          </div>
        </div>

        <div className="live-status-text" role="status">
          {status === "listening" && "Dinliyor…"}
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

      <div style={{display:"flex",justifyContent:"center",gap:10,flexWrap:"wrap"}}>
        <button type="button" disabled={status!=="listening"} onClick={()=>{try{recognitionRef.current?.stop()}catch{/* ignore */}}}>Konuşmayı gönder</button>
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
