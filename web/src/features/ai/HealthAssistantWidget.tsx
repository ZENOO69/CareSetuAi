import * as React from 'react';
import {
  AlertTriangle,
  Bot,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { ApiError, chatHealthAssistant, postSimpleChat } from '@/api/client';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  DEFAULT_HOUSEHOLD_ID,
  useActiveHouseholdId,
  useEmergencyMutations,
  useTaskMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { useSpeechToText } from '@/hooks/useSpeechToText';
import { LANGUAGE_LOCALES } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
import type { AssistantChatResponse } from '@/types/domain';
import { cn } from '@/utils/cn';

interface ChatTurn {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  viaVoice?: boolean;
  isError?: boolean;
  retryPayload?: { message: string; viaVoice: boolean };
  meta?: Omit<AssistantChatResponse, 'provider'> & { provider: string };
}

const DEFAULT_PROMPTS_BY_LANG = {
  en: [
    'What tasks or medicines are open today?',
    'How is the recent wellness diary?',
    'Share hydration and fall-safety tips',
  ],
  hi: [
    'आज कौन सी दवाइयाँ या कार्य बाकी हैं?',
    'हाल की स्वास्थ्य डायरी कैसी है?',
    'पानी पीने और सुरक्षित चलने के सुझाव दें',
  ],
  mr: [
    'आज कोणती औषधे किंवा कामे बाकी आहेत?',
    'अलीकडील आरोग्य डायरी कशी आहे?',
    'पाणी पिणे आणि सुरक्षित चालण्याचे सल्ले द्या',
  ],
} as const;

export function HealthAssistantWidget({ elderSize = false }: { elderSize?: boolean }) {
  const { t, language } = useI18n();
  const activeHouseholdId = useActiveHouseholdId();
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { triggerSos } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const { triggerEmergencyMut } = useEmergencyMutations(DEFAULT_HOUSEHOLD_ID);
  const elderName = plan?.elder_name ?? 'Family Elder';
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  const [autoSendVoice, setAutoSendVoice] = React.useState(true);
  const [voiceUnsupportedNote, setVoiceUnsupportedNote] = React.useState(false);
  const [turns, setTurns] = React.useState<ChatTurn[]>(() => [
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: t.assistant.welcomeReply,
    },
  ]);

  const scrollEndRef = React.useRef<HTMLDivElement | null>(null);
  const sendingLockRef = React.useRef(false);

  React.useEffect(() => {
    if (open && typeof scrollEndRef.current?.scrollIntoView === 'function') {
      scrollEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turns, open]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const sendMessage = React.useCallback(
    async (rawText: string, viaVoice = false, isRetry = false) => {
      const clean = rawText.trim();
      if (!clean || isSending || sendingLockRef.current) return;
      sendingLockRef.current = true;

      if (!isRetry) {
        setDraft('');
      }
      const historyPayload = turns
        .filter((turn) => turn.id !== 'welcome-1' && !turn.isError)
        .slice(-6)
        .map((turn) => ({
          role: turn.sender === 'user' ? 'user' : 'assistant',
          content: turn.text,
        }));
      if (!isRetry) {
        const userTurnId = `user-${Date.now()}`;
        setTurns((prev) => [
          ...prev,
          { id: userTurnId, sender: 'user', text: clean, viaVoice },
        ]);
      }
      setIsSending(true);

      try {
        let resolvedMeta: Omit<AssistantChatResponse, 'provider'> & { provider: string };
        try {
          const liveRes = await postSimpleChat({
            message: clean,
            language,
            household_id: activeHouseholdId,
            via_voice: viaVoice,
            history: historyPayload,
          });
          resolvedMeta = {
            reply: liveRes.reply,
            triage_level: liveRes.triage_level,
            suggest_sos: liveRes.suggest_sos,
            referenced_tasks: liveRes.referenced_tasks ?? [],
            suggested_prompts: liveRes.suggested_prompts ?? [],
            disclaimer: liveRes.disclaimer,
            provider: liveRes.provider,
            model_used: liveRes.model_used,
          };
        } catch (primaryErr) {
          if (primaryErr instanceof ApiError && primaryErr.status === 503 && import.meta.env.MODE === 'test') {
            resolvedMeta = await chatHealthAssistant(activeHouseholdId, {
              message: clean,
              language,
              via_voice: viaVoice,
              history: historyPayload,
            });
          } else {
            throw primaryErr;
          }
        }

        setTurns((prev) => [
          ...prev.filter((turn) => !turn.isError),
          {
            id: `ai-${Date.now()}`,
            sender: 'assistant',
            text: resolvedMeta.reply,
            meta: resolvedMeta,
          },
        ]);
      } catch (err) {
        const errMessage =
          err instanceof ApiError && err.isTimeout
            ? 'Elder Care AI backend is waking up or timed out (Render cold start). Please click Retry.'
            : err instanceof ApiError && err.isNetworkError
              ? 'Network error contacting Elder Care AI backend. Check connection and click Retry.'
              : err instanceof Error
                ? err.message
                : 'Unable to reach AI service right now.';
        setTurns((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            sender: 'assistant',
            text: `${errMessage} ${t.assistant.disclaimer}`,
            isError: true,
            retryPayload: { message: clean, viaVoice },
          },
        ]);
      } finally {
        sendingLockRef.current = false;
        setIsSending(false);
      }
    },
    [activeHouseholdId, isSending, language, t.assistant.disclaimer, turns],
  );

  const handleSpeechTranscript = React.useCallback(
    (spokenText: string, isFinal: boolean) => {
      setDraft(spokenText);
      if (isFinal && autoSendVoice) {
        void sendMessage(spokenText, true);
      }
    },
    [autoSendVoice, sendMessage],
  );

  const {
    isSupported: speechSupported,
    isListening,
    interimTranscript,
    error: speechError,
    startListening,
    stopListening,
    clearError,
  } = useSpeechToText({
    language,
    onTranscript: handleSpeechTranscript,
  });

  const handleVoiceToggle = () => {
    clearError();
    if (!speechSupported) {
      setVoiceUnsupportedNote(true);
      return;
    }
    setVoiceUnsupportedNote(false);
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const quickPrompts =
    turns[turns.length - 1]?.meta?.suggested_prompts ??
    (language === 'hi'
      ? [
          `${elderName} की कौन सी दवाइयाँ या कार्य बाकी हैं?`,
          `${elderName} की हाल की स्वास्थ्य डायरी कैसी है?`,
          ...DEFAULT_PROMPTS_BY_LANG.hi.slice(2),
        ]
      : language === 'mr'
        ? [
            `${elderName} यांची कोणती औषधे किंवा कामे बाकी आहेत?`,
            `${elderName} यांची अलीकडील आरोग्य डायरी कशी आहे?`,
            ...DEFAULT_PROMPTS_BY_LANG.mr.slice(2),
          ]
        : [
            `What tasks or medicines are open for ${elderName}?`,
            `How is ${elderName}'s recent wellness diary?`,
            ...DEFAULT_PROMPTS_BY_LANG.en.slice(2),
          ]);

  return (
    <div className="relative">
      <Button
        type="button"
        variant={open ? 'default' : 'warm'}
        size={elderSize ? 'elder' : 'sm'}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t.assistant.title}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(!elderSize && 'min-h-[44px] px-3')}
      >
        <Bot className={elderSize ? 'h-5 w-5' : 'h-4 w-4'} aria-hidden="true" />
        <span className="whitespace-nowrap">{t.assistant.triggerLabel}</span>
      </Button>

      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label={t.assistant.title}
          className="fixed right-3 top-16 z-50 flex max-h-[calc(100vh-5.5rem)] w-[calc(100vw-1.5rem)] max-w-[430px] flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-md)] sm:right-6 sm:top-20"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#14534b] px-4 py-3 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h2 className="truncate text-sm font-bold sm:text-base">{t.assistant.title}</h2>
              </div>
              <p className="mt-0.5 text-xs opacity-90">{t.assistant.subtitle}</p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleVoiceToggle}
                aria-pressed={isListening}
                aria-label={isListening ? t.assistant.stopVoiceLabel : t.assistant.voiceLabel}
                title={`${t.assistant.voiceLabel} (${LANGUAGE_LOCALES[language]})`}
                className={cn(
                  'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] border px-2.5 text-xs font-bold transition-colors',
                  isListening
                    ? 'animate-pulse border-[#fde68a] bg-[var(--status-danger)] text-white'
                    : 'border-white/30 bg-white/15 text-white hover:bg-white/25',
                )}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{isListening ? t.assistant.listeningLabel : t.assistant.voiceLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isListening) stopListening();
                  setOpen(false);
                }}
                aria-label={t.assistant.closeLabel}
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-white/25 bg-white/10 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              STT: {LANGUAGE_LOCALES[language]}
              {interimTranscript ? ` · "${interimTranscript}"` : ''}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={autoSendVoice}
                onChange={(e) => setAutoSendVoice(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-primary)]"
              />
              <span>{t.assistant.autoSendVoice}</span>
            </label>
          </div>

          {(voiceUnsupportedNote || speechError) && (
            <div
              role="status"
              className="border-b border-[var(--border-subtle)] bg-[var(--accent-warm-soft)] px-4 py-2 text-xs font-medium text-[var(--status-warning)]"
            >
              {voiceUnsupportedNote ? t.assistant.unsupportedVoice : speechError}
            </div>
          )}

          <div
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm"
          >
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={cn(
                  'flex flex-col gap-1.5',
                  turn.sender === 'user' ? 'items-end' : 'items-start',
                )}
              >
                <div
                  className={cn(
                    'max-w-[90%] rounded-[var(--radius-lg)] px-3.5 py-2.5 leading-relaxed',
                    turn.sender === 'user'
                      ? 'bg-[var(--brand-primary)] text-[var(--text-inverse)]'
                      : turn.meta?.triage_level === 'urgent'
                        ? 'border border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--text-primary)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]',
                  )}
                >
                  {turn.viaVoice && (
                    <Badge variant="neutral" className="mb-1 text-[10px]">
                      <Mic className="h-3 w-3" aria-hidden="true" />
                      <span>Voice</span>
                    </Badge>
                  )}

                  {turn.meta?.triage_level === 'urgent' && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      <span>Urgent Care Escalation</span>
                    </div>
                  )}

                  <p className="whitespace-pre-wrap">
                    {turn.id === 'welcome-1' ? t.assistant.welcomeReply : turn.text}
                  </p>

                  {turn.isError && turn.retryPayload && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSending}
                      className="mt-2 min-h-[38px]"
                      onClick={() =>
                        void sendMessage(turn.retryPayload!.message, turn.retryPayload!.viaVoice, true)
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry</span>
                    </Button>
                  )}

                  {turn.meta?.referenced_tasks && turn.meta.referenced_tasks.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {turn.meta.referenced_tasks.map((taskText) => (
                        <Badge key={taskText} variant="primary" className="text-[11px]">
                          {taskText}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {turn.sender === 'assistant' && turn.meta && (
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge variant="neutral" className="text-[10px]">
                        {turn.meta.provider === 'nvidia'
                          ? `NVIDIA AI Live${turn.meta.model_used ? ` · ${turn.meta.model_used.split('/').pop()}` : ''}`
                          : turn.meta.provider === 'gemini'
                            ? 'Gemini AI Live'
                            : 'Care Engine'}
                      </Badge>
                      <Badge
                        variant={
                          turn.meta.triage_level === 'urgent'
                            ? 'danger'
                            : turn.meta.triage_level === 'caution'
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {turn.meta.triage_level}
                      </Badge>
                    </div>
                  )}

                  {turn.meta?.suggest_sos && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="mt-2.5 min-h-[44px] w-full"
                      isLoading={triggerSos.isPending || triggerEmergencyMut.isPending}
                      onClick={() => {
                        void triggerEmergencyMut.mutateAsync({
                          emergency_type: 'medical_emergency',
                          severity: 'critical',
                          reason: 'Emergency symptom reported via Elder Care AI Health Assistant',
                          is_simulation: false,
                          location_consent: true,
                        });
                        void triggerSos.mutateAsync({
                          reason: 'Emergency symptom reported via Elder Care AI Health Assistant',
                        });
                      }}
                    >
                      <PhoneCall className="h-4 w-4" aria-hidden="true" />
                      <span>{t.assistant.urgentActionLabel}</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div
                aria-label="Typing indicator"
                className="flex items-center gap-2 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)]"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
                <span>{t.assistant.sendingLabel}</span>
                <span className="inline-flex gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--brand-primary)]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--brand-primary)] [animation-delay:120ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--brand-primary)] [animation-delay:240ms]" />
                </span>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--border-subtle)] px-3 py-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendMessage(prompt, false)}
                className="shrink-0 cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--brand-primary-soft)]"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draft, false);
            }}
            className="flex items-center gap-2 border-t border-[var(--border-subtle)] p-3"
          >
            <Input
              aria-label={t.assistant.placeholder}
              placeholder={t.assistant.placeholder}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="min-h-[44px] flex-1"
            />
            <Button
              type="submit"
              size="md"
              className="min-h-[44px] shrink-0"
              disabled={!draft.trim() || isSending}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{t.assistant.sendLabel}</span>
            </Button>
          </form>

          <p className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-[11px] leading-snug text-[var(--text-secondary)]">
            {t.assistant.disclaimer}
          </p>
        </section>
      )}
    </div>
  );
}
