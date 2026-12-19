import * as React from 'react';
import type { AppLanguage } from '@/i18n/translations';
import { useUIStore } from '@/stores/uiStore';
import type { EmergencyOut } from '@/types/domain';

let sharedAudioCtx: AudioContext | null = null;
let cycleIntervalId: number | null = null;
let speechRepeatId: number | null = null;
let activeSirenNodes: { osc1: OscillatorNode; osc2: OscillatorNode; gain: GainNode; sweepTimer: number } | null =
  null;
let runningEmergencyId: string | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function stopOscillators() {
  if (activeSirenNodes) {
    window.clearInterval(activeSirenNodes.sweepTimer);
    try {
      activeSirenNodes.osc1.stop();
      activeSirenNodes.osc2.stop();
      activeSirenNodes.gain.disconnect();
    } catch {
      activeSirenNodes = null;
    }
    activeSirenNodes = null;
  }
}

function safeVibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  const activation = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  if (!activation?.hasBeenActive) {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    return;
  }
}

export function stopEmergencySirenAndSpeech() {
  runningEmergencyId = null;
  if (cycleIntervalId !== null) {
    window.clearInterval(cycleIntervalId);
    cycleIntervalId = null;
  }
  if (speechRepeatId !== null) {
    window.clearInterval(speechRepeatId);
    speechRepeatId = null;
  }
  stopOscillators();
  safeVibrate(0);
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function startAmbulanceToneBurst(durationMs: number = 4200): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
    useUIStore
      .getState()
      .setSoundStatus(false, 'Browser blocked alarm autoplay — click "Enable Emergency Sound" to activate.');
    return false;
  }

  stopOscillators();

  const compressor = ctx.createDynamicsCompressor();
  compressor.connect(ctx.destination);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.95, ctx.currentTime);
  masterGain.connect(compressor);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(720, ctx.currentTime);
  osc2.frequency.setValueAtTime(940, ctx.currentTime);

  osc1.connect(masterGain);
  osc2.connect(masterGain);
  osc1.start();
  osc2.start();

  let high = false;
  const sweepTimer = window.setInterval(() => {
    if (!sharedAudioCtx || !activeSirenNodes) return;
    high = !high;
    const t = sharedAudioCtx.currentTime;
    osc1.frequency.setTargetAtTime(high ? 980 : 660, t, 0.04);
    osc2.frequency.setTargetAtTime(high ? 1320 : 880, t, 0.04);
  }, 420);

  activeSirenNodes = { osc1, osc2, gain: masterGain, sweepTimer };

  window.setTimeout(() => {
    if (activeSirenNodes?.gain === masterGain) {
      stopOscillators();
    }
  }, durationMs);

  return true;
}

function buildAnnouncementText(emergency: EmergencyOut, language: AppLanguage): string {
  const reason = emergency.reason || emergency.emergency_type.replace('_', ' ');
  if (language === 'hi') {
    return `आपातकाल! आपातकाल! ${reason}. ${emergency.elderly_person_name} को तुरंत सहायता की आवश्यकता है। कृपया तुरंत जवाब दें।`;
  }
  if (language === 'mr') {
    return `आणीबाणी! आणीबाणी! ${reason}. ${emergency.elderly_person_name} यांना तात्काळ मदतीची गरज आहे. कृपया त्वरित प्रतिसाद द्या.`;
  }
  return `Emergency! Emergency! ${reason}! ${emergency.elderly_person_name} needs immediate assistance. Please respond immediately.`;
}

function speakAnnouncement(emergency: EmergencyOut, language: AppLanguage): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(buildAnnouncementText(emergency, language));
    const locale = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN';
    utterance.lang = locale;
    utterance.volume = 1.0;
    utterance.rate = 0.96;
    utterance.pitch = 1.08;

    const voices = synth.getVoices();
    const exact = voices.find((v) => v.lang.toLowerCase().startsWith(locale.toLowerCase()));
    const fallback = voices.find((v) => v.lang.toLowerCase().startsWith(language));
    if (exact || fallback) {
      utterance.voice = exact ?? fallback ?? null;
    }
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export async function unlockEmergencyAudio(): Promise<{ ok: boolean; detail: string }> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    useUIStore
      .getState()
      .setSoundStatus(false, 'Web Audio API is unavailable in this browser.');
    return { ok: false, detail: 'Web Audio API is unavailable.' };
  }
  try {
    await ctx.resume();
    if (ctx.state === 'running') {
      useUIStore.getState().setSoundStatus(true, null);
      return { ok: true, detail: 'Emergency siren audio unlocked at maximum supported volume.' };
    }
    useUIStore
      .getState()
      .setSoundStatus(false, 'Audio permission remained suspended. Click Enable Emergency Sound again.');
    return { ok: false, detail: 'Browser suspended audio context.' };
  } catch {
    useUIStore
      .getState()
      .setSoundStatus(false, 'Browser blocked audio activation. Please interact with this page first.');
    return { ok: false, detail: 'Audio activation blocked.' };
  }
}

export async function playTestEmergencySound(language: AppLanguage): Promise<{ ok: boolean; detail: string }> {
  const res = await unlockEmergencyAudio();
  if (!res.ok) return res;

  startAmbulanceToneBurst(1600);
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.setTimeout(() => {
      const msg =
        language === 'hi'
          ? 'एल्डर केयर एआई आपातकालीन ध्वनि परीक्षण सफल रहा।'
          : language === 'mr'
            ? 'एल्डर केअर एआय आणीबाणी ध्वनी चाचणी यशस्वी झाली.'
            : 'Elder Care AI emergency sound check completed.';
      const utt = new SpeechSynthesisUtterance(msg);
      utt.lang = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN';
      utt.volume = 1.0;
      window.speechSynthesis.speak(utt);
    }, 1700);
  }
  return { ok: true, detail: 'Playing 2-second test siren and voice check.' };
}

export function useEmergencyAudioLoop(activeEmergency: EmergencyOut | undefined) {
  const language = useUIStore((s) => s.language);
  const localSilencedIds = useUIStore((s) => s.localSilencedIds);

  React.useEffect(() => {
    if (import.meta.env.MODE === 'test') return;

    const shouldPlay =
      activeEmergency &&
      activeEmergency.status === 'ACTIVE' &&
      !activeEmergency.silenced_at &&
      !localSilencedIds.includes(activeEmergency.id);

    if (!shouldPlay || !activeEmergency) {
      stopEmergencySirenAndSpeech();
      return;
    }

    if (runningEmergencyId === activeEmergency.id) {
      return;
    }

    stopEmergencySirenAndSpeech();
    runningEmergencyId = activeEmergency.id;

    const runCycle = () => {
      safeVibrate([320, 140, 320]);
      const sirenStarted = startAmbulanceToneBurst(4200);
      window.setTimeout(() => {
        if (runningEmergencyId !== activeEmergency.id) return;
        const spoke = speakAnnouncement(activeEmergency, useUIStore.getState().language);
        if (!spoke && sirenStarted) {
          startAmbulanceToneBurst(1800);
        }
      }, 4500);
    };

    runCycle();
    cycleIntervalId = window.setInterval(runCycle, 10_000);

    return () => {
      stopEmergencySirenAndSpeech();
    };
  }, [activeEmergency, language, localSilencedIds]);
}
