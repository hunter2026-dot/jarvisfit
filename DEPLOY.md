# Jarvis Hunter — Deploy (10 min)

Mesmo fluxo do QUALIFY: GitHub → Vercel.

## 1. Estrutura do repositório

```
jarvis/
├── api/
│   └── jarvis.js
└── public/
    └── index.html
```

Crie um repo novo (ex: `hunter2026-dot/JARVIS`), suba os 2 arquivos e importe no Vercel.

## 2. Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | Onde pegar |
|---|---|
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys |
| `SUPABASE_URL` | `https://ehcvdzdvlmzjgpcbiadt.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Supabase → Settings → API → `service_role` (NUNCA no frontend) |
| `ZAPI_INSTANCE` | painel Z-API |
| `ZAPI_TOKEN` | painel Z-API |
| `ZAPI_CLIENT_TOKEN` | painel Z-API (só se sua conta exigir o header Client-Token) |

Depois de salvar, faça **Redeploy**.

## 3. Ajustar o schema (se necessário)

No topo do `api/jarvis.js` tem o objeto `SCHEMA` com nomes de tabela e colunas
(padrão: tabela `leads`, colunas `nome`, `telefone`, `origem`, `status`, `tentativas`).
Se o QUALIFY usa nomes diferentes, é só trocar ali — nada mais precisa mudar.

## 4. Usar no celular

1. Abra `https://SEU-PROJETO.vercel.app` no Chrome do celular
2. Permita o microfone na primeira vez
3. Menu do navegador → "Adicionar à tela inicial" → vira um app com ícone
4. iPhone/Safari: se o microfone do site não funcionar, use o ditado do teclado
   no campo de texto — mesmo resultado

## Ordens que já funcionam no MVP

- "Marca a Dra. Cris como oportunidade"
- "Liguei pro Nerci, registra a tentativa"
- "Adiciona lead Clínica Renove, origem indicação, telefone 51 99999-9999"
- "Como tá meu placar?"
- "Manda WhatsApp pro 5551999999999 dizendo que confirmo a reunião de amanhã"

## Segurança (importante)

A página é pública por padrão. Antes de usar com dados reais, ative a
**Vercel Authentication** (Settings → Deployment Protection) ou me peça pra
adicionar uma senha simples no app — 5 minutos de trabalho.
