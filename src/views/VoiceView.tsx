import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Square, ShieldCheck } from 'lucide-react';
import { apiRequest, streamChatMessage } from '../lib/api';
import { getSpeechLang, LOCALE_OPTIONS } from '../lib/i18n';
import { AveniqOrb } from '../components/AveniqOrb';
import type { SupportedLocale, UserProfile, VoiceHistoryItem } from '../../shared/types';

interface VoiceViewProps {
  user: UserProfile;
  locale: SupportedLocale;
  onUserUpdated: (user: UserProfile) => void;
  onLocaleChange: (loc: SupportedLocale) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export const VoiceView: React.FC<VoiceViewProps> = ({
  user,
  locale,
  onUserUpdated,
  onLocaleChange,
}) => {
  const [orbState, setOrbState] = useState<'idle' | 'listening' | 'processing' | 'speaking'>('idle');
  const [transcript, setTranscript] = useState('');
  const [lastReply, setLastReply] = useState('');
  const [rate, setRate] = useState(1.0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState('');
  const [muted, setMuted] = useState(false);
  const [history, setHistory] = useState<VoiceHistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const speechCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance; webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition
      : undefined;

  const hasRecognition = Boolean(speechCtor);
  const hasSynthesis = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const loadHistory = async () => {
    const data = await apiRequest<{ history: VoiceHistoryItem[] }>('/api/settings/voice-history');
    setHistory(data.history);
  };

  useEffect(() => {
    loadHistory().catch(() => {});
    if (hasSynthesis) {
      const updateVoices = () => setVoices(window.speechSynthesis.getVoices());
      updateVoices();
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }
    return () => {
      recognitionRef.current?.stop();
      if (hasSynthesis) window.speechSynthesis.cancel();
    };
  }, []);

  const toggleMicConsent = async () => {
    const data = await apiRequest<{ user: UserProfile }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ micConsentGranted: !user.micConsentGranted }),
    });
    onUserUpdated(data.user);
  };

  const stopAll = () => {
    recognitionRef.current?.stop();
    abortRef.current?.abort();
    if (hasSynthesis) window.speechSynthesis.cancel();
    setOrbState('idle');
  };

  const speakText = (text: string, langCode: SupportedLocale) => {
    if (!hasSynthesis || muted) {
      setOrbState('idle');
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[#*`_~>-]/g, '').replace(/---[\s\S]*$/, '').trim();
    if (!cleaned) {
      setOrbState('idle');
      return;
    }
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = getSpeechLang(langCode);
    utter.rate = rate;
    const matchVoice = voices.find((v) => v.name === selectedVoice);
    if (matchVoice) utter.voice = matchVoice;
    utter.onstart = () => setOrbState('speaking');
    utter.onend = () => setOrbState('idle');
    utter.onerror = () => setOrbState('idle');
    window.speechSynthesis.speak(utter);
  };

  const sendVoiceTurn = async (text: string) => {
    if (!text.trim()) return;
    setOrbState('processing');
    setLastReply('');
    setError(null);
    let reply = '';
    let replyLocale: SupportedLocale = locale;
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChatMessage({
        message: text,
        sourceMode: 'voice',
        signal: controller.signal,
        onEvent: (ev) => {
          if (ev.type === 'meta' && typeof ev.data.locale === 'string') {
            replyLocale = ev.data.locale as SupportedLocale;
          }
          if (ev.type === 'token' && typeof ev.data.text === 'string') {
            reply += String(ev.data.text);
            setLastReply(reply);
          }
        },
      });
      speakText(reply, replyLocale);
      await loadHistory();
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Erro no modo de voz.');
      }
      setOrbState('idle');
    }
  };

  const startListening = () => {
    if (!user.micConsentGranted) {
      setError('Conceda permissão explícita de microfone antes de ativar a escuta.');
      return;
    }
    if (!speechCtor) {
      setError('Seu navegador não oferece suporte nativo a SpeechRecognition. Você ainda pode enviar texto abaixo e ouvir a resposta sintetizada.');
      return;
    }
    setError(null);
    setTranscript('');
    const rec = new speechCtor();
    rec.lang = getSpeechLang(locale);
    rec.interimResults = true;
    rec.continuous = false;
    recognitionRef.current = rec;

    let finalText = '';
    rec.onresult = (ev) => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      setTranscript((finalText || interim).trim());
    };
    rec.onerror = (ev) => {
      setError(`Microfone: ${ev.error}`);
      setOrbState('idle');
    };
    rec.onend = () => {
      if (finalText.trim()) {
        sendVoiceTurn(finalText.trim());
      } else {
        setOrbState('idle');
      }
    };

    setOrbState('listening');
    rec.start();
  };

  return (
    <>
      <div>
        <h1 style={{ fontSize: '1.5rem' }}>AVENIQ VOICE — Assistente de Voz Natural</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Conversação por voz com consentimento explícito de microfone, interrupção instantânea e alternância de idiomas.
        </p>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, padding: 32 }}>
          <AveniqOrb state={orbState} size={136} />
          <span className="badge badge-cyan" style={{ textTransform: 'uppercase' }}>
            {orbState === 'idle' && 'Pronta'}
            {orbState === 'listening' && 'Ouvindo...'}
            {orbState === 'processing' && 'Processando...'}
            {orbState === 'speaking' && 'Falando...'}
          </span>

          <div className="row-inline">
            {orbState === 'listening' || orbState === 'processing' || orbState === 'speaking' ? (
              <button className="btn btn-danger" onClick={stopAll}>
                <Square size={15} /> Interromper
              </button>
            ) : (
              <button className="btn btn-primary" onClick={startListening} disabled={!user.micConsentGranted}>
                <Mic size={16} /> Iniciar escuta
              </button>
            )}
            <button className="btn btn-secondary" onClick={() => setMuted((m) => !m)}>
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              {muted ? 'Voz desligada' : 'Voz ativa'}
            </button>
          </div>

          {!hasRecognition && (
            <div className="alert-banner warning" style={{ width: '100%' }}>
              <span>Reconhecimento nativo indisponível neste navegador. Use o campo de teste abaixo ou Chrome/Edge.</span>
            </div>
          )}

          {error && (
            <div className="alert-banner error" style={{ width: '100%' }}>
              <span>{error}</span>
            </div>
          )}

          {transcript && (
            <div className="item-row" style={{ width: '100%' }}>
              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Você disse:</span>
                <p>{transcript}</p>
              </div>
            </div>
          )}

          {lastReply && (
            <div className="item-row" style={{ width: '100%', borderColor: 'rgba(0,212,255,0.3)' }}>
              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--cyan)' }}>AVENIQ:</span>
                <p style={{ fontSize: '0.9rem' }}>{lastReply.replace(/---[\s\S]*$/, '').trim()}</p>
              </div>
            </div>
          )}

          <form
            className="row-inline"
            style={{ width: '100%' }}
            onSubmit={(e) => {
              e.preventDefault();
              sendVoiceTurn(transcript);
            }}
          >
            <input
              className="input"
              style={{ flex: 1 }}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Ou digite um comando de voz para testar fala..."
            />
            <button type="submit" className="btn btn-secondary btn-sm">Falar</button>
          </form>
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-title"><ShieldCheck size={18} /> Consentimento &amp; Controles de Voz</div>
            <div className="toggle-row">
              <div>
                <strong style={{ fontSize: '0.9rem' }}>Permitir uso do microfone</strong>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  O microfone nunca fica ativo sem consentimento explícito.
                </p>
              </div>
              <button className={`switch ${user.micConsentGranted ? 'on' : ''}`} onClick={toggleMicConsent} aria-label="Consentimento de microfone" />
            </div>

            <div className="field">
              <label>Idioma de escuta e fala</label>
              <select className="select" value={locale} onChange={(e) => onLocaleChange(e.target.value as SupportedLocale)}>
                {LOCALE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>{l.native}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Velocidade da fala: {rate.toFixed(1)}x</label>
              <input type="range" min={0.7} max={1.6} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} />
            </div>

            {voices.length > 0 && (
              <div className="field">
                <label>Voz do navegador</label>
                <select className="select" value={selectedVoice} onChange={(e) => setSelectedVoice(e.target.value)}>
                  <option value="">Automática por idioma</option>
                  {voices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!user.micConsentGranted && (
              <div className="row-inline" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                <MicOff size={14} /> Microfone bloqueado por padrão até você autorizar.
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-title" style={{ marginBottom: 10 }}>Histórico de voz</div>
            <div className="item-list">
              {history.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>Nenhuma conversa por voz registrada ainda.</p>
              ) : (
                history.slice(0, 6).map((h) => (
                  <div key={h.id} className="item-row">
                    <div>
                      <strong style={{ fontSize: '0.85rem' }}>{h.transcript}</strong>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {h.locale} · {h.durationMs}ms
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
};
