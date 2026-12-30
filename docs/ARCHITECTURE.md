# Arquitetura — AVENIQ AI

## Visão geral

```text
shared/types.ts                  Tipos compartilhados Frontend ↔ Backend
server/
  config.ts                      Variáveis de ambiente seguras (zero segredos no código)
  db/index.ts                    SQLite (node:sqlite) + migrações + WAL + foreign keys
  security/
    crypto.ts                    scrypt + timingSafeEqual + SHA-256 + AES-256-GCM
    auth.ts                      Sessões HttpOnly/Bearer + isolamento por user_id
    rateLimit.ts                 Limitador de taxa para auth e chat
    promptGuard.ts               Defesa contra prompt injection e detecção de dados sensíveis
  ai/
    types.ts                     Interface independente de provedor
    providers/anthropic.ts       Adaptador real Anthropic Claude Messages API (SSE)
    providers/openai.ts          Adaptador real OpenAI-compatível Chat Completions (SSE)
    router.ts                    Seleção e diagnóstico honesto dos provedores
  agents/
    registry.ts                  Definição dos 10 agentes especializados
    orchestrator.ts              AVENIQ CORE: contexto mínimo, limites, SSE, AbortController
  modules/
    rotinaMaisLeve/index.ts      Módulo independente de hábitos e carga leve
  services/
    memoryService.ts             6 camadas, busca semântica, deduplicação, expiração
    lifeService.ts               Tarefas, agenda, conflitos, projetos, contatos, vínculos
    knowledgeService.ts          Notas/documentos com busca semântica e fontes
    automationService.ts         Categorias A–D, idempotência, reautenticação, verificação
    connectorService.ts          Catálogo e verificação real via APIs oficiais
    proactiveService.ts          Alertas contextuais + horários silenciosos
    privacyService.ts            Painel LGPD, exportação JSON, limpeza e exclusão
    auditService.ts              Trilha completa de auditoria
    planService.ts               Estrutura de cotas e metering (sem preços fictícios)
    i18n.ts                      Detecção de idioma e formatação com fuso horário
  routes/                        Rotas Express REST e SSE
src/
  styles/aveniq.css              Design system AVENIQ (#071426, #1463F3, #00D4FF, #7657F6)
  lib/api.ts & i18n.ts           Cliente REST/SSE e dicionário 8 idiomas
  components/                    AveniqOrb, MarkdownLite
  views/                         11 telas funcionais conectadas às APIs reais
tests/aveniq.test.ts             Suíte automatizada (node:test)
```

## Status por Fase

- **Fase 1 (Núcleo)**: Implementada (auth, chat streaming SSE, provedor Claude + OpenAI + motor local transparente, histórico).
- **Fase 2 (Memória)**: Implementada (6 camadas, busca semântica, deduplicação, controle de validade e sensibilidade).
- **Fase 3 (Voz e Idiomas)**: Implementada via Web Speech API no navegador com consentimento explícito e 8 idiomas.
- **Fase 4 (Organização Pessoal)**: Implementada (tarefas, agenda, conflitos, plano dinâmico, Rotina Mais Leve, alertas proativos).
- **Fase 5 (Integrações)**: Infraestrutura modular pronta. Verificação real pronta para Open-Meteo, GitHub, Notion, Telegram Bot API e Home Assistant. Conectores OAuth (Google, Microsoft, Slack, Dropbox, WhatsApp Business) aguardam configuração de credenciais OAuth no servidor.
- **Fase 6 (Inteligência Proativa & Multiagente)**: Orquestrador 10 agentes, estados de execução, cancelamento real e governança Categorias A–D implementados.
- **Fase 7 (Ecossistema)**: Arquitetura preparada para Home Assistant e expansão multi-plataforma (app nativo complementar para recursos que exigem permissões do SO).
