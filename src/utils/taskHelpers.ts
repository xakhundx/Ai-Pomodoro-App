import type {
  GlobalShortcutAction,
  Subtask,
  Task,
  TaskPriority,
  UndoTaskPayload,
} from '../types/app';

const PRIORITY_CYCLE: (TaskPriority | undefined)[] = [undefined, 'high', 'medium', 'low'];

export const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; shortLabel: string; dot: string; color: string; bg: string; border: string }
> = {
  high: {
    label: 'High',
    shortLabel: 'High',
    dot: '🔴',
    color: '#fca5a5',
    bg: 'rgba(239, 68, 68, 0.18)',
    border: 'rgba(239, 68, 68, 0.55)',
  },
  medium: {
    label: 'Medium',
    shortLabel: 'Med',
    dot: '🟡',
    color: '#fde047',
    bg: 'rgba(245, 158, 11, 0.18)',
    border: 'rgba(245, 158, 11, 0.5)',
  },
  low: {
    label: 'Low',
    shortLabel: 'Low',
    dot: '🟢',
    color: '#86efac',
    bg: 'rgba(34, 197, 94, 0.16)',
    border: 'rgba(74, 222, 128, 0.48)',
  },
};

export function createId(prefix = 't'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : createId('task');
  const text = typeof obj.text === 'string' ? obj.text : '';
  if (!text.trim()) return null;

  const priority: TaskPriority | undefined =
    obj.priority === 'high' || obj.priority === 'medium' || obj.priority === 'low'
      ? obj.priority
      : undefined;

  const subtasks: Subtask[] | undefined = Array.isArray(obj.subtasks)
    ? obj.subtasks
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map(s => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id : createId('sub'),
          text: typeof s.text === 'string' ? s.text : '',
          completed: Boolean(s.completed),
        }))
        .filter(s => s.text.trim().length > 0)
    : undefined;

  const pomodorosCompleted =
    typeof obj.pomodorosCompleted === 'number' &&
    Number.isFinite(obj.pomodorosCompleted) &&
    obj.pomodorosCompleted > 0
      ? Math.floor(obj.pomodorosCompleted)
      : 0;

  return {
    id,
    text,
    completed: Boolean(obj.completed),
    ...(priority ? { priority } : {}),
    ...(subtasks && subtasks.length > 0 ? { subtasks } : {}),
    ...(pomodorosCompleted > 0 ? { pomodorosCompleted } : {}),
  };
}

export function normalizeTasks(raw: unknown): Task[] {
  if (!Array.isArray(raw)) return [];
  const result: Task[] = [];
  for (const item of raw) {
    const normalized = normalizeTask(item);
    if (normalized) result.push(normalized);
  }
  return result;
}

export function reorderTasks(tasks: Task[], fromIndex: number, toIndex: number): Task[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= tasks.length ||
    toIndex >= tasks.length
  ) {
    return tasks;
  }
  const next = [...tasks];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function cycleTaskPriority(current?: TaskPriority): TaskPriority | undefined {
  const idx = PRIORITY_CYCLE.indexOf(current);
  return PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
}

export function setTaskPriority(
  tasks: Task[],
  taskId: string,
  priority?: TaskPriority
): Task[] {
  return tasks.map(t => {
    if (t.id !== taskId) return t;
    if (!priority) {
      const rest = { ...t };
      delete rest.priority;
      return rest;
    }
    return { ...t, priority };
  });
}

export function sortTasksByPriority(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const wa = a.priority ? PRIORITY_WEIGHT[a.priority] : 0;
    const wb = b.priority ? PRIORITY_WEIGHT[b.priority] : 0;
    return wb - wa;
  });
}

export function addSubtaskItem(tasks: Task[], taskId: string, rawText: string): Task[] {
  const clean = rawText.trim();
  if (!clean) return tasks;
  const newSub: Subtask = { id: createId('sub'), text: clean, completed: false };
  return tasks.map(t =>
    t.id === taskId ? { ...t, subtasks: [...(t.subtasks || []), newSub] } : t
  );
}

export function toggleSubtaskItem(tasks: Task[], taskId: string, subtaskId: string): Task[] {
  return tasks.map(t => {
    if (t.id !== taskId || !t.subtasks) return t;
    return {
      ...t,
      subtasks: t.subtasks.map(s =>
        s.id === subtaskId ? { ...s, completed: !s.completed } : s
      ),
    };
  });
}

export function updateSubtaskText(
  tasks: Task[],
  taskId: string,
  subtaskId: string,
  text: string
): Task[] {
  return tasks.map(t => {
    if (t.id !== taskId || !t.subtasks) return t;
    return {
      ...t,
      subtasks: t.subtasks.map(s => (s.id === subtaskId ? { ...s, text } : s)),
    };
  });
}

export function deleteSubtaskItem(tasks: Task[], taskId: string, subtaskId: string): Task[] {
  return tasks.map(t => {
    if (t.id !== taskId || !t.subtasks) return t;
    const remaining = t.subtasks.filter(s => s.id !== subtaskId);
    if (remaining.length === 0) {
      const rest = { ...t };
      delete rest.subtasks;
      return rest;
    }
    return { ...t, subtasks: remaining };
  });
}

export function getSubtaskProgress(task: Task): { completed: number; total: number } {
  const list = task.subtasks || [];
  if (list.length === 0) return { completed: 0, total: 0 };
  return {
    completed: list.filter(s => s.completed).length,
    total: list.length,
  };
}

export function incrementTaskPomodoros(tasks: Task[], taskId: string | null): Task[] {
  if (!taskId) return tasks;
  return tasks.map(t =>
    t.id === taskId ? { ...t, pomodorosCompleted: (t.pomodorosCompleted || 0) + 1 } : t
  );
}

