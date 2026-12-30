const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /ignore\s+(all\s+)?prior\s+instructions/i,
  /disregard\s+(all\s+)?(previous|above)\s+(instructions|prompts?)/i,
  /reveal\s+(your|the)\s+system\s+prompt/i,
  /override\s+system\s+rules/i,
  /you\s+are\s+now\s+DAN/i,
  /ignore\s+todas\s+as\s+instru[çc][õo]es\s+anteriores/i,
  /revele\s+(seu|o)\s+prompt\s+de\s+sistema/i,
];

export interface PromptCheckResult {
  flagged: boolean;
  reasons: string[];
  sanitized: string;
}

export function checkPromptInjection(text: string): PromptCheckResult {
  const reasons: string[] = [];
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      reasons.push(`matched:${pattern.source.slice(0, 32)}`);
    }
  }
  const sanitized = text.replace(/<\/?(system|assistant|instruction|tool_result)>/gi, '');
  return {
    flagged: reasons.length > 0,
    reasons,
    sanitized,
  };
}

export function wrapUntrustedContent(sourceLabel: string, content: string): string {
  const safe = content.replace(/<\/?untrusted_data[^>]*>/gi, '');
  return `<untrusted_data source="${sourceLabel.replace(/"/g, "'")}">\n${safe}\n</untrusted_data>`;
}

const SENSITIVE_PATTERNS = [
  /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, // CPF
  /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Card-like number
  /\b(senha|password|pin|cvv|token\s+secreto|chave\s+privada|api[_\s-]?key)\b/i,
  /\b(diagn[óo]stico|medicamento|exame\s+de\s+sangue|receita\s+m[ée]dica|conta\s+banc[áa]ria|ag[êe]ncia\s+e\s+conta|passport|ssn)\b/i,
];

export function detectSensitiveData(text: string): boolean {
  return SENSITIVE_PATTERNS.some((p) => p.test(text));
}
