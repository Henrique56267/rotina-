import React, { useEffect, useState } from 'react';
import { Settings, Cpu, Globe } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { LOCALE_OPTIONS } from '../lib/i18n';
import type { PlanQuotaInfo, ProviderStatusInfo, SupportedLocale, UserProfile } from '../../shared/types';

interface SettingsViewProps {
  user: UserProfile;
  providers: ProviderStatusInfo[];
  onUserUpdated: (user: UserProfile) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ user, providers, onUserUpdated }) => {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [locale, setLocale] = useState<SupportedLocale>(user.locale);
  const [timezone, setTimezone] = useState(user.timezone);
  const [tone, setTone] = useState(user.communicationTone);
  const [format, setFormat] = useState(user.organizationFormat);
  const [quietStart, setQuietStart] = useState(user.quietHoursStart);
  const [quietEnd, setQuietEnd] = useState(user.quietHoursEnd);
  const [quota, setQuota] = useState<PlanQuotaInfo | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiRequest<{ quota: PlanQuotaInfo }>('/api/settings/quota')
      .then((d) => setQuota(d.quota))
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const res = await apiRequest<{ user: UserProfile; quota: PlanQuotaInfo }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        displayName,
        locale,
        timezone,
        communicationTone: tone,
        organizationFormat: format,
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
      }),
    });
    onUserUpdated(res.user);
    setQuota(res.quota);
    setSaved(true);
  };

  return (
    <>
      <div>
        <h1 style={{ fontSize: '1.5rem' }}>Configurações &amp; Provedores de IA</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Idioma, fuso horário, personalidade, horários silenciosos e diagnóstico real dos provedores LLM.
        </p>
      </div>

      {saved && <div className="alert-banner info">Preferências salvas com sucesso.</div>}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-title"><Settings size={18} /> Preferências pessoais</div>
          <div className="field">
            <label>Nome</label>
            <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="grid-2">
            <div className="field">
              <label><Globe size={13} style={{ verticalAlign: 'middle' }} /> Idioma</label>
              <select className="select" value={locale} onChange={(e) => setLocale(e.target.value as SupportedLocale)}>
                {LOCALE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>{l.native}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Fuso horário</label>
              <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Tom da AVENIQ</label>
              <select className="select" value={tone} onChange={(e) => setTone(e.target.value as UserProfile['communicationTone'])}>
                <option value="balanced">Equilibrado (natural e elegante)</option>
                <option value="concise">Conciso</option>
                <option value="warm">Acolhedor</option>
                <option value="executive">Executivo</option>
              </select>
            </div>
            <div className="field">
              <label>Organização</label>
              <select className="select" value={format} onChange={(e) => setFormat(e.target.value as UserProfile['organizationFormat'])}>
                <option value="priority">Por prioridade</option>
                <option value="chronological">Cronológica</option>
                <option value="energy">Por energia</option>
              </select>
            </div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Silencioso início</label>
              <input type="time" className="input" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} />
            </div>
            <div className="field">
              <label>Silencioso fim</label>
              <input type="time" className="input" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="btn btn-primary">Salvar preferências</button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card">
            <div className="card-title" style={{ marginBottom: 12 }}><Cpu size={18} /> Provedores de IA</div>
            <div className="item-list">
              {providers.map((pr) => (
                <div key={pr.id} className="item-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                  <div className="row-inline">
                    <strong>{pr.label}</strong>
                    <span className={`badge ${pr.active ? 'badge-green' : pr.configured ? 'badge-cyan' : 'badge-amber'}`}>
                      {pr.active ? 'Ativo' : pr.configured ? 'Configurado' : 'Sem chave'}
                    </span>
                  </div>
                  <code style={{ fontSize: '0.76rem', color: 'var(--cyan)' }}>{pr.model}</code>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{pr.note}</p>
                </div>
              ))}
            </div>
          </section>

          {quota && (
            <section className="card">
              <div className="card-title" style={{ marginBottom: 8 }}>Plano e uso (arquitetura SaaS)</div>
              <div className="row-inline" style={{ marginBottom: 8 }}>
                <span className="badge badge-violet">Plano: {quota.tier}</span>
                <span className="badge badge-blue">
                  Uso mensal: {quota.monthlyAiRequestsUsed}/{quota.monthlyAiRequestsLimit}
                </span>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{quota.note}</p>
            </section>
          )}
        </div>
      </div>
    </>
  );
};
