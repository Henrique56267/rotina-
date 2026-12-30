# Executar a AVENIQ AI no GitHub Codespaces

Este repositório inclui um Dev Container com Node.js 22 e encaminhamento automático das portas da aplicação. O Codespaces é um ambiente de desenvolvimento na nuvem; não é, por si só, uma hospedagem de produção permanente.

## 1. Abrir a versão correta

Abra o repositório no GitHub, selecione a branch `feat/cloud-llm-gemini-groq` e crie um Codespace nessa branch.

Se já estiver dentro de um Codespace, abra o terminal e execute:

```bash
git fetch origin
git switch feat/cloud-llm-gemini-groq
npm ci
```

Se o GitHub pedir para reconstruir o container após adicionar `.devcontainer/devcontainer.json`, escolha **Rebuild Container**.

## 2. Configurar as chaves com segurança

Recomendado: use os **Codespaces secrets** da sua conta GitHub. Em GitHub → Settings → Codespaces → Codespaces secrets, crie:

| Nome | Finalidade |
|---|---|
| `GEMINI_API_KEY` | Chave do Google AI Studio |
| `GROQ_API_KEY` | Chave da Groq Cloud |

Ao criar cada segredo, permita o acesso ao repositório `Henrique56267/rotina-`. Depois, reinicie o Codespace para que as variáveis de ambiente sejam carregadas.

Links para gerar as chaves:
- Google AI Studio: https://aistudio.google.com/
- Groq Console: https://console.groq.com/

Não cole essas chaves no chat, em arquivos versionados, no frontend ou em comandos que fiquem salvos no histórico do terminal.

Alternativa apenas para desenvolvimento local: copie `.env.example` para `.env` e preencha as variáveis no servidor. O arquivo `.env` está no `.gitignore`; confirme isso antes de qualquer commit.

Antes de armazenar tokens OAuth, crie também o segredo persistente `AVENIQ_ENCRYPTION_KEY`. Gere o valor no terminal com:

```bash
openssl rand -hex 32
```

Copie o valor diretamente para GitHub → Settings → Codespaces → Codespaces secrets. **Não o envie no chat nem faça commit dele.** Sem essa chave, a AVENIQ bloqueia o início do OAuth para evitar armazenar credenciais que ficariam ilegíveis depois de reiniciar o Codespace.

## 3. Habilitar Google Calendar e Gmail

A conexão do Google usa OAuth 2.0 Authorization Code no servidor. Configure uma vez um cliente OAuth do tipo **Web application** no Google Cloud Console:

1. Ative **Google Calendar API** e **Gmail API** no projeto Google Cloud.
2. Configure a tela de consentimento OAuth e adicione a sua conta Google como usuário de teste enquanto o aplicativo estiver em Testing.
3. Crie um OAuth Client ID do tipo Web application.
4. Na lista de **Authorized redirect URIs**, cadastre exatamente a URL pública da porta 3001 do seu Codespace, seguida de:

```text
/api/connectors/oauth/google/callback
```

Para localizar a URL correta, abra a aba **Ports** do Codespaces, copie a URL encaminhada da porta **3001** e acrescente o caminho acima. Não use a URL da porta 5173 como callback.

Crie estes quatro **Codespaces secrets**, permitindo acesso ao repositório `Henrique56267/rotina-`:

| Nome | Valor |
|---|---|
| `GOOGLE_CLIENT_ID` | Client ID criado no Google Cloud |
| `GOOGLE_CLIENT_SECRET` | Client secret do mesmo cliente |
| `GOOGLE_REDIRECT_URI` | URL pública completa da porta 3001 terminando em `/api/connectors/oauth/google/callback` |
| `AVENIQ_ENCRYPTION_KEY` | Chave persistente de 64 caracteres hexadecimais, gerada com `openssl rand -hex 32` |

Reinicie o Codespace depois de cadastrar os quatro segredos. A aplicação encaminha o retorno OAuth para a origem pública da interface que iniciou a autorização.

**Escopos solicitados, separados por serviço:**
- Google Calendar: `https://www.googleapis.com/auth/calendar.events.readonly`.
- Gmail: `https://www.googleapis.com/auth/gmail.readonly`.

A AVENIQ armazena tokens no servidor com AES-256-GCM e não os devolve ao navegador. Nesta entrega, a leitura de eventos e de mensagens está implementada; criar/alterar eventos, criar rascunhos e enviar e-mails ainda não estão habilitados.

Atenção: aplicações OAuth externas mantidas em **Testing** podem receber refresh tokens que expiram em sete dias quando solicitam escopos do Google Workspace. Para uso contínuo, revise o status de publicação, os requisitos de verificação e as políticas do Google antes de disponibilizar a integração a outras pessoas. Consulte:
- https://developers.google.com/identity/protocols/oauth2/web-server
- https://developers.google.com/identity/protocols/oauth2
- https://support.google.com/cloud/answer/15549945

## 4. Iniciar a aplicação

No terminal do Codespaces:

```bash
npm run dev
```

O ambiente encaminha:
- **5173** — interface web da AVENIQ AI (abre no navegador).
- **3001** — API do servidor.

O Vite apresenta a interface na porta 5173 e o servidor Express atende pela porta 3001. Use a URL pública encaminhada pelo próprio Codespaces; não publique a porta da API sem autenticação e configuração de produção.

## 5. Verificar o LLM ativo

Abra `/api/health` na URL encaminhada da API. O JSON informa quais provedores estão configurados. Com uma chave válida, Gemini ou Groq deve aparecer com `configured: true`; a seleção ativa é apresentada também em **Configurações → Provedores de IA** após entrar na aplicação.

Envie uma mensagem simples no chat. A interface deve indicar o provedor em uso. Se aparecer **Motor Local Determinístico**, a resposta não veio de um LLM em nuvem: confira a variável, reinicie o Codespace e verifique a validade, disponibilidade e cota da chave.

## 6. Testes antes de publicar

```bash
npm run typecheck
npm test
npm run build
```

O GitHub Actions executa esses mesmos passos automaticamente em pushes e pull requests. Os testes automatizados usam respostas simuladas para validar o formato das requisições e o streaming; eles não substituem um teste real com uma chave válida.

## Limite importante

Codespaces serve para desenvolver, testar e demonstrar a aplicação. Ele pode parar por inatividade e não deve ser tratado como servidor de produção 24/7. Para disponibilizar a AVENIQ continuamente, será necessário publicar o backend em um serviço de hospedagem, configurar armazenamento persistente para o banco SQLite ou migrar para um banco gerenciado, além de definir segredos persistentes de produção e HTTPS.
