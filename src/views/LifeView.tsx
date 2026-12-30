import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Calendar,
  Leaf,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CalendarEvent, RotinaHabit, TaskItem, TaskPriority } from '../../shared/types';

interface LightPlan {
  availableMinutes: number;
  plannedMinutes: number;
  keepToday: TaskItem[];
  deferSuggestion: TaskItem[];
}

export const LifeView: React.FC = () => {
  const [tab, setTab] = useState<'tasks' | 'events' | 'rotina'>('tasks');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [conflicts, setConflicts] = useState<Array<{ a: CalendarEvent; b: CalendarEvent; overlapMinutes: number }>>([]);
  const [habits, setHabits] = useState<RotinaHabit[]>([]);
  const [rotinaMeta, setRotinaMeta] = useState<{ overloadLevel: string; suggestion: string; completedToday: number; totalActiveHabits: number } | null>(null);
  const [lightPlan, setLightPlan] = useState<LightPlan | null>(null);

  // Forms
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskMinutes, setTaskMinutes] = useState(30);
  const [taskDue, setTaskDue] = useState('');

  const [eventTitle, setEventTitle] = useState('');
  const [eventStart, setEventStart] = useState('');
  const [eventEnd, setEventEnd] = useState('');
  const [eventLocation, setEventLocation] = useState('');

  const [habitTitle, setHabitTitle] = useState('');
  const [habitTime, setHabitTime] = useState<RotinaHabit['timeOfDay']>('morning');
  const [habitMinutes, setHabitMinutes] = useState(15);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    const snap = await apiRequest<{
      tasks: TaskItem[];
      events: CalendarEvent[];
      conflicts: Array<{ a: CalendarEvent; b: CalendarEvent; overlapMinutes: number }>;
      rotina: { habits: RotinaHabit[]; overloadLevel: string; suggestion: string; completedToday: number; totalActiveHabits: number };
    }>('/api/life/snapshot');
    setTasks(snap.tasks);
    setEvents(snap.events);
    setConflicts(snap.conflicts);
    setHabits(snap.rotina.habits);
    setRotinaMeta(snap.rotina);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setError(null);
    await apiRequest('/api/life/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: taskTitle,
        priority: taskPriority,
        estimatedMinutes: taskMinutes,
        dueDate: taskDue ? new Date(taskDue).toISOString() : null,
      }),
    });
    setTaskTitle('');
    setTaskDue('');
    await loadAll();
  };

  const toggleTaskDone = async (task: TaskItem) => {
    await apiRequest(`/api/life/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: task.status === 'done' ? 'todo' : 'done' }),
    });
    await loadAll();
  };

  const removeTask = async (id: string) => {
    await apiRequest(`/api/life/tasks/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const addEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/life/events', {
        method: 'POST',
        body: JSON.stringify({
          title: eventTitle,
          startTime: new Date(eventStart).toISOString(),
          endTime: new Date(eventEnd).toISOString(),
          location: eventLocation,
        }),
      });
      setEventTitle('');
      setEventStart('');
      setEventEnd('');
      setEventLocation('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar compromisso.');
    }
  };

  const removeEvent = async (id: string) => {
    await apiRequest(`/api/life/events/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const addHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    await apiRequest('/api/life/rotina/habits', {
      method: 'POST',
      body: JSON.stringify({
        title: habitTitle,
        timeOfDay: habitTime,
        durationMinutes: habitMinutes,
      }),
    });
    setHabitTitle('');
    await loadAll();
  };

  const toggleHabit = async (id: string) => {
    await apiRequest(`/api/life/rotina/habits/${id}/checkin`, { method: 'POST' });
    await loadAll();
  };

  const removeHabit = async (id: string) => {
    await apiRequest(`/api/life/rotina/habits/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const generateLightPlan = async (minutes: number) => {
    const plan = await apiRequest<LightPlan>(`/api/life/plan/light?minutes=${minutes}`);
    setLightPlan(plan);
  };

  return (
    <>
      <div className="card-header">
        <div>
          <h1 style={{ fontSize: '1.5rem' }}>AVENIQ LIFE — Rotina &amp; Agenda</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Gerencie tarefas, compromissos, conflitos e o módulo independente <strong>Rotina Mais Leve</strong>.
          </p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => generateLightPlan(120)}>
          <Clock size={14} /> Tenho pouco tempo hoje (2h)
        </button>
      </div>

      {error && (
        <div className="alert-banner error" role="alert">
          <span>{error}</span>
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="alert-banner warning">
          <AlertTriangle size={18} />
          <div>
            <strong>Conflito(s) de agenda detectado(s):</strong>{' '}
            {conflicts.map((c, i) => (
              <span key={i}>
                &ldquo;{c.a.title}&rdquo; × &ldquo;{c.b.title}&rdquo; ({c.overlapMinutes} min){i < conflicts.length - 1 ? ', ' : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {lightPlan && (
        <div className="card" style={{ borderColor: 'rgba(0,212,255,0.4)' }}>
          <div className="card-header">
            <div className="card-title">
              <Leaf size={18} /> Plano dinâmico ({lightPlan.plannedMinutes}/{lightPlan.availableMinutes} min)
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setLightPlan(null)}>
              Fechar
            </button>
          </div>
          <div className="grid-2">
            <div>
              <h4 style={{ marginBottom: 8, color: 'var(--success)' }}>Priorizar hoje</h4>
              {lightPlan.keepToday.map((t) => (
                <div key={t.id} className="item-row" style={{ marginBottom: 6 }}>
                  <span>{t.title}</span>
                  <span className="badge badge-blue">{t.estimatedMinutes} min</span>
                </div>
              ))}
            </div>
            <div>
              <h4 style={{ marginBottom: 8, color: 'var(--warning)' }}>Sugestão para adiar</h4>
              {lightPlan.deferSuggestion.length === 0 ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  Tudo cabe na janela de {lightPlan.availableMinutes} min.
                </p>
              ) : (
                lightPlan.deferSuggestion.map((t) => (
                  <div key={t.id} className="item-row" style={{ marginBottom: 6 }}>
                    <span>{t.title}</span>
                    <span className="badge">{t.estimatedMinutes} min</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="tabs-bar">
        <button className={`tab-btn ${tab === 'tasks' ? 'active' : ''}`} onClick={() => setTab('tasks')}>
          <CheckSquare size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Tarefas ({tasks.length})
        </button>
        <button className={`tab-btn ${tab === 'events' ? 'active' : ''}`} onClick={() => setTab('events')}>
          <Calendar size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Agenda ({events.length})
        </button>
        <button className={`tab-btn ${tab === 'rotina' ? 'active' : ''}`} onClick={() => setTab('rotina')}>
          <Leaf size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Rotina Mais Leve ({habits.length})
        </button>
      </div>

      {tab === 'tasks' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" onSubmit={addTask} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-title"><Plus size={16} /> Nova tarefa</div>
            <div className="field">
              <label>Título</label>
              <input className="input" required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Ex.: Revisar planejamento semanal" />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Prioridade</label>
                <select className="select" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}>
                  <option value="low">Baixa</option>
                  <option value="medium">Média</option>
                  <option value="high">Alta</option>
                  <option value="urgent">Urgente</option>
                </select>
              </div>
              <div className="field">
                <label>Tempo estimado (min)</label>
                <input type="number" className="input" min={5} max={960} value={taskMinutes} onChange={(e) => setTaskMinutes(Number(e.target.value))} />
              </div>
            </div>
            <div className="field">
              <label>Prazo (opcional)</label>
              <input type="datetime-local" className="input" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary">Adicionar tarefa</button>
          </form>

          <section className="card">
            <div className="card-title" style={{ marginBottom: 12 }}>Suas tarefas</div>
            <div className="item-list">
              {tasks.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>Nenhuma tarefa cadastrada.</p>
              ) : (
                tasks.map((t) => (
                  <div key={t.id} className="item-row" style={{ opacity: t.status === 'done' ? 0.6 : 1 }}>
                    <div className="row-inline" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${t.status === 'done' ? 'btn-success' : 'btn-secondary'}`}
                        onClick={() => toggleTaskDone(t)}
                        aria-label="Marcar tarefa"
                      >
                        <Check size={14} />
                      </button>
                      <div>
                        <strong style={{ textDecoration: t.status === 'done' ? 'line-through' : 'none', fontSize: '0.9rem' }}>
                          {t.title}
                        </strong>
                        <div className="row-inline" style={{ marginTop: 4 }}>
                          <span className={`badge ${t.priority === 'urgent' ? 'badge-red' : t.priority === 'high' ? 'badge-amber' : 'badge-blue'}`}>{t.priority}</span>
                          <span className="badge">{t.estimatedMinutes} min</span>
                        </div>
                      </div>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeTask(t.id)} aria-label="Excluir tarefa">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'events' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" onSubmit={addEvent} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-title"><Plus size={16} /> Novo compromisso</div>
            <div className="field">
              <label>Título</label>
              <input className="input" required value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Ex.: Reunião com João" />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Início</label>
                <input type="datetime-local" className="input" required value={eventStart} onChange={(e) => setEventStart(e.target.value)} />
              </div>
              <div className="field">
                <label>Fim</label>
                <input type="datetime-local" className="input" required value={eventEnd} onChange={(e) => setEventEnd(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label>Local (opcional)</label>
              <input className="input" value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} placeholder="Link ou endereço" />
            </div>
            <button type="submit" className="btn btn-primary">Adicionar compromisso</button>
          </form>

          <section className="card">
            <div className="card-title" style={{ marginBottom: 12 }}>Agenda</div>
            <div className="item-list">
              {events.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>Nenhum compromisso agendado.</p>
              ) : (
                events.map((ev) => (
                  <div key={ev.id} className="item-row">
                    <div>
                      <strong>{ev.title}</strong>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {new Date(ev.startTime).toLocaleString()} → {new Date(ev.endTime).toLocaleTimeString()}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </p>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeEvent(ev.id)} aria-label="Excluir compromisso">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'rotina' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" onSubmit={addHabit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-title"><Leaf size={16} /> Novo hábito leve</div>
            {rotinaMeta && (
              <div className="alert-banner info">
                <span>
                  {rotinaMeta.completedToday}/{rotinaMeta.totalActiveHabits} hoje · {rotinaMeta.suggestion}
                </span>
              </div>
            )}
            <div className="field">
              <label>Hábito</label>
              <input className="input" required value={habitTitle} onChange={(e) => setHabitTitle(e.target.value)} placeholder="Ex.: Caminhada leve de 15 min" />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Período</label>
                <select className="select" value={habitTime} onChange={(e) => setHabitTime(e.target.value as RotinaHabit['timeOfDay'])}>
                  <option value="morning">Manhã</option>
                  <option value="afternoon">Tarde</option>
                  <option value="evening">Noite</option>
                  <option value="anytime">Qualquer horário</option>
                </select>
              </div>
              <div className="field">
                <label>Duração (min)</label>
                <input type="number" className="input" min={5} max={180} value={habitMinutes} onChange={(e) => setHabitMinutes(Number(e.target.value))} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">Adicionar hábito</button>
          </form>

          <section className="card">
            <div className="card-title" style={{ marginBottom: 12 }}>Hábitos do módulo Rotina Mais Leve</div>
            <div className="item-list">
              {habits.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>Nenhum hábito cadastrado ainda.</p>
              ) : (
                habits.map((h) => (
                  <div key={h.id} className="item-row">
                    <div className="row-inline">
                      <button
                        type="button"
                        className={`btn btn-sm ${h.completedToday ? 'btn-success' : 'btn-secondary'}`}
                        onClick={() => toggleHabit(h.id)}
                      >
                        <Check size={14} />
                      </button>
                      <div>
                        <strong>{h.title}</strong>
                        <div className="row-inline" style={{ marginTop: 4 }}>
                          <span className="badge badge-violet">{h.timeOfDay}</span>
                          <span className="badge">{h.durationMinutes} min</span>
                          <span className="badge badge-cyan">Sequência: {h.streakCount || 0}d</span>
                        </div>
                      </div>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeHabit(h.id)}>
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
