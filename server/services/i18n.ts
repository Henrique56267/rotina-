import type { SupportedLocale } from '../../shared/types.js';

export const SUPPORTED_LOCALES: Array<{ code: SupportedLocale; label: string; native: string }> = [
  { code: 'pt-BR', label: 'Portuguese (Brazil)', native: 'Português (BR)' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'zh', label: 'Mandarin Chinese', native: '中文' },
];

const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  'pt-BR': 'Brazilian Portuguese (pt-BR)',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  ja: 'Japanese',
  zh: 'Mandarin Chinese',
};

export function getLanguageName(locale: SupportedLocale): string {
  return LANGUAGE_NAMES[locale] || LANGUAGE_NAMES['pt-BR'];
}

export function detectLocaleFromMessage(text: string, fallback: SupportedLocale): SupportedLocale {
  const lower = text.toLowerCase();

  // Explicit language switch requests
  if (/(continue|responda|fale|switch|speak|answer)\s+(em|in)\s+(portugu[eê]s|pt-br|portuguese)/i.test(text)) {
    return 'pt-BR';
  }
  if (/(continue|responda|fale|switch|speak|answer)\s+(em|in)\s+(ingl[eê]s|english)/i.test(text)) {
    return 'en';
  }
  if (/(continue|responda|fale|switch|speak|answer|habla)\s+(em|in|en)\s+(espanhol|espa[ñn]ol|spanish)/i.test(text)) {
    return 'es';
  }
  if (/(continue|responda|fale|switch|speak|réponds)\s+(em|in|en)\s+(franc[eê]s|fran[çc]ais|french)/i.test(text)) {
    return 'fr';
  }
  if (/(continue|responda|fale|switch|speak|antworte)\s+(em|in|auf)\s+(alem[aã]o|deutsch|german)/i.test(text)) {
    return 'de';
  }
  if (/(continue|responda|fale|switch|speak|rispondi)\s+(em|in)\s+(italiano|italian)/i.test(text)) {
    return 'it';
  }
  if (/(japon[eê]s|japanese|日本語で)/i.test(text)) return 'ja';
  if (/(mandarim|chin[eê]s|chinese|中文)/i.test(text)) return 'zh';

  // Script detection
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';

  // Quick phrase cues
  if (/\b(let's organize|what do i have|good morning|my schedule|please summarize|running late|remind me)\b/.test(lower)) {
    return 'en';
  }
  if (/\b(buenos d[ií]as|mi agenda|mis tareas|organiza mi d[ií]a|estoy retrasado)\b/.test(lower)) {
    return 'es';
  }
  if (/\b(bonjour|mon agenda|mes t[âa]ches|organise ma journ[ée]e)\b/.test(lower)) {
    return 'fr';
  }
  if (/\b(guten morgen|meine aufgaben|mein tag|organisiere meinen tag)\b/.test(lower)) {
    return 'de';
  }
  if (/\b(buongiorno|la mia agenda|i miei compiti|organizza la mia giornata)\b/.test(lower)) {
    return 'it';
  }
  if (/\b(bom dia|boa tarde|boa noite|minha agenda|minhas tarefas|estou atrasado|organize meu dia|rotina|compromissos|mem[óo]ria)\b/.test(lower)) {
    return 'pt-BR';
  }

  return fallback;
}

export function formatLocalDateTime(iso: string, locale: SupportedLocale, timezone: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getTodayDateString(timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: timezone,
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // ignore
  }
  return new Date().toISOString().slice(0, 10);
}
