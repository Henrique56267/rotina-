# Integrações e Credenciais — AVENIQ AI

A AVENIQ não deve tratar um cartão de catálogo como uma conexão operacional. O estado **Conectado e verificado** só é gravado depois de uma autorização válida ou de uma chamada de verificação real. O campo de implementação separa conectores prontos, parciais e planejados.

## 1. Provedores de IA em nuvem

As chaves devem existir somente no ambiente do servidor. Nunca as coloque em variáveis `VITE_*`, código do navegador ou arquivos versionados.

### Google Gemini Developer API

```env
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta
```

Crie a chave no https://aistudio.google.com/. Documentação: https://ai.google.dev/gemini-api/docs

### Groq Cloud

```env
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
GROQ_BASE_URL=https://api.groq.com/openai/v1
```

Crie a chave em https://console.groq.com/. Modelos e limites: https://console.groq.com/docs/models

### Anthropic Claude e OpenAI compatível

Consulte `.env.example` para as variáveis `ANTHROPIC_*` e `OPENAI_*`. O roteador tenta provedores configurados segundo `AVENIQ_PRIMARY_PROVIDER`; só troca de provedor antes do primeiro token. Se todos falharem antes da resposta, o motor local assume e identifica esse modo.

Cotas, preços, disponibilidade de modelos e gratuidade dependem da conta de cada provedor. Não há garantia de uso gratuito ou ilimitado.

## 2. Google Workspace — OAuth operacional

Google Calendar e Gmail possuem fluxo OAuth 2.0 Authorization Code no backend:

- Início autenticado: `GET /api/connectors/oauth/google/start?service=google_calendar` ou `service=gmail`.
- Callback público de uso único: `GET /api/connectors/oauth/google/callback`.
- Eventos do calendário: `GET /api/connectors/google/calendar/events?maxResults=10`.
- Mensagens recentes do Gmail: `GET /api/connectors/google/gmail/messages?maxResults=10`.
- Cada serviço solicita apenas seu escopo de leitura. Os tokens são armazenados criptografados com AES-256-GCM, renovados no servidor e vinculados ao usuário que iniciou o OAuth. O fluxo exige `AVENIQ_ENCRYPTION_KEY` persistente; sem ela o OAuth é bloqueado.
- Desconectar remove as credenciais locais e tenta revogar o token no Google.
- A AVENIQ consulta Calendar quando a pergunta menciona agenda/eventos e consulta Gmail quando a pergunta menciona e-mails/caixa de entrada.

Escopos solicitados:
- Calendar: `https://www.googleapis.com/auth/calendar.events.readonly`.
- Gmail: `https://www.googleapis.com/auth/gmail.readonly`.

**Limite desta fase:** a AVENIQ lê eventos e metadados/prévias de mensagens. Criação/alteração de eventos, criação de rascunhos e envio de e-mails ainda não estão implementados. Nenhuma operação de escrita é anunciada como concluída.

Para configurar o cliente OAuth:
1. Ative Google Calendar API e Gmail API no projeto Google Cloud.
2. Configure a tela de consentimento e adicione o titular como test user enquanto estiver em Testing.
3. Crie um OAuth Client ID do tipo Web application.
4. Cadastre como Authorized redirect URI a URL pública da porta 3001 do Codespaces terminando em `/api/connectors/oauth/google/callback`.
5. Crie Codespaces secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REDIRECT_URI`; autorize o repositório e reinicie o Codespace.

Guia completo: [docs/CODESPACES.md](CODESPACES.md)

Documentação Google:
- OAuth Web Server: https://developers.google.com/identity/protocols/oauth2/web-server
- Calendar events.list: https://developers.google.com/calendar/api/v3/reference/events/list
- Gmail messages.list: https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list
- Status Testing e usuários de teste: https://support.google.com/cloud/answer/15549945

Observação: projetos OAuth externos em Testing podem emitir refresh tokens que expiram em sete dias quando solicitam escopos de dados do Google Workspace. Para operação contínua, revise publicação e verificação do app.

## 3. Estado atual dos conectores externos

| Serviço | Estado no código | O que está efetivamente disponível |
|---|---|---|
| Open-Meteo | Pronto | Consulta de clima por coordenadas; não exige chave. |
| Google Calendar | Pronto | OAuth e leitura de próximos eventos do calendário principal. |
| Gmail | Pronto | OAuth, leitura de metadados e prévias de mensagens recentes. |
| GitHub | Parcial | Validação de Personal Access Token; operações de repositório/issue ainda não conectadas aos agentes. |
| Notion | Parcial | Validação de token; leitura/criação de páginas ainda não operacional. |
| Telegram | Parcial | Validação do bot via `getMe`; envio/recebimento de mensagens ainda não ligado ao executor. |
| Home Assistant | Parcial | Validação do endpoint; leitura de estados e controle de dispositivos ainda não operacional. |
| Google Drive | Planejado | Sem OAuth/consulta de arquivos implementados. |
| Outlook / Microsoft 365 | Planejado | Sem OAuth/Graph implementado. |
| Microsoft Teams | Planejado | Sem integração Graph implementada. |
| OneDrive | Planejado | Sem integração Graph implementada. |
| Slack | Planejado | Sem OAuth e operações implementadas. |
| Dropbox | Planejado | Sem OAuth e leitura de arquivos implementados. |
| WhatsApp Business Platform | Planejado | Sem fluxo Meta Cloud API/webhooks/envio implementado. Não acessa WhatsApp pessoal. |
| Trello / Asana / ClickUp | Planejado | Apenas item de catálogo; adaptadores não implementados. |

## 4. Governança e limites de execução

- Ações internas de tarefas, agenda local, memória e documentos usam fila de aprovação e verificação pós-execução.
- Envio externo de e-mail/mensagem continua bloqueado enquanto um executor específico e um fluxo de aprovação não estiverem implementados.
- Nenhum dispositivo é controlado só porque Home Assistant aparece no catálogo.
- Ações externas exigem autenticação válida, escopo mínimo, aprovação quando aplicável e verificação do resultado.
- Não há acesso oculto ao WhatsApp pessoal, e-mail, microfone ou recursos do sistema operacional.
- Em produção, configure `AVENIQ_SESSION_SECRET` e `AVENIQ_ENCRYPTION_KEY` persistentes. Não use chaves efêmeras com tokens OAuth que precisam sobreviver a reinícios.
- Use limites de uso e orçamento nos provedores de LLM; nunca presuma disponibilidade ilimitada.
