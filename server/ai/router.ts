import { config } from '../config.js';
import type { ProviderStatusInfo } from '../../shared/types.js';
import type { AIProviderAdapter } from './types.js';
import { AnthropicProvider } from './providers/anthropic.js';
import { OpenAIProvider } from './providers/openai.js';
import { GeminiProvider } from './providers/gemini.js';
import { GroqProvider } from './providers/groq.js';

export function getExternalProviders(): AIProviderAdapter[] {
  return [new GeminiProvider(), new GroqProvider(), new AnthropicProvider(), new OpenAIProvider()];
}

/** Preferred cloud provider first, followed by every other configured adapter. */
export function selectProviderChain(): AIProviderAdapter[] {
  if (config.primaryProvider === 'local') return [];

  const configured = getExternalProviders().filter((provider) => provider.isConfigured());
  const preferred = configured.find((provider) => provider.id === config.primaryProvider);
  if (!preferred) return configured;

  return [preferred, ...configured.filter((provider) => provider.id !== preferred.id)];
}

export function selectActiveProvider(): AIProviderAdapter | null {
  return selectProviderChain()[0] ?? null;
}

export function getProviderStatuses(): ProviderStatusInfo[] {
  const providers = getExternalProviders();
  const active = selectActiveProvider();
  const cloudStatuses: ProviderStatusInfo[] = providers.map((provider) => ({
    id: provider.id,
    label: provider.label,
    model: provider.model,
    configured: provider.isConfigured(),
    active: active?.id === provider.id,
    supportsStreaming: true,
    note: provider.isConfigured()
      ? 'Credencial configurada. Disponibilidade e cotas serão verificadas durante a chamada.'
      : `Configure a variável de ambiente correspondente para habilitar ${provider.label}.`,
  }));

  return [
    ...cloudStatuses,
    {
      id: 'local',
      label: 'Motor Local Determinístico AVENIQ',
      model: 'local-rules-v1',
      configured: true,
      active: active === null,
      supportsStreaming: true,
      note: active === null
        ? 'Ativo: nenhum LLM em nuvem está configurado ou a preferência está definida como local. Não simula respostas generativas.'
        : 'Fallback determinístico quando provedores de nuvem não estão disponíveis.',
    },
  ];
}
