import React, { useEffect, useState } from 'react';
import {
  MessageSquare,
  LayoutDashboard,
  CalendarCheck,
  FolderKanban,
  Brain,
  Mic,
  Cpu,
  PlugZap,
  Bell,
  Shield,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { apiRequest } from './lib/api';
import { getDict, LOCALE_OPTIONS } from './lib/i18n';
import { AuthView } from './views/AuthView';
import { ChatView } from './views/ChatView';
import { DashboardView } from './views/DashboardView';
import { LifeView } from './views/LifeView';
import { KnowledgeView } from './views/KnowledgeView';
import { MemoryView } from './views/MemoryView';
import { VoiceView } from './views/VoiceView';
import { AutomationView } from './views/AutomationView';
import { ConnectView } from './views/ConnectView';
import { ProactiveView } from './views/ProactiveView';
import { PrivacyView } from './views/PrivacyView';
import { SettingsView } from './views/SettingsView';
import type { ActionRecord, ProviderStatusInfo, SupportedLocale, UserProfile } from '../shared/types';

type RouteId =
  | 'chat'
  | 'dashboard'
  | 'life'
  | 'knowledge'
  | 'memory'
  | 'voice'
  | 'automation'
  | 'connect'
  | 'proactive'
  | 'privacy'
  | 'settings';

export const App: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [locale, setLocale] = useState<SupportedLocale>('pt-BR');
  const [route, setRoute] = useState<RouteId>(() => {
    const requestedView = new URLSearchParams(window.location.search).get('view');
    return requestedView === 'connect' ? 'connect' : 'chat';
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [providers, setProviders] = useState<ProviderStatusInfo[]>([]);
  const [pendingCount, setPendingCount] = useState(0);

  const dict = getDict(locale);

  const refreshMeta = async () => {
    try {
      const [prov, act] = await Promise.all([
        apiRequest<{ providers: ProviderStatusInfo[] }>('/api/chat/providers'),
        apiRequest<{ actions: ActionRecord[] }>('/api/automation/actions'),
      ]);
      setProviders(prov.providers);
      setPendingCount(act.actions.filter((a) => a.status === 'pending_approval').length);
    } catch {
      // ignore if unauthenticated
    }
  };

  useEffect(() => {
    apiRequest<{ user: UserProfile }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        setLocale(res.user.locale);
        refreshMeta();
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  const handleLocaleChange = async (loc: SupportedLocale) => {
    setLocale(loc);
    if (user) {
      const res = await apiRequest<{ user: UserProfile }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({ locale: loc }),
      });
      setUser(res.user);
    }
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setRoute('chat');
  };

  const navigate = (target: string) => {
    setRoute(target as RouteId);
    setSidebarOpen(false);
  };

  if (checkingAuth) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--cyan)' }}>
        AVENIQ AI...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        locale={locale}
        onLocaleChange={setLocale}
        onAuthenticated={(u) => {
          setUser(u);
          setLocale(u.locale);
          refreshMeta();
        }}
      />
    );
  }

  const activeProvider = providers.find((p) => p.active);

  const navGroups: Array<{ label: string; items: Array<{ id: RouteId; label: string; icon: React.ReactNode; badge?: number }> }> = [
    {
      label: dict.groups.core,
      items: [
        { id: 'chat', label: dict.nav.chat, icon: <MessageSquare size={17} /> },
        { id: 'dashboard', label: dict.nav.dashboard, icon: <LayoutDashboard size={17} /> },
        { id: 'voice', label: dict.nav.voice, icon: <Mic size={17} /> },
      ],
    },
    {
      label: dict.groups.life,
      items: [
        { id: 'life', label: dict.nav.life, icon: <CalendarCheck size={17} /> },
        { id: 'knowledge', label: dict.nav.knowledge, icon: <FolderKanban size={17} /> },
        { id: 'proactive', label: dict.nav.proactive, icon: <Bell size={17} /> },
      ],
    },
    {
      label: dict.groups.intelligence,
      items: [
        { id: 'memory', label: dict.nav.memory, icon: <Brain size={17} /> },
        { id: 'automation', label: dict.nav.automation, icon: <Cpu size={17} />, badge: pendingCount > 0 ? pendingCount : undefined },
        { id: 'connect', label: dict.nav.connect, icon: <PlugZap size={17} /> },
      ],
    },
    {
      label: dict.groups.system,
      items: [
        { id: 'privacy', label: dict.nav.privacy, icon: <Shield size={17} /> },
        { id: 'settings', label: dict.nav.settings, icon: <Settings size={17} /> },
      ],
    },
  ];

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="brand-mark" style={{ fontSize: '1.05rem' }}>
            <div className="brand-dot" style={{ width: 28, height: 28 }} />
            <span>AVENIQ AI</span>
          </div>
          <button
            className="btn-ghost mobile-menu-btn"
            style={{ border: 'none' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Navegação principal">
          {navGroups.map((g) => (
            <React.Fragment key={g.label}>
              <div className="nav-group-label">{g.label}</div>
              {g.items.map((item) => (
                <button
                  key={item.id}
                  className={`nav-item ${route === item.id ? 'active' : ''}`}
                  onClick={() => navigate(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
                </button>
              ))}
            </React.Fragment>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar">{user.displayName.charAt(0).toUpperCase()}</div>
            <div className="user-meta">
              <strong>{user.displayName}</strong>
              <span>{user.planTier}</span>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={handleLogout} style={{ width: '100%' }}>
            <LogOut size={14} /> {dict.common.logout}
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="btn btn-ghost mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu size={18} />
            </button>
            <span className={`badge ${activeProvider?.id === 'local' ? 'badge-amber' : 'badge-green'}`}>
              {activeProvider?.id === 'local'
                ? dict.common.localMode
                : `${activeProvider?.label ?? 'AI'} · ${activeProvider?.model ?? ''}`}
            </span>
          </div>
          <div className="topbar-right">
            <select
              className="select"
              style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }}
              value={locale}
              onChange={(e) => handleLocaleChange(e.target.value as SupportedLocale)}
              aria-label="Idioma"
            >
              {LOCALE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
          </div>
        </header>

        <main className="page-content">
          {route === 'chat' && (
            <ChatView
              locale={locale}
              providers={providers}
              onGoToVoice={() => navigate('voice')}
              onActionsChanged={refreshMeta}
            />
          )}
          {route === 'dashboard' && <DashboardView displayName={user.displayName} onNavigate={navigate} />}
          {route === 'life' && <LifeView />}
          {route === 'knowledge' && <KnowledgeView />}
          {route === 'memory' && <MemoryView />}
          {route === 'voice' && (
            <VoiceView
              user={user}
              locale={locale}
              onUserUpdated={setUser}
              onLocaleChange={handleLocaleChange}
            />
          )}
          {route === 'automation' && <AutomationView onActionsChanged={refreshMeta} />}
          {route === 'connect' && <ConnectView />}
          {route === 'proactive' && <ProactiveView onNavigate={navigate} />}
          {route === 'privacy' && (
            <PrivacyView
              onUserUpdated={setUser}
              onAccountDeleted={() => setUser(null)}
            />
          )}
          {route === 'settings' && (
            <SettingsView user={user} providers={providers} onUserUpdated={setUser} />
          )}
        </main>
      </div>
    </div>
  );
};
