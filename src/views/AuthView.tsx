import React, { useState } from 'react';
import { Shield, Cpu, Globe, CalendarCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getDict, LOCALE_OPTIONS } from '../lib/i18n';
import type { SupportedLocale, UserProfile } from '../../shared/types';

interface AuthViewProps {
  onAuthenticated: (user: UserProfile) => void;
  locale: SupportedLocale;
  onLocaleChange: (loc: SupportedLocale) => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onAuthenticated,
  locale,
  onLocaleChange,
}) => {
  const dict = getDict(locale);
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
      const body =
        mode === 'register'
          ? { displayName, email, password, locale, timezone }
          : { email, password };
      const data = await apiRequest<{ user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="brand-mark">
          <div className="brand-dot" aria-hidden="true" />
          <span>AVENIQ AI</span>
        </div>
        <h1>Seu centro inteligente de rotina, memória e assistência digital.</h1>
        <p className="auth-slogan">{dict.slogan}</p>

        <div className="auth-pillars">
          <div className="auth-pillar">
            <Cpu size={18} />
            <div>
              <strong>AVENIQ CORE</strong>
              <span>10 agentes especializados e arquitetura independente de provedor (Claude pronto).</span>
            </div>
          </div>
          <div className="auth-pillar">
            <CalendarCheck size={18} />
            <div>
              <strong>Rotina Mais Leve</strong>
              <span>Agenda, prioridades, hábitos e detecção real de sobrecarga e conflitos.</span>
            </div>
          </div>
          <div className="auth-pillar">
            <Globe size={18} />
            <div>
              <strong>Multilíngue Global</strong>
              <span>Detecção automática e alternância imediata entre 8 idiomas.</span>
            </div>
          </div>
          <div className="auth-pillar">
            <Shield size={18} />
            <div>
              <strong>Privacidade LGPD</strong>
              <span>Controle granular de permissões, aprovações Cat. A–D, exportação e exclusão.</span>
            </div>
          </div>
        </div>
      </section>

      <form className="auth-card" onSubmit={handleSubmit}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 style={{ fontSize: '1.25rem' }}>
            {mode === 'register' ? dict.auth.register : dict.auth.login}
          </h2>
          <select
            className="select"
            style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }}
            value={locale}
            onChange={(e) => onLocaleChange(e.target.value as SupportedLocale)}
            aria-label="Language"
          >
            {LOCALE_OPTIONS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native}
              </option>
            ))}
          </select>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            {dict.auth.register}
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            {dict.auth.login}
          </button>
        </div>

        {mode === 'register' && (
          <div className="field">
            <label htmlFor="auth-name">{dict.auth.name}</label>
            <input
              id="auth-name"
              className="input"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ex.: Maria Silva"
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-email">{dict.auth.email}</label>
          <input
            id="auth-email"
            type="email"
            className="input"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com"
          />
        </div>

        <div className="field">
          <label htmlFor="auth-password">{dict.auth.password}</label>
          <input
            id="auth-password"
            type="password"
            className="input"
            required
            minLength={mode === 'register' ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        {error && (
          <div className="alert-banner error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading
            ? dict.common.loading
            : mode === 'register'
            ? dict.auth.submitRegister
            : dict.auth.submitLogin}
        </button>

        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          {dict.auth.privacyNote}
        </p>
      </form>
    </div>
  );
};
