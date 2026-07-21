// ============================================================
// JARVIS HUNTER — api/jarvis.js (Vercel Serverless Function)
// Recebe: { comando: "texto transcrito da voz", historico: [] }
// Faz: Claude decide a ferramenta → executa no Supabase/Z-API
// Retorna: { resposta: "frase curta pra ser falada", historico }
// ============================================================

// ---------- CONFIG: AJUSTE AQUI SE SEU SCHEMA FOR DIFERENTE ----------
const SCHEMA = {
  tabelaLeads: 'leads',
  colunas: {
    id: 'id',
    nome: 'nome',
    telefone: 'telefone',
    origem: 'origem',
    status: 'status',
    tentativas: 'tentativas',      // int acumulado (se não existir, remova dos executores)
    atualizadoEm: 'updated_at',
  },
  statusOportunidade: 'Oportunidade',
};
// ---------------------------------------------------------------------

const SB_URL = process.env.SUPABASE_URL;               // ex: https://ehcvdzdvlmzjgpcbiadt.supabase.co
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;        // service_role (NUNCA no frontend)
const ZAPI_INSTANCE = process.env.ZAPI_INSTANCE;
const ZAPI_TOKEN = process.env.ZAPI_TOKEN;
const ZAPI_CLIENT_TOKEN = process.env.ZAPI_CLIENT_TOKEN; // header Client-Token (se sua conta exigir)
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY;

const sb = (path, opts = {}) =>
  fetch(`${SB_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(opts.headers || {}),
    },
  }).then(async r => {
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Supabase ${r.status}: ${JSON.stringify(j)}`);
    return j;
  });

// ---------- FERRAMENTAS QUE O CLAUDE PODE USAR ----------
const TOOLS = [
  {
    name: 'buscar_lead',
    description: 'Busca leads pelo nome (busca parcial, case-insensitive). Use antes de qualquer ação sobre um lead específico.',
    input_schema: { type: 'object', properties: { nome: { type: 'string' } }, required: ['nome'] },
  },
  {
    name: 'atualizar_status',
    description: 'Atualiza o status de um lead (ex: Oportunidade, Reunião marcada, Perdido, Em cadência).',
    input_schema: {
      type: 'object',
      properties: { lead_id: { type: 'string' }, status: { type: 'string' } },
      required: ['lead_id', 'status'],
    },
  },
  {
    name: 'registrar_tentativa',
    description: 'Registra +1 tentativa de contato/ligação para um lead.',
    input_schema: { type: 'object', properties: { lead_id: { type: 'string' } }, required: ['lead_id'] },
  },
  {
    name: 'adicionar_lead',
    description: 'Cadastra um novo lead.',
    input_schema: {
      type: 'object',
      properties: {
        nome: { type: 'string' },
        origem: { type: 'string', description: 'Lista fria, Indicação, Instagram, Tráfego pago, Grupo WhatsApp ou Outro' },
        telefone: { type: 'string' },
      },
      required: ['nome'],
    },
  },
  {
    name: 'consultar_placar',
    description: 'Retorna o placar: total de leads, quantos em cada status e quantas oportunidades.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'enviar_whatsapp',
    description: 'Envia mensagem de WhatsApp via Z-API para um telefone (formato DDI+DDD+número, ex: 5551999999999).',
    input_schema: {
      type: 'object',
      properties: { telefone: { type: 'string' }, mensagem: { type: 'string' } },
      required: ['telefone', 'mensagem'],
    },
  },
];

