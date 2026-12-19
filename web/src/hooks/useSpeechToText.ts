import * as React from 'react';
import { LANGUAGE_LOCALES, type AppLanguage } from '@/i18n/translations';

interface BrowserSpeechAlternative {
  readonly transcript: string;
}

interface BrowserSpeechResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: BrowserSpeechAlternative | undefined;
}

interface BrowserSpeechResultList {
  readonly length: number;
  [index: number]: BrowserSpeechResult | undefined;
}

interface BrowserSpeechEvent {
  readonly resultIndex: number;
  readonly results: BrowserSpeechResultList;
}

interface BrowserSpeechErrorEvent {
  readonly error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: BrowserSpeechErrorEvent) => void) | null;
  onresult: ((event: BrowserSpeechEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface UseSpeechToTextOptions {
  language: AppLanguage;
  onTranscript: (text: string, isFinal: boolean) => void;
}

export function useSpeechToText({ language, onTranscript }: UseSpeechToTextOptions) {
  const ctor = React.useMemo(() => getSpeechRecognitionCtor(), []);
  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const onTranscriptRef = React.useRef(onTranscript);
  const [isListening, setIsListening] = React.useState(false);
  const [interimTranscript, setInterimTranscript] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  React.useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  const stopListening = React.useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const startListening = React.useCallback(() => {
    if (!ctor) {
      setError('unsupported');
      return;
    }

    setError(null);
    recognitionRef.current?.abort();

    const recognition = new ctor();
    recognition.lang = LANGUAGE_LOCALES[language];
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setInterimTranscript('');
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res?.[0]?.transcript ?? '';
        if (res?.isFinal) {
          finalChunk += `${piece} `;
        } else {
          interim += `${piece} `;
        }
      }
      const cleanInterim = interim.trim();
      setInterimTranscript(cleanInterim);
      const cleanFinal = finalChunk.trim();
      if (cleanFinal) {
        setInterimTranscript('');
        onTranscriptRef.current(cleanFinal, true);
      } else if (cleanInterim) {
        onTranscriptRef.current(cleanInterim, false);
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      setInterimTranscript('');
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Microphone access was denied. Enable mic permission to use voice input.');
      } else if (event.error === 'no-speech') {
        setError('No speech detected. Tap the microphone again and speak clearly.');
      } else {
        setError(`Voice input paused (${event.error}).`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setError('Could not start voice recognition.');
    }
  }, [ctor, language]);

  return {
    isSupported: Boolean(ctor),
    isListening,
    interimTranscript,
    error,
    startListening,
    stopListening,
    clearError: () => setError(null),
  };
}
