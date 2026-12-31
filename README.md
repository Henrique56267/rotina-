# AVENIQ AI

> **Inteligência que transforma possibilidades em realidade.**

Plataforma modular de **assistente pessoal universal com inteligência artificial**, construída em TypeScript (React + Vite + Express + SQLite nativo `node:sqlite`), integrando o módulo independente **Rotina Mais Leve**.

---

## O que funciona imediatamente (sem chaves externas)

- **Autenticação segura & isolamento de usuários**: cadastro, login, logout, hash `scrypt` com salt aleatório por usuário, sessões com token SHA-256 em cookie `HttpOnly` e isolamento `user_id` em todas as tabelas.
- **AVENIQ CORE (orquestrador multiagente com 10 agentes)**: roteamento estruturado (`core`, `life`, `voice`, `memory`, `connect`, `communication`, `knowledge`, `planner`, `automation`, `device`), streaming SSE, persistência de `agent_runs` e cancelamento real via `AbortController`.
- **Motor Local Determinístico transparente**: quando nenhuma chave de provedor LLM em nuvem (`GEMINI_API_KEY`, `GROQ_API_KEY`, `ANTHROPIC_API_KEY` ou `OPENAI_API_KEY`) está configurada, a interface exibe claramente o aviso **"Modo local (sem chave LLM)"** e executa consultas e propostas reais diretamente sobre o banco SQLite (sem se apresentar falsamente como um modelo generativo).
- **AVENIQ MEMORY (6 camadas)**: `conversation`, `session`, `preference`, `activity`, `long_term` e `temporal` com busca semântica local, deduplicação, validade temporal, origem, confiança, bloqueio automático de dados sensíveis inferidos e ativação/desativação individual.
- **AVENIQ LIFE + Rotina Mais Leve**: tarefas, compromissos, detecção de conflitos de agenda, plano dinâmico *"Tenho pouco tempo hoje"*, projetos, contatos autorizados e módulo independente de hábitos leves (`server/modules/rotinaMaisLeve/`).
- **AVENIQ KNOWLEDGE**: documentos e notas pessoais com busca semântica local, tags e referências de origem.
- **AVENIQ VOICE**: interface de voz via Web Speech API nativa do navegador com consentimento explícito de microfone, orb animado de presença, seletor de voz/velocidade, interrupção imediata e histórico.
- **Governança de Ações (Categorias A–D)**: fila de aprovação explícita, idempotência, verificação real pós-execução e reautenticação por senha para ações Categoria D (alto impacto).
- **AVENIQ CONNECT**: catálogo modular sem conexões fictícias. Suporta verificação real imediata para **Open-Meteo** (pública, sem chave), **GitHub**, **Notion**, **Telegram Bot API** e **Home Assistant** (com token criptografado em AES-256-GCM).
- **AVENIQ PROACTIVE**: alertas gerados a partir de conflitos, prazos, tarefas atrasadas, aprovações pendentes e carga da rotina, respeitando horários silenciosos.
- **Minha privacidade e meus acessos (LGPD)**: inventário de dados, controles de consentimento, auditoria, exportação JSON completa, limpeza seletiva e exclusão definitiva da conta com confirmação de senha.
- **Multilíngue (8 idiomas)**: `pt-BR`, `en`, `es`, `fr`, `de`, `it`, `ja`, `zh` com detecção e alternância imediata.

---

## Como executar localmente

Requisito: **Node.js >= 22.5** (usa `node:sqlite` nativo).

```bash
cp .env.example .env
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`

### Testes e build

```bash
npm run typecheck
npm test
npm run build
```

---

## Dependências externas opcionais

Consulte:
- [`docs/CODESPACES.md`](docs/CODESPACES.md) — executar a aplicação na nuvem pelo GitHub Codespaces, configurar segredos e validar o LLM ativo.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — arquitetura modular, agentes, camadas e fases.
- [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md) — exatamente quais credenciais/OAuth faltam para cada provedor e conector.
- [`docs/SECURITY_PRIVACY.md`](docs/SECURITY_PRIVACY.md) — controles de segurança, LGPD e limites operacionais.

## Habilidade incluída

O repositório também contém a habilidade [`.agents/skills/ui_ux_pro_max/`](.agents/skills/ui_ux_pro_max/SKILL.md).