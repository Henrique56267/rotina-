import type { ActionCategory, AgentId } from '../../shared/types.js';

export interface AgentDefinition {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  allowedCategories: ActionCategory[];
  contextSlices: Array<'preferences' | 'memories' | 'tasks' | 'events' | 'projects' | 'contacts' | 'documents' | 'connectors' | 'rotina'>;
  keywords: RegExp;
}

export const AGENT_REGISTRY: Record<AgentId, AgentDefinition> = {
  core: {
    id: 'core',
    name: 'AVENIQ CORE',
    role: 'Coordenação Central',
    description: 'Interpreta intenções, orquestra agentes especializados, aplica limites de segurança e consolida respostas.',
    allowedCategories: ['A'],
    contextSlices: ['preferences', 'memories', 'connectors'],
    keywords: /.*/,
  },
  life: {
    id: 'life',
    name: 'AVENIQ LIFE',
    role: 'Rotina e Organização Pessoal',
    description: 'Administra tarefas, compromissos, prioridades, conflitos e o módulo Rotina Mais Leve.',
    allowedCategories: ['A', 'B', 'C'],
    contextSlices: ['preferences', 'tasks', 'events', 'rotina'],
    keywords: /(rotina|tarefa|agenda|hoje|amanh[ãa]|compromisso|reuni[ãa]o|atrasad|tempo|prioridade|h[áa]bito|schedule|today|tomorrow|task|routine|late|habit)/i,
  },
  voice: {
    id: 'voice',
    name: 'AVENIQ VOICE',
    role: 'Conversação por Voz',
    description: 'Gerencia transcrição, síntese de fala, troca de idioma e consentimento de microfone.',
    allowedCategories: ['A'],
    contextSlices: ['preferences'],
    keywords: /(voz|falar|fale|microfone|ouvir|audio|áudio|voice|speak|listen|mute)/i,
  },
  memory: {
    id: 'memory',
    name: 'AVENIQ MEMORY',
    role: 'Memória e Contexto',
    description: 'Recupera e organiza as 6 camadas de memória autorizada, respeitando validade e sensibilidade.',
    allowedCategories: ['A', 'B', 'D'],
    contextSlices: ['preferences', 'memories'],
    keywords: /(lembr|mem[óo]ria|guarde|salve|esque[çc]a|prefer[eê]ncia|remember|memory|save|forget|preference)/i,
  },
  connect: {
    id: 'connect',
    name: 'AVENIQ CONNECT',
    role: 'Integrações Oficiais',
    description: 'Monitora conectores autorizados, escopos OAuth e estado real de verificação de cada serviço.',
    allowedCategories: ['A'],
    contextSlices: ['connectors'],
    keywords: /(integr|conect|google|outlook|calendar|github|notion|slack|telegram|whatsapp|dropbox|clima|tempo|weather|oauth|api)/i,
  },
  communication: {
    id: 'communication',
    name: 'AVENIQ COMMUNICATION',
    role: 'E-mails e Mensagens',
    description: 'Resume mensagens autorizadas, prepara rascunhos e solicita confirmação antes de enviar externamente.',
    allowedCategories: ['A', 'B', 'C'],
    contextSlices: ['contacts', 'connectors'],
    keywords: /(e-?mail|mensagem|rascunho|respond|enviar|carta|avise|mail|message|draft|reply|send)/i,
  },
  knowledge: {
    id: 'knowledge',
    name: 'AVENIQ KNOWLEDGE',
    role: 'Documentos e Pesquisas',
    description: 'Pesquisa documentos, notas e ideias pessoais citando origem e data.',
    allowedCategories: ['A', 'B'],
    contextSlices: ['documents', 'projects'],
    keywords: /(document|nota|pesquis|arquiv|resum|fonte|ideia|knowledge|note|search|file|doc|summary)/i,
  },
  planner: {
    id: 'planner',
    name: 'AVENIQ PLANNER',
    role: 'Planejamento e Decisões',
    description: 'Estrutura planos diários/semanais/mensais, compara alternativas e avalia riscos com cautela.',
    allowedCategories: ['A', 'B'],
    contextSlices: ['tasks', 'events', 'projects', 'rotina'],
    keywords: /(planej|plano|semana|m[eê]s|objetivo|decis[ãa]o|compar|estrat[ée]gi|organizar tudo|plan|goal|decision|week|month|compare)/i,
  },
  automation: {
    id: 'automation',
    name: 'AVENIQ AUTOMATION',
    role: 'Execução Supervisionada',
    description: 'Prepara ações com categorias A/B/C/D, exige aprovação explícita e verifica resultados.',
    allowedCategories: ['A', 'B', 'C', 'D'],
    contextSlices: ['tasks', 'events', 'connectors'],
    keywords: /(autom|execut|aprova|criar|marque|agend|apag|exclu|delete|create|book|schedule|automate|approve)/i,
  },
  device: {
    id: 'device',
    name: 'AVENIQ DEVICE',
    role: 'Dispositivos e Ambiente',
    description: 'Interface preparada para dispositivos compatíveis (ex.: Home Assistant) com permissão explícita.',
    allowedCategories: ['A', 'C'],
    contextSlices: ['connectors'],
    keywords: /(l[âa]mpada|luz|casa|termostato|sensor|dispositivo|smart home|home assistant|light|device)/i,
  },
};

export function listAgents() {
  return Object.values(AGENT_REGISTRY).map(({ keywords: _kw, ...rest }) => rest);
}

export function routeAgentsForQuery(query: string): AgentId[] {
  const matched: AgentId[] = ['core'];
  const candidates: AgentId[] = [
    'life',
    'memory',
    'connect',
    'communication',
    'knowledge',
    'planner',
    'automation',
    'voice',
    'device',
  ];
  for (const id of candidates) {
    if (AGENT_REGISTRY[id].keywords.test(query)) {
      matched.push(id);
    }
  }
  return matched.slice(0, 4);
}
