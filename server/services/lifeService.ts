import { getDb } from '../db/index.js';
import { generateId } from '../security/crypto.js';
import { logAudit } from './auditService.js';
import type {
  TaskItem,
  TaskPriority,
  TaskStatus,
  CalendarEvent,
  ProjectItem,
  ContactItem,
  EntityLink,
} from '../../shared/types.js';

interface TaskRow {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  due_date: string | null;
  estimated_minutes: number;
  project_id: string | null;
  contact_id: string | null;
  source: string;
  energy_level: string;
  created_at: string;
  updated_at: string;
}

interface EventRow {
  id: string;
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  location: string;
  project_id: string | null;
  contact_id: string | null;
  category: string;
  source: string;
  created_at: string;
  updated_at: string;
}

interface ProjectRow {
  id: string;
  name: string;
  description: string;
  status: string;
  goal: string;
  deadline: string | null;
  created_at: string;
  updated_at: string;
}

interface ContactRow {
  id: string;
  name: string;
  role: string;
  relationship: string;
  email: string;
  phone: string;
  comm_preference: string;
  notes: string;
  authorized: number;
  created_at: string;
  updated_at: string;
}

const mapTask = (r: TaskRow): TaskItem => ({
  id: r.id,
  title: r.title,
  description: r.description,
  status: r.status as TaskStatus,
  priority: r.priority as TaskPriority,
  dueDate: r.due_date,
  estimatedMinutes: r.estimated_minutes,
  projectId: r.project_id,
  contactId: r.contact_id,
  source: r.source,
  energyLevel: r.energy_level as TaskItem['energyLevel'],
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapEvent = (r: EventRow): CalendarEvent => ({
  id: r.id,
  title: r.title,
  description: r.description,
  startTime: r.start_time,
  endTime: r.end_time,
  location: r.location,
  projectId: r.project_id,
  contactId: r.contact_id,
  category: r.category as CalendarEvent['category'],
  source: r.source,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapProject = (r: ProjectRow): ProjectItem => ({
  id: r.id,
  name: r.name,
  description: r.description,
  status: r.status as ProjectItem['status'],
  goal: r.goal,
  deadline: r.deadline,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapContact = (r: ContactRow): ContactItem => ({
  id: r.id,
  name: r.name,
  role: r.role,
  relationship: r.relationship,
  email: r.email,
  phone: r.phone,
  commPreference: r.comm_preference,
  notes: r.notes,
  authorized: Boolean(r.authorized),
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

// ======================== TASKS ========================

export function listTasks(userId: string, status?: TaskStatus): TaskItem[] {
  const db = getDb();
  const rows = status
    ? (db
        .prepare(
          `SELECT * FROM tasks WHERE user_id = ? AND status = ?
           ORDER BY CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
           COALESCE(due_date, '9999-12-31') ASC`
        )
        .all(userId, status) as unknown as TaskRow[])
    : (db
        .prepare(
          `SELECT * FROM tasks WHERE user_id = ?
           ORDER BY CASE status WHEN 'done' THEN 2 WHEN 'cancelled' THEN 3 ELSE 0 END,
           CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
           COALESCE(due_date, '9999-12-31') ASC`
        )
        .all(userId) as unknown as TaskRow[]);
  return rows.map(mapTask);
}

export function createTask(
  userId: string,
  input: {
    title: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string | null;
    estimatedMinutes?: number;
    projectId?: string | null;
    contactId?: string | null;
    source?: string;
    energyLevel?: TaskItem['energyLevel'];
  }
): TaskItem {
  const db = getDb();
  const id = generateId('tsk');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO tasks (id, user_id, title, description, status, priority, due_date, estimated_minutes, project_id, contact_id, source, energy_level, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.title.trim(),
    input.description?.trim() || '',
    input.status || 'todo',
    input.priority || 'medium',
    input.dueDate ?? null,
    Math.max(5, Math.min(960, input.estimatedMinutes ?? 30)),
    input.projectId ?? null,
    input.contactId ?? null,
    input.source || 'manual',
    input.energyLevel || 'medium',
    now,
    now
  );
  logAudit({
    userId,
    actor: input.source || 'user',
    eventType: 'task.created',
    resourceType: 'task',
    resourceId: id,
    summary: `Tarefa criada: ${input.title}`,
  });
  return mapTask(
    db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, userId) as unknown as TaskRow
  );
}

export function updateTask(
  userId: string,
  taskId: string,
  patch: Partial<{
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string | null;
    estimatedMinutes: number;
    projectId: string | null;
    contactId: string | null;
    energyLevel: TaskItem['energyLevel'];
  }>
): TaskItem | null {
  const db = getDb();
  const cur = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as unknown as TaskRow | undefined;
  if (!cur) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, estimated_minutes = ?,
     project_id = ?, contact_id = ?, energy_level = ?, updated_at = ? WHERE id = ? AND user_id = ?`
  ).run(
    patch.title !== undefined ? patch.title.trim() : cur.title,
    patch.description !== undefined ? patch.description.trim() : cur.description,
    patch.status ?? cur.status,
    patch.priority ?? cur.priority,
    patch.dueDate !== undefined ? patch.dueDate : cur.due_date,
    patch.estimatedMinutes ?? cur.estimated_minutes,
    patch.projectId !== undefined ? patch.projectId : cur.project_id,
    patch.contactId !== undefined ? patch.contactId : cur.contact_id,
    patch.energyLevel ?? cur.energy_level,
    now,
    taskId,
    userId
  );

  return mapTask(
    db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId) as unknown as TaskRow
  );
}

export function deleteTask(userId: string, taskId: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(taskId, userId);
  if (res.changes > 0) {
    logAudit({
      userId,
      actor: 'user',
      eventType: 'task.deleted',
      resourceType: 'task',
      resourceId: taskId,
      summary: 'Tarefa excluída',
    });
    return true;
  }
  return false;
}

// ======================== EVENTS ========================

export function listEvents(userId: string, fromIso?: string, toIso?: string): CalendarEvent[] {
  const db = getDb();
  const clauses = ['user_id = ?'];
  const params: string[] = [userId];
  if (fromIso) {
    clauses.push('end_time >= ?');
    params.push(fromIso);
  }
  if (toIso) {
    clauses.push('start_time <= ?');
    params.push(toIso);
  }
  const rows = db
    .prepare(`SELECT * FROM calendar_events WHERE ${clauses.join(' AND ')} ORDER BY start_time ASC`)
    .all(...params) as unknown as EventRow[];
  return rows.map(mapEvent);
}

export function createEvent(
  userId: string,
  input: {
    title: string;
    description?: string;
    startTime: string;
    endTime: string;
    location?: string;
    projectId?: string | null;
    contactId?: string | null;
    category?: CalendarEvent['category'];
    source?: string;
  }
): CalendarEvent {
  if (new Date(input.endTime).getTime() <= new Date(input.startTime).getTime()) {
    throw new Error('Event endTime must be after startTime');
  }
  const db = getDb();
  const id = generateId('evt');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO calendar_events (id, user_id, title, description, start_time, end_time, location, project_id, contact_id, category, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.title.trim(),
    input.description?.trim() || '',
    input.startTime,
    input.endTime,
    input.location?.trim() || '',
    input.projectId ?? null,
    input.contactId ?? null,
    input.category || 'meeting',
    input.source || 'manual',
    now,
    now
  );
  logAudit({
    userId,
    actor: input.source || 'user',
    eventType: 'event.created',
    resourceType: 'event',
    resourceId: id,
    summary: `Compromisso criado: ${input.title}`,
  });
  return mapEvent(
    db.prepare('SELECT * FROM calendar_events WHERE id = ? AND user_id = ?').get(id, userId) as unknown as EventRow
  );
}

export function deleteEvent(userId: string, eventId: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM calendar_events WHERE id = ? AND user_id = ?').run(eventId, userId);
  return res.changes > 0;
}

export function detectScheduleConflicts(events: CalendarEvent[]): Array<{
  a: CalendarEvent;
  b: CalendarEvent;
  overlapMinutes: number;
}> {
  const sorted = [...events].sort(
    (x, y) => new Date(x.startTime).getTime() - new Date(y.startTime).getTime()
  );
  const conflicts: Array<{ a: CalendarEvent; b: CalendarEvent; overlapMinutes: number }> = [];
  for (let i = 0; i < sorted.length; i++) {
    const aStart = new Date(sorted[i].startTime).getTime();
    const aEnd = new Date(sorted[i].endTime).getTime();
    for (let j = i + 1; j < sorted.length; j++) {
      const bStart = new Date(sorted[j].startTime).getTime();
      const bEnd = new Date(sorted[j].endTime).getTime();
      if (bStart >= aEnd) break;
      const overlapMs = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
      if (overlapMs > 0) {
        conflicts.push({
          a: sorted[i],
          b: sorted[j],
          overlapMinutes: Math.round(overlapMs / 60000),
        });
      }
    }
  }
  return conflicts;
}

// ======================== PROJECTS ========================

export function listProjects(userId: string): ProjectItem[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC')
    .all(userId) as unknown as ProjectRow[];
  return rows.map(mapProject);
}

export function createProject(
  userId: string,
  input: { name: string; description?: string; status?: ProjectItem['status']; goal?: string; deadline?: string | null }
): ProjectItem {
  const db = getDb();
  const id = generateId('prj');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO projects (id, user_id, name, description, status, goal, deadline, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.name.trim(),
    input.description?.trim() || '',
    input.status || 'active',
    input.goal?.trim() || '',
    input.deadline ?? null,
    now,
    now
  );
  return mapProject(
    db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(id, userId) as unknown as ProjectRow
  );
}

export function deleteProject(userId: string, projectId: string): boolean {
  const db = getDb();
  return db.prepare('DELETE FROM projects WHERE id = ? AND user_id = ?').run(projectId, userId).changes > 0;
}

// ======================== CONTACTS ========================

export function listContacts(userId: string): ContactItem[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM contacts WHERE user_id = ? ORDER BY name ASC')
    .all(userId) as unknown as ContactRow[];
  return rows.map(mapContact);
}

export function createContact(
  userId: string,
  input: {
    name: string;
    role?: string;
    relationship?: string;
    email?: string;
    phone?: string;
    commPreference?: string;
    notes?: string;
    authorized?: boolean;
  }
): ContactItem {
  const db = getDb();
  const id = generateId('cnt');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO contacts (id, user_id, name, role, relationship, email, phone, comm_preference, notes, authorized, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.name.trim(),
    input.role?.trim() || '',
    input.relationship?.trim() || '',
    input.email?.trim() || '',
    input.phone?.trim() || '',
    input.commPreference?.trim() || '',
    input.notes?.trim() || '',
    input.authorized === false ? 0 : 1,
    now,
    now
  );
  return mapContact(
    db.prepare('SELECT * FROM contacts WHERE id = ? AND user_id = ?').get(id, userId) as unknown as ContactRow
  );
}

export function deleteContact(userId: string, contactId: string): boolean {
  const db = getDb();
  return db.prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?').run(contactId, userId).changes > 0;
}

// ======================== ENTITY LINKS ========================

export function listEntityLinks(userId: string): EntityLink[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM entity_links WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as unknown as Array<{
    id: string;
    from_type: EntityLink['fromType'];
    from_id: string;
    to_type: EntityLink['toType'];
    to_id: string;
    relation: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    fromType: r.from_type,
    fromId: r.from_id,
    toType: r.to_type,
    toId: r.to_id,
    relation: r.relation,
    createdAt: r.created_at,
  }));
}

export function createEntityLink(
  userId: string,
  input: Omit<EntityLink, 'id' | 'createdAt'>
): EntityLink {
  const db = getDb();
  const id = generateId('lnk');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO entity_links (id, user_id, from_type, from_id, to_type, to_id, relation, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, input.fromType, input.fromId, input.toType, input.toId, input.relation, createdAt);
  return { id, ...input, createdAt };
}

// ======================== PLANNING & SNAPSHOT ========================

export function buildDigitalLifeSnapshot(userId: string) {
  const tasks = listTasks(userId);
  const events = listEvents(userId);
  const projects = listProjects(userId);
  const contacts = listContacts(userId);

  const now = Date.now();
  const activeTasks = tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress');
  const overdueTasks = activeTasks.filter((t) => t.dueDate && new Date(t.dueDate).getTime() < now);
  const upcomingEvents = events.filter((e) => new Date(e.endTime).getTime() >= now);
  const conflicts = detectScheduleConflicts(upcomingEvents);

  const totalEstimatedMinutes = activeTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const highPriorityCount = activeTasks.filter((t) => t.priority === 'urgent' || t.priority === 'high').length;

  return {
    tasks,
    events,
    projects,
    contacts,
    summary: {
      activeTaskCount: activeTasks.length,
      overdueTaskCount: overdueTasks.length,
      highPriorityCount,
      upcomingEventCount: upcomingEvents.length,
      conflictCount: conflicts.length,
      activeProjectCount: projects.filter((p) => p.status === 'active').length,
      authorizedContactCount: contacts.filter((c) => c.authorized).length,
      totalEstimatedMinutes,
    },
    overdueTasks,
    upcomingEvents,
    conflicts,
  };
}

export function suggestLighterDayPlan(userId: string, availableMinutes: number) {
  const snapshot = buildDigitalLifeSnapshot(userId);
  const priorityScore = { urgent: 4, high: 3, medium: 2, low: 1 };
  const active = snapshot.tasks
    .filter((t) => t.status === 'todo' || t.status === 'in_progress')
    .sort((a, b) => {
      const pDiff = priorityScore[b.priority] - priorityScore[a.priority];
      if (pDiff !== 0) return pDiff;
      const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return aDue - bDue;
    });

  let used = 0;
  const keepToday: TaskItem[] = [];
  const deferSuggestion: TaskItem[] = [];

  for (const task of active) {
    if (used + task.estimatedMinutes <= availableMinutes || keepToday.length === 0) {
      keepToday.push(task);
      used += task.estimatedMinutes;
    } else {
      deferSuggestion.push(task);
    }
  }

  return {
    availableMinutes,
    plannedMinutes: used,
    keepToday,
    deferSuggestion,
    conflicts: snapshot.conflicts,
  };
}
