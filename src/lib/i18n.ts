import type { SupportedLocale } from '../../shared/types';

export const LOCALE_OPTIONS: Array<{ code: SupportedLocale; native: string; speechLang: string }> = [
  { code: 'pt-BR', native: 'Português (BR)', speechLang: 'pt-BR' },
  { code: 'en', native: 'English', speechLang: 'en-US' },
  { code: 'es', native: 'Español', speechLang: 'es-ES' },
  { code: 'fr', native: 'Français', speechLang: 'fr-FR' },
  { code: 'de', native: 'Deutsch', speechLang: 'de-DE' },
  { code: 'it', native: 'Italiano', speechLang: 'it-IT' },
  { code: 'ja', native: '日本語', speechLang: 'ja-JP' },
  { code: 'zh', native: '中文', speechLang: 'zh-CN' },
];

type Dict = {
  slogan: string;
  nav: {
    chat: string;
    dashboard: string;
    life: string;
    knowledge: string;
    memory: string;
    voice: string;
    automation: string;
    connect: string;
    proactive: string;
    privacy: string;
    settings: string;
  };
  groups: {
    core: string;
    life: string;
    intelligence: string;
    system: string;
  };
  common: {
    logout: string;
    save: string;
    create: string;
    delete: string;
    cancel: string;
    approve: string;
    reject: string;
    search: string;
    loading: string;
    empty: string;
    localMode: string;
    newChat: string;
    send: string;
    stop: string;
    connected: string;
    notConfigured: string;
  };
  auth: {
    login: string;
    register: string;
    name: string;
    email: string;
    password: string;
    submitLogin: string;
    submitRegister: string;
    privacyNote: string;
  };
};

const PT_BR: Dict = {
  slogan: 'Inteligência que transforma possibilidades em realidade.',
  nav: {
    chat: 'Central AVENIQ',
    dashboard: 'Dashboard',
    life: 'Rotina & Agenda',
    knowledge: 'Projetos & Docs',
    memory: 'Memória',
    voice: 'Voz Natural',
    automation: 'Agentes & Ações',
    connect: 'Integrações',
    proactive: 'Alertas Proativos',
    privacy: 'Privacidade e Acessos',
    settings: 'Configurações',
  },
  groups: {
    core: 'Núcleo',
    life: 'Vida Digital',
    intelligence: 'Inteligência',
    system: 'Controle',
  },
  common: {
    logout: 'Sair',
    save: 'Salvar',
    create: 'Adicionar',
    delete: 'Excluir',
    cancel: 'Cancelar',
    approve: 'Aprovar e executar',
    reject: 'Recusar',
    search: 'Pesquisar...',
    loading: 'Carregando...',
    empty: 'Nenhum registro ainda.',
    localMode: 'Modo local (sem chave LLM)',
    newChat: 'Nova conversa',
    send: 'Enviar',
    stop: 'Interromper',
    connected: 'Conectado',
    notConfigured: 'Requer configuração',
  },
  auth: {
    login: 'Entrar',
    register: 'Criar conta',
    name: 'Nome completo',
    email: 'E-mail',
    password: 'Senha (mín. 8 caracteres)',
    submitLogin: 'Acessar AVENIQ AI',
    submitRegister: 'Criar minha conta',
    privacyNote: 'Seus dados ficam isolados na sua conta. Nenhuma integração externa é ativada sem sua autorização explícita.',
  },
};

const EN: Dict = {
  slogan: 'Intelligence that turns possibilities into reality.',
  nav: {
    chat: 'AVENIQ Central',
    dashboard: 'Dashboard',
    life: 'Routine & Schedule',
    knowledge: 'Projects & Docs',
    memory: 'Memory',
    voice: 'Natural Voice',
    automation: 'Agents & Actions',
    connect: 'Integrations',
    proactive: 'Proactive Alerts',
    privacy: 'Privacy & Access',
    settings: 'Settings',
  },
  groups: {
    core: 'Core',
    life: 'Digital Life',
    intelligence: 'Intelligence',
    system: 'Control',
  },
  common: {
    logout: 'Sign out',
    save: 'Save',
    create: 'Add',
    delete: 'Delete',
    cancel: 'Cancel',
    approve: 'Approve & run',
    reject: 'Reject',
    search: 'Search...',
    loading: 'Loading...',
    empty: 'No items yet.',
    localMode: 'Local mode (no LLM key)',
    newChat: 'New conversation',
    send: 'Send',
    stop: 'Stop',
    connected: 'Connected',
    notConfigured: 'Setup required',
  },
  auth: {
    login: 'Sign in',
    register: 'Create account',
    name: 'Full name',
    email: 'Email',
    password: 'Password (min. 8 chars)',
    submitLogin: 'Enter AVENIQ AI',
    submitRegister: 'Create my account',
    privacyNote: 'Your data stays strictly isolated to your account. No external integration is activated without explicit consent.',
  },
};

