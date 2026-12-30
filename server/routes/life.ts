import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import {
  buildDigitalLifeSnapshot,
  createContact,
  createEntityLink,
  createEvent,
  createProject,
  createTask,
  deleteContact,
  deleteEvent,
  deleteProject,
  deleteTask,
  listContacts,
  listEntityLinks,
  listEvents,
  listProjects,
  listTasks,
  suggestLighterDayPlan,
  updateTask,
} from '../services/lifeService.js';
import {
  createHabit,
  deleteHabit,
  getRotinaWellnessSummary,
  toggleHabitCheckin,
} from '../modules/rotinaMaisLeve/index.js';

export const lifeRouter = Router();
lifeRouter.use(requireAuth);

lifeRouter.get('/snapshot', (req: AuthenticatedRequest, res) => {
  const snapshot = buildDigitalLifeSnapshot(req.user!.id);
  const rotina = getRotinaWellnessSummary(req.user!.id, req.user!.timezone);
  res.json({ ...snapshot, rotina, entityLinks: listEntityLinks(req.user!.id) });
});

lifeRouter.get('/plan/light', (req: AuthenticatedRequest, res) => {
  const mins = Number(req.query.minutes || 120);
  res.json(suggestLighterDayPlan(req.user!.id, Math.max(30, Math.min(720, mins))));
});

// Tasks
const taskSchema = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dueDate: z.string().nullable().optional(),
  estimatedMinutes: z.number().int().min(5).max(960).optional(),
  projectId: z.string().nullable().optional(),
  contactId: z.string().nullable().optional(),
  energyLevel: z.enum(['low', 'medium', 'high']).optional(),
});

lifeRouter.get('/tasks', (req: AuthenticatedRequest, res) => {
  res.json({ tasks: listTasks(req.user!.id) });
});

lifeRouter.post('/tasks', (req: AuthenticatedRequest, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados da tarefa inválidos.' });
    return;
  }
  const task = createTask(req.user!.id, parsed.data);
  res.status(201).json({ task });
});

lifeRouter.patch('/tasks/:id', (req: AuthenticatedRequest, res) => {
  const parsed = taskSchema
    .partial()
    .extend({ status: z.enum(['todo', 'in_progress', 'done', 'cancelled']).optional() })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Atualização inválida.' });
    return;
  }
  const updated = updateTask(req.user!.id, String(req.params.id), parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'Tarefa não encontrada.' });
    return;
  }
  res.json({ task: updated });
});

lifeRouter.delete('/tasks/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteTask(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Tarefa não encontrada.' });
    return;
  }
  res.json({ ok: true });
});

// Events
const eventSchema = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  location: z.string().max(200).optional(),
  projectId: z.string().nullable().optional(),
  contactId: z.string().nullable().optional(),
  category: z.enum(['meeting', 'appointment', 'event', 'reservation', 'deadline', 'focus', 'personal']).optional(),
});

lifeRouter.get('/events', (req: AuthenticatedRequest, res) => {
  res.json({ events: listEvents(req.user!.id) });
});

lifeRouter.post('/events', (req: AuthenticatedRequest, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do compromisso inválidos.' });
    return;
  }
  try {
    const event = createEvent(req.user!.id, parsed.data);
    res.status(201).json({ event });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar compromisso.' });
  }
});

lifeRouter.delete('/events/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteEvent(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Compromisso não encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// Projects
const projectSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
  status: z.enum(['active', 'paused', 'completed']).optional(),
  goal: z.string().max(500).optional(),
  deadline: z.string().nullable().optional(),
});

lifeRouter.get('/projects', (req: AuthenticatedRequest, res) => {
  res.json({ projects: listProjects(req.user!.id) });
});

lifeRouter.post('/projects', (req: AuthenticatedRequest, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do projeto inválidos.' });
    return;
  }
  res.status(201).json({ project: createProject(req.user!.id, parsed.data) });
});

lifeRouter.delete('/projects/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteProject(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Projeto não encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// Contacts
const contactSchema = z.object({
  name: z.string().min(1).max(140),
  role: z.string().max(120).optional(),
  relationship: z.string().max(120).optional(),
  email: z.string().max(180).optional(),
  phone: z.string().max(60).optional(),
  commPreference: z.string().max(120).optional(),
  notes: z.string().max(1000).optional(),
  authorized: z.boolean().optional(),
});

lifeRouter.get('/contacts', (req: AuthenticatedRequest, res) => {
  res.json({ contacts: listContacts(req.user!.id) });
});

lifeRouter.post('/contacts', (req: AuthenticatedRequest, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do contato inválidos.' });
    return;
  }
  res.status(201).json({ contact: createContact(req.user!.id, parsed.data) });
});

lifeRouter.delete('/contacts/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteContact(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Contato não encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// Entity Links
const linkSchema = z.object({
  fromType: z.enum(['task', 'event', 'project', 'contact', 'document']),
  fromId: z.string().min(1),
  toType: z.enum(['task', 'event', 'project', 'contact', 'document']),
  toId: z.string().min(1),
  relation: z.string().min(1).max(80),
});

lifeRouter.post('/links', (req: AuthenticatedRequest, res) => {
  const parsed = linkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Relação inválida.' });
    return;
  }
  res.status(201).json({ link: createEntityLink(req.user!.id, parsed.data) });
});

// Rotina Mais Leve module routes
const habitSchema = z.object({
  title: z.string().min(1).max(120),
  timeOfDay: z.enum(['morning', 'afternoon', 'evening', 'anytime']).optional(),
  targetDays: z.number().int().min(1).max(7).optional(),
  durationMinutes: z.number().int().min(5).max(180).optional(),
  energyCost: z.enum(['light', 'moderate', 'deep']).optional(),
});

lifeRouter.get('/rotina', (req: AuthenticatedRequest, res) => {
  res.json(getRotinaWellnessSummary(req.user!.id, req.user!.timezone));
});

lifeRouter.post('/rotina/habits', (req: AuthenticatedRequest, res) => {
  const parsed = habitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Hábito inválido.' });
    return;
  }
  res.status(201).json({ habit: createHabit(req.user!.id, parsed.data) });
});

lifeRouter.post('/rotina/habits/:id/checkin', (req: AuthenticatedRequest, res) => {
  try {
    const result = toggleHabitCheckin(req.user!.id, String(req.params.id), req.user!.timezone);
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Hábito não encontrado.' });
  }
});

lifeRouter.delete('/rotina/habits/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteHabit(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Hábito não encontrado.' });
    return;
  }
  res.json({ ok: true });
});
