import React, { useEffect, useState } from 'react';
import { FolderKanban, Users, FileText, Search, Trash2, Plus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ContactItem, KnowledgeDocument, ProjectItem } from '../../shared/types';

export const KnowledgeView: React.FC = () => {
  const [tab, setTab] = useState<'docs' | 'projects' | 'contacts'>('docs');
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [query, setQuery] = useState('');

  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docType, setDocType] = useState<KnowledgeDocument['docType']>('note');
  const [docTags, setDocTags] = useState('');

  const [projName, setProjName] = useState('');
  const [projGoal, setProjGoal] = useState('');
  const [projDeadline, setProjDeadline] = useState('');

  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactRel, setContactRel] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const loadAll = async (q = '') => {
    const [d, p, c] = await Promise.all([
      apiRequest<{ documents: KnowledgeDocument[] }>(
        q.trim() ? `/api/knowledge?q=${encodeURIComponent(q)}` : '/api/knowledge'
      ),
      apiRequest<{ projects: ProjectItem[] }>('/api/life/projects'),
      apiRequest<{ contacts: ContactItem[] }>('/api/life/contacts'),
    ]);
    setDocs(d.documents);
    setProjects(p.projects);
    setContacts(c.contacts);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const addDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/knowledge', {
      method: 'POST',
      body: JSON.stringify({
        title: docTitle,
        content: docContent,
        docType,
        tags: docTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    });
    setDocTitle('');
    setDocContent('');
    setDocTags('');
    await loadAll(query);
  };

  const addProject = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/life/projects', {
      method: 'POST',
      body: JSON.stringify({
        name: projName,
        goal: projGoal,
        deadline: projDeadline ? new Date(projDeadline).toISOString() : null,
      }),
    });
    setProjName('');
    setProjGoal('');
    setProjDeadline('');
    await loadAll(query);
  };

  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/life/contacts', {
      method: 'POST',
      body: JSON.stringify({
        name: contactName,
        role: contactRole,
        relationship: contactRel,
        email: contactEmail,
        authorized: true,
      }),
    });
    setContactName('');
    setContactRole('');
    setContactRel('');
    setContactEmail('');
    await loadAll(query);
  };

  return (
    <>
      <div>
        <h1 style={{ fontSize: '1.5rem' }}>AVENIQ KNOWLEDGE — Projetos, Contatos &amp; Docs</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Base pessoal indexada com busca semântica local, origens explícitas e contatos autorizados.
        </p>
      </div>

      <div className="tabs-bar">
        <button className={`tab-btn ${tab === 'docs' ? 'active' : ''}`} onClick={() => setTab('docs')}>
          <FileText size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} /> Documentos ({docs.length})
        </button>
        <button className={`tab-btn ${tab === 'projects' ? 'active' : ''}`} onClick={() => setTab('projects')}>
          <FolderKanban size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} /> Projetos ({projects.length})
        </button>
        <button className={`tab-btn ${tab === 'contacts' ? 'active' : ''}`} onClick={() => setTab('contacts')}>
          <Users size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} /> Contatos Autorizados ({contacts.length})
        </button>
      </div>

      {tab === 'docs' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" onSubmit={addDoc} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-title"><Plus size={16} /> Nova nota ou documento</div>
            <div className="field">
              <label>Título</label>
              <input className="input" required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Ex.: Resumo do projeto X" />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Tipo</label>
                <select className="select" value={docType} onChange={(e) => setDocType(e.target.value as KnowledgeDocument['docType'])}>
                  <option value="note">Nota</option>
                  <option value="document">Documento</option>
                  <option value="idea">Ideia</option>
                  <option value="reference">Referência</option>
                </select>
              </div>
              <div className="field">
                <label>Tags (vírgula)</label>
                <input className="input" value={docTags} onChange={(e) => setDocTags(e.target.value)} placeholder="trabalho, ideias" />
              </div>
            </div>
            <div className="field">
              <label>Conteúdo</label>
              <textarea className="textarea" required style={{ minHeight: 120 }} value={docContent} onChange={(e) => setDocContent(e.target.value)} placeholder="Escreva ou cole informações que deseja pesquisar..." />
            </div>
            <button type="submit" className="btn btn-primary">Salvar no conhecimento</button>
          </form>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="row-inline">
              <input
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar nos seus documentos..."
                onKeyDown={(e) => e.key === 'Enter' && loadAll(query)}
              />
              <button className="btn btn-secondary" onClick={() => loadAll(query)}>
                <Search size={15} /> Buscar
              </button>
            </div>
            <div className="item-list">
              {docs.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>Nenhum documento encontrado.</p>
              ) : (
                docs.map((d) => (
                  <div key={d.id} className="item-row">
                    <div>
                      <strong>{d.title}</strong>
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                        {d.content.slice(0, 180)}{d.content.length > 180 ? '...' : ''}
                      </p>
                      <div className="row-inline" style={{ marginTop: 6 }}>
                        <span className="badge badge-cyan">{d.docType}</span>
                        <span className="badge">origem: {d.source}</span>
                        {d.tags.map((tag) => (
                          <span key={tag} className="badge">{tag}</span>
                        ))}
                      </div>
                    </div>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await apiRequest(`/api/knowledge/${d.id}`, { method: 'DELETE' });
                        loadAll(query);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'projects' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" onSubmit={addProject} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-title"><Plus size={16} /> Novo projeto</div>
            <div className="field">
              <label>Nome</label>
              <input className="input" required value={projName} onChange={(e) => setProjName(e.target.value)} />
            </div>
            <div className="field">
              <label>Objetivo</label>
              <input className="input" value={projGoal} onChange={(e) => setProjGoal(e.target.value)} />
            </div>
            <div className="field">
              <label>Prazo (opcional)</label>
              <input type="date" className="input" value={projDeadline} onChange={(e) => setProjDeadline(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary">Criar projeto</button>
          </form>
          <section className="card">
            <div className="item-list">
              {projects.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }}>Nenhum projeto cadastrado.</p>
              ) : (
                projects.map((p) => (
                  <div key={p.id} className="item-row">
                    <div>
                      <strong>{p.name}</strong>
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{p.goal || 'Sem objetivo definido'}</p>
                      {p.deadline && <span className="badge badge-blue">Prazo: {new Date(p.deadline).toLocaleDateString()}</span>}
                    </div>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await apiRequest(`/api/life/projects/${p.id}`, { method: 'DELETE' });
                        loadAll(query);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'contacts' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" onSubmit={addContact} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-title"><Plus size={16} /> Novo contato autorizado</div>
            <div className="field">
              <label>Nome</label>
              <input className="input" required value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Ex.: João Pereira" />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Função / Papel</label>
                <input className="input" value={contactRole} onChange={(e) => setContactRole(e.target.value)} />
              </div>
              <div className="field">
                <label>Relacionamento</label>
                <input className="input" value={contactRel} onChange={(e) => setContactRel(e.target.value)} placeholder="Colega, cliente..." />
              </div>
            </div>
            <div className="field">
              <label>E-mail (opcional)</label>
              <input type="email" className="input" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary">Salvar contato</button>
          </form>
          <section className="card">
            <div className="item-list">
              {contacts.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }}>Nenhum contato autorizado.</p>
              ) : (
                contacts.map((c) => (
                  <div key={c.id} className="item-row">
                    <div>
                      <strong>{c.name}</strong>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {[c.role, c.relationship, c.email].filter(Boolean).join(' · ') || 'Contato autorizado'}
                      </p>
                    </div>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await apiRequest(`/api/life/contacts/${c.id}`, { method: 'DELETE' });
                        loadAll(query);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
};