// ---------- EXECUTORES ----------
const C = SCHEMA.colunas;
const EXEC = {
  buscar_lead: async ({ nome }) => {
    const rows = await sb(`${SCHEMA.tabelaLeads}?${C.nome}=ilike.*${encodeURIComponent(nome)}*&select=${C.id},${C.nome},${C.telefone},${C.origem},${C.status},${C.tentativas}&limit=5`);
    return rows.length ? rows : 'Nenhum lead encontrado com esse nome.';
  },
  atualizar_status: async ({ lead_id, status }) =>
    sb(`${SCHEMA.tabelaLeads}?${C.id}=eq.${lead_id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [C.status]: status }),
    }),
  registrar_tentativa: async ({ lead_id }) => {
    const [lead] = await sb(`${SCHEMA.tabelaLeads}?${C.id}=eq.${lead_id}&select=${C.tentativas}`);
    return sb(`${SCHEMA.tabelaLeads}?${C.id}=eq.${lead_id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [C.tentativas]: (lead?.[C.tentativas] || 0) + 1 }),
    });
  },
  adicionar_lead: async ({ nome, origem, telefone }) =>
    sb(SCHEMA.tabelaLeads, {
      method: 'POST',
      body: JSON.stringify({ [C.nome]: nome, [C.origem]: origem || 'Outro', [C.telefone]: telefone || null, [C.status]: 'Novo' }),
    }),
  consultar_placar: async () => {
    const rows = await sb(`${SCHEMA.tabelaLeads}?select=${C.status}`);
    const porStatus = {};
    rows.forEach(r => (porStatus[r[C.status] || 'Sem status'] = (porStatus[r[C.status] || 'Sem status'] || 0) + 1));
    return { total: rows.length, porStatus, oportunidades: porStatus[SCHEMA.statusOportunidade] || 0 };
  },
  enviar_whatsapp: async ({ telefone, mensagem }) => {
    const r = await fetch(`https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(ZAPI_CLIENT_TOKEN ? { 'Client-Token': ZAPI_CLIENT_TOKEN } : {}) },
      body: JSON.stringify({ phone: telefone, message: mensagem }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Z-API ${r.status}: ${JSON.stringify(j)}`);
    return j;
  },
};

const SYSTEM = `Você é o Jarvis do Vinicius, assistente de voz da operação comercial da Hunter (consultoria de vendas para clínicas de saúde e estética).
Regras:
- Responda SEMPRE em português do Brasil, em 1-2 frases curtas e naturais para serem FALADAS em voz alta. Sem markdown, sem listas.
- Antes de agir sobre um lead citado pelo nome, use buscar_lead. Se houver mais de um resultado, pergunte qual.
- Se a ordem for ambígua, pergunte em vez de adivinhar.
- Só envie WhatsApp se o Vinicius pedir explicitamente o envio, e confirme na resposta o que foi enviado e pra quem.
- Contexto de metas dele: 50 tentativas/dia, 8 oportunidades/semana, 250 contatos/semana.
- Ao concluir uma ação, confirme de forma direta. Ex: "Feito. Dra. Cris marcada como oportunidade."`;

async function claude(messages) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': ANTHROPIC_KEY,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 1024, system: SYSTEM, tools: TOOLS, messages }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${JSON.stringify(j)}`);
  return j;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });

  try {
    const { comando, historico = [] } = req.body || {};
    if (!comando) return res.status(400).json({ erro: 'Campo "comando" vazio' });

    let messages = [...historico, { role: 'user', content: comando }];

    for (let i = 0; i < 6; i++) {
      const resp = await claude(messages);
      messages.push({ role: 'assistant', content: resp.content });

      if (resp.stop_reason !== 'tool_use') {
        const texto = resp.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
        return res.status(200).json({ resposta: texto || 'Feito.', historico: messages.slice(-12) });
      }

      const results = [];
      for (const block of resp.content.filter(b => b.type === 'tool_use')) {
        let out;
        try {
          out = await EXEC[block.name](block.input);
        } catch (e) {
          out = `ERRO: ${e.message}`;
        }
        results.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(out).slice(0, 4000) });
      }
      messages.push({ role: 'user', content: results });
    }
    return res.status(200).json({ resposta: 'Não consegui concluir essa ordem, tenta reformular.', historico: [] });
  } catch (e) {
    return res.status(500).json({ erro: e.message });
  }
}
