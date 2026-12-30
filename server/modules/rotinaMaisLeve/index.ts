import { getDb } from '../../db/index.js';
import { generateId } from '../../security/crypto.js';
import { getTodayDateString } from '../../services/i18n.js';
import { buildDigitalLifeSnapshot } from '../../services/lifeService.js';
import type { RotinaHabit } from '../../../shared/types.js';

interface HabitRow {
  id: string;
  title: string;
  time_of_day: string;
  target_days: number;
  duration_minutes: number;
  energy_cost: string;
  active: number;
  created_at: string;
}

/**
 * Módulo independente: Rotina Mais Leve
 * Integrado ao ecossistema AVENIQ LIFE sem acoplar suas regras aos demais domínios.
 */
export function listHabits(userId: string, timezone = 'America/Sao_Paulo'): RotinaHabit[] {
  const db = getDb();
  const today = getTodayDateString(timezone);
  const habits = db
    .prepare('SELECT * FROM rotina_habits WHERE user_id = ? ORDER BY time_of_day ASC, created_at ASC')
    .all(userId) as unknown as HabitRow[];

  const checkins = db
    .prepare('SELECT habit_id, checkin_date FROM rotina_checkins WHERE user_id = ? ORDER BY checkin_date DESC')
    .all(userId) as unknown as Array<{ habit_id: string; checkin_date: string }>;

  const byHabit = new Map<string, Set<string>>();
  for (const c of checkins) {
    if (!byHabit.has(c.habit_id)) byHabit.set(c.habit_id, new Set());
    byHabit.get(c.habit_id)!.add(c.checkin_date);
  }

  return habits.map((h) => {
    const dates = byHabit.get(h.id) || new Set<string>();
    const streakCount = computeStreak(dates, today);
    return {
      id: h.id,
      title: h.title,
      timeOfDay: h.time_of_day as RotinaHabit['timeOfDay'],
      targetDays: h.target_days,
      durationMinutes: h.duration_minutes,
      energyCost: h.energy_cost as RotinaHabit['energyCost'],
      active: Boolean(h.active),
      completedToday: dates.has(today),
      streakCount,
      createdAt: h.created_at,
    };
  });
}

function computeStreak(dates: Set<string>, today: string): number {
  let streak = 0;
  const cursor = new Date(`${today}T12:00:00Z`);
  if (!dates.has(today)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (streak < 365) {
    const key = cursor.toISOString().slice(0, 10);
    if (!dates.has(key)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export function createHabit(
  userId: string,
  input: {
    title: string;
    timeOfDay?: RotinaHabit['timeOfDay'];
    targetDays?: number;
    durationMinutes?: number;
    energyCost?: RotinaHabit['energyCost'];
  }
): RotinaHabit {
  const db = getDb();
  const id = generateId('hab');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO rotina_habits (id, user_id, title, time_of_day, target_days, duration_minutes, energy_cost, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    userId,
    input.title.trim(),
    input.timeOfDay || 'morning',
    Math.max(1, Math.min(7, input.targetDays ?? 5)),
    Math.max(5, Math.min(180, input.durationMinutes ?? 15)),
    input.energyCost || 'light',
    createdAt
  );
  return {
    id,
    title: input.title.trim(),
    timeOfDay: input.timeOfDay || 'morning',
    targetDays: Math.max(1, Math.min(7, input.targetDays ?? 5)),
    durationMinutes: Math.max(5, Math.min(180, input.durationMinutes ?? 15)),
    energyCost: input.energyCost || 'light',
    active: true,
    completedToday: false,
    streakCount: 0,
    createdAt,
  };
}

export function toggleHabitCheckin(
  userId: string,
  habitId: string,
  timezone = 'America/Sao_Paulo'
): { completedToday: boolean; date: string } {
  const db = getDb();
  const habit = db
    .prepare('SELECT id FROM rotina_habits WHERE id = ? AND user_id = ?')
    .get(habitId, userId);
  if (!habit) {
    throw new Error('Habit not found');
  }
  const today = getTodayDateString(timezone);
  const existing = db
    .prepare('SELECT id FROM rotina_checkins WHERE user_id = ? AND habit_id = ? AND checkin_date = ?')
    .get(userId, habitId, today) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM rotina_checkins WHERE id = ?').run(existing.id);
    return { completedToday: false, date: today };
  }
  db.prepare(
    'INSERT INTO rotina_checkins (id, user_id, habit_id, checkin_date, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(generateId('chk'), userId, habitId, today, new Date().toISOString());
  return { completedToday: true, date: today };
}

export function deleteHabit(userId: string, habitId: string): boolean {
  const db = getDb();
  return db.prepare('DELETE FROM rotina_habits WHERE id = ? AND user_id = ?').run(habitId, userId).changes > 0;
}

export function getRotinaWellnessSummary(userId: string, timezone = 'America/Sao_Paulo') {
  const habits = listHabits(userId, timezone);
  const life = buildDigitalLifeSnapshot(userId);
  const activeHabits = habits.filter((h) => h.active);
  const completedToday = activeHabits.filter((h) => h.completedToday).length;
  const habitsMinutes = activeHabits.reduce((sum, h) => sum + h.durationMinutes, 0);
  const totalLoadMinutes = life.summary.totalEstimatedMinutes + habitsMinutes;

  const overloadLevel: 'light' | 'balanced' | 'heavy' =
    totalLoadMinutes > 420 || life.summary.overdueTaskCount >= 3
      ? 'heavy'
      : totalLoadMinutes > 240
      ? 'balanced'
      : 'light';

  return {
    module: 'rotina-mais-leve',
    habits,
    completedToday,
    totalActiveHabits: activeHabits.length,
    habitsMinutes,
    taskLoadMinutes: life.summary.totalEstimatedMinutes,
    totalLoadMinutes,
    overloadLevel,
    suggestion:
      overloadLevel === 'heavy'
        ? 'Sua carga planejada está alta. Que tal priorizar 2 tarefas essenciais e manter apenas hábitos leves hoje?'
        : overloadLevel === 'balanced'
        ? 'Dia equilibrado. Reserve pausas curtas entre blocos de foco.'
        : 'Rotina leve e sustentável. Bom espaço para descanso ou aprendizado.',
  };
}