const ES: Dict = {
  ...EN,
  slogan: 'Inteligencia que transforma posibilidades en realidad.',
  nav: {
    chat: 'Central AVENIQ',
    dashboard: 'Panel',
    life: 'Rutina y Agenda',
    knowledge: 'Proyectos y Docs',
    memory: 'Memoria',
    voice: 'Voz Natural',
    automation: 'Agentes y Acciones',
    connect: 'Integraciones',
    proactive: 'Alertas Proactivas',
    privacy: 'Privacidad y Accesos',
    settings: 'Configuración',
  },
  common: { ...EN.common, logout: 'Salir', save: 'Guardar', create: 'Agregar', delete: 'Eliminar', cancel: 'Cancelar', newChat: 'Nueva conversación', send: 'Enviar', stop: 'Detener' },
};

const FR: Dict = {
  ...EN,
  slogan: "L'intelligence qui transforme les possibilités en réalité.",
  nav: {
    chat: 'Central AVENIQ',
    dashboard: 'Tableau de bord',
    life: 'Routine & Agenda',
    knowledge: 'Projets & Docs',
    memory: 'Mémoire',
    voice: 'Voix Naturelle',
    automation: 'Agents & Actions',
    connect: 'Intégrations',
    proactive: 'Alertes Proactives',
    privacy: 'Confidentialité',
    settings: 'Paramètres',
  },
  common: { ...EN.common, logout: 'Déconnexion', save: 'Enregistrer', create: 'Ajouter', delete: 'Supprimer', cancel: 'Annuler', newChat: 'Nouvelle conversation', send: 'Envoyer', stop: 'Arrêter' },
};

const DE: Dict = {
  ...EN,
  slogan: 'Intelligenz, die Möglichkeiten in Realität verwandelt.',
  nav: {
    chat: 'AVENIQ Zentrale',
    dashboard: 'Übersicht',
    life: 'Routine & Kalender',
    knowledge: 'Projekte & Docs',
    memory: 'Gedächtnis',
    voice: 'Natürliche Stimme',
    automation: 'Agenten & Aktionen',
    connect: 'Integrationen',
    proactive: 'Proaktive Hinweise',
    privacy: 'Datenschutz',
    settings: 'Einstellungen',
  },
  common: { ...EN.common, logout: 'Abmelden', save: 'Speichern', create: 'Hinzufügen', delete: 'Löschen', cancel: 'Abbrechen', newChat: 'Neuer Chat', send: 'Senden', stop: 'Stoppen' },
};

const IT: Dict = {
  ...EN,
  slogan: 'Intelligenza che trasforma le possibilità in realtà.',
  nav: {
    chat: 'Centrale AVENIQ',
    dashboard: 'Dashboard',
    life: 'Routine e Agenda',
    knowledge: 'Progetti e Doc',
    memory: 'Memoria',
    voice: 'Voce Naturale',
    automation: 'Agenti e Azioni',
    connect: 'Integrazioni',
    proactive: 'Avvisi Proattivi',
    privacy: 'Privacy e Accessi',
    settings: 'Impostazioni',
  },
  common: { ...EN.common, logout: 'Esci', save: 'Salva', create: 'Aggiungi', delete: 'Elimina', cancel: 'Annulla', newChat: 'Nuova chat', send: 'Invia', stop: 'Ferma' },
};

const JA: Dict = {
  ...EN,
  slogan: '可能性を現実へと変えるインテリジェンス。',
  nav: {
    chat: 'AVENIQ セントラル',
    dashboard: 'ダッシュボード',
    life: 'ルーティン・予定',
    knowledge: 'プロジェクト・文書',
    memory: 'メモリ',
    voice: '自然音声',
    automation: 'エージェント・操作',
    connect: '連携サービス',
    proactive: 'プロアクティブ通知',
    privacy: 'プライバシー',
    settings: '設定',
  },
  common: { ...EN.common, logout: 'ログアウト', save: '保存', create: '追加', delete: '削除', cancel: 'キャンセル', newChat: '新しい会話', send: '送信', stop: '停止' },
};

const ZH: Dict = {
  ...EN,
  slogan: '将可能转化为现实的智能助手。',
  nav: {
    chat: 'AVENIQ 中枢',
    dashboard: '仪表盘',
    life: '日程与习惯',
    knowledge: '项目与文档',
    memory: '记忆库',
    voice: '自然语音',
    automation: '智能体与操作',
    connect: '服务集成',
    proactive: '主动提醒',
    privacy: '隐私与权限',
    settings: '设置',
  },
  common: { ...EN.common, logout: '退出', save: '保存', create: '添加', delete: '删除', cancel: '取消', newChat: '新对话', send: '发送', stop: '停止' },
};

const DICTS: Record<SupportedLocale, Dict> = {
  'pt-BR': PT_BR,
  en: EN,
  es: ES,
  fr: FR,
  de: DE,
  it: IT,
  ja: JA,
  zh: ZH,
};

export function getDict(locale: SupportedLocale): Dict {
  return DICTS[locale] || PT_BR;
}

export function getSpeechLang(locale: SupportedLocale): string {
  return LOCALE_OPTIONS.find((l) => l.code === locale)?.speechLang || 'pt-BR';
}
