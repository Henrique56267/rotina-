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

## 3. Iniciar a aplicação

No terminal do Codespaces:

```bash
npm run dev
```

O ambiente encaminha:
- **5173** — interface web da AVENIQ AI (abre no navegador).
- **3001** — API do servidor.

O Vite apresenta a interface na porta 5173 e o servidor Express atende pela porta 3001. Use a URL pública encaminhada pelo próprio Codespaces; não publique a porta da API sem autenticação e configuração de produção.

## 4. Verificar o LLM ativo

Abra `/api/health` na URL encaminhada da API. O JSON informa quais provedores estão configurados. Com uma chave válida, Gemini ou Groq deve aparecer com `configured: true`; a seleção ativa é apresentada também em **Configurações → Provedores de IA** após entrar na aplicação.

Envie uma mensagem simples no chat. A interface deve indicar o provedor em uso. Se aparecer **Motor Local Determinístico**, a resposta não veio de um LLM em nuvem: confira a variável, reinicie o Codespace e verifique a validade, disponibilidade e cota da chave.

## 5. Testes antes de publicar

```bash
npm run typecheck
npm test
npm run build
```

O GitHub Actions executa esses mesmos passos automaticamente em pushes e pull requests. Os testes automatizados usam respostas simuladas para validar o formato das requisições e o streaming; eles não substituem um teste real com uma chave válida.

## Limite importante

Codespaces serve para desenvolver, testar e demonstrar a aplicação. Ele pode parar por inatividade e não deve ser tratado como servidor de produção 24/7. Para disponibilizar a AVENIQ continuamente, será necessário publicar o backend em um serviço de hospedagem, configurar armazenamento persistente para o banco SQLite ou migrar para um banco gerenciado, além de definir segredos persistentes de produção e HTTPS.