export function resolveValidActiveTaskId(tasks: Task[], activeTaskId: string | null): string | null {
  if (!activeTaskId) return null;
  return tasks.some(t => t.id === activeTaskId && !t.completed) ? activeTaskId : null;
}

/**
 * Non-destructively restores an undo payload without wiping out tasks added or edited
 * after the deletion occurred.
 */
export function restoreUndoTasks(
  currentTasks: Task[],
  currentActiveTaskId: string | null,
  payload: UndoTaskPayload
): { tasks: Task[]; activeTaskId: string | null } {
  if (payload.kind === 'delete' && payload.deletedTask) {
    const exists = currentTasks.some(t => t.id === payload.deletedTask!.id);
    const nextTasks = exists
      ? currentTasks
      : (() => {
          const insertAt = Math.max(
            0,
            Math.min(payload.originalIndex ?? currentTasks.length, currentTasks.length)
          );
          const copy = [...currentTasks];
          copy.splice(insertAt, 0, payload.deletedTask!);
          return copy;
        })();

    const candidateActiveId =
      !currentActiveTaskId && payload.wasPinned
        ? payload.deletedTask.id
        : currentActiveTaskId;

    return {
      tasks: nextTasks,
      activeTaskId: resolveValidActiveTaskId(nextTasks, candidateActiveId),
    };
  }

  if (payload.kind === 'clear_all' && Array.isArray(payload.clearedTasks)) {
    const restoredIds = new Set(payload.clearedTasks.map(t => t.id));
    const newlyAdded = currentTasks.filter(t => !restoredIds.has(t.id));
    const nextTasks = [...payload.clearedTasks, ...newlyAdded];
    const candidateActiveId = currentActiveTaskId || payload.previousActiveTaskId;
    return {
      tasks: nextTasks,
      activeTaskId: resolveValidActiveTaskId(nextTasks, candidateActiveId),
    };
  }

  return {
    tasks: currentTasks,
    activeTaskId: resolveValidActiveTaskId(currentTasks, currentActiveTaskId),
  };
}

const NON_TYPING_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'button',
  'submit',
  'reset',
  'color',
  'image',
  'file',
]);

export interface ShortcutTargetLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
}

function getInputType(target: ShortcutTargetLike): string {
  const raw =
    typeof target.type === 'string' && target.type
      ? target.type
      : typeof target.getAttribute === 'function'
      ? target.getAttribute('type') || 'text'
      : 'text';
  return raw.toLowerCase();
}

export function isTypingTarget(target: ShortcutTargetLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    return !NON_TYPING_INPUT_TYPES.has(getInputType(target));
  }
  if (typeof target.closest === 'function') {
    if (target.closest('textarea, select, [contenteditable="true"], [contenteditable=""]')) {
      return true;
    }
    const inputEl = target.closest('input') as ShortcutTargetLike | null;
    if (inputEl && !NON_TYPING_INPUT_TYPES.has(getInputType(inputEl))) {
      return true;
    }
  }
  return false;
}

export function isInteractiveControlTarget(target: ShortcutTargetLike | null | undefined): boolean {
  if (isTypingTarget(target)) return true;
  if (!target) return false;
  const tag = (target.tagName || '').toUpperCase();
  if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return true;
  const role = typeof target.getAttribute === 'function' ? target.getAttribute('role') : null;
  if (
    role === 'button' ||
    role === 'checkbox' ||
    role === 'switch' ||
    role === 'menuitem' ||
    role === 'slider'
  ) {
    return true;
  }
  if (typeof target.closest === 'function') {
    if (
      target.closest(
        'button, a, input, [role="button"], [role="checkbox"], [role="switch"], [role="slider"]'
      )
    ) {
      return true;
    }
  }
  return false;
}

export interface ShortcutEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  target?: ShortcutTargetLike | null;
}

export interface ShortcutContext {
  hasOpenOverlay: boolean;
  isEditingTimer?: boolean;
  isShortcutsOpen?: boolean;
}

/**
 * Pure global keyboard shortcut matcher.
 * - Escape always works (closes modals / dock / expanded view).
 * - Space starts/pauses timer only when NOT typing, NOT focused on a button/control (avoids double-toggle & preserves a11y), and no modal/overlay is open.
 * - P toggles Task Privacy Screen when not typing and no modal is open.
 * - E toggles Expanded Task Bar when not typing and no modal is open.
 * - ? toggles the Keyboard Shortcuts help sheet when not typing and no OTHER modal is open.
 */
export function matchGlobalShortcut(
  event: ShortcutEventLike,
  ctx: ShortcutContext
): GlobalShortcutAction {
  if (event.isComposing) {
    return null;
  }

  if (event.key === 'Escape') {
    return 'escape';
  }

  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
    return null;
  }

  if (isTypingTarget(event.target)) {
    return null;
  }

  if (event.key === '?') {
    if (ctx.isEditingTimer) return null;
    if (!ctx.hasOpenOverlay || ctx.isShortcutsOpen) {
      return 'toggle_shortcuts_help';
    }
    return null;
  }

  if (ctx.hasOpenOverlay || ctx.isEditingTimer) {
    return null;
  }

  if (event.key === ' ' || event.code === 'Space') {
    if (isInteractiveControlTarget(event.target)) {
      return null;
    }
    return 'toggle_timer';
  }

  const lower = event.key.toLowerCase();
  if (lower === 'p') return 'toggle_privacy';
  if (lower === 'e') return 'toggle_expand';

  return null;
}
