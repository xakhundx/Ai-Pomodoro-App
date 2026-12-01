import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { useVoiceDictation } from '../hooks/useVoiceDictation';
import type { Task, TaskPriority } from '../types/app';
import {
  cycleTaskPriority,
  getSubtaskProgress,
  PRIORITY_META,
} from '../utils/taskHelpers';

interface TaskWorkspaceProps {
  tasks: Task[];
  activeTaskId: string | null;
  powerLevel: number;
  powerLabel: string;
  isTasksExpanded: boolean;
  isTasksPrivate: boolean;
  onToggleTasksExpanded: () => void;
  onToggleTasksPrivacy: () => void;
  onResetPowerLevel: () => void;
  onClearAllTasks: () => void;
  onAddTask: (text: string, priority?: TaskPriority) => void;
  onToggleTask: (id: string, text: string, completed: boolean) => void;
  onUpdateTaskText: (id: string, text: string) => void;
  onDeleteTask: (id: string) => void;
  onReorderTasks: (fromIndex: number, toIndex: number) => void;
  onPinTask: (taskId: string | null) => void;
  onCycleTaskPriority: (taskId: string) => void;
  onSortTasksByPriority: () => void;
  onAddSubtask: (taskId: string, text: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onUpdateSubtaskText: (taskId: string, subtaskId: string, text: string) => void;
  onDeleteSubtask: (taskId: string, subtaskId: string) => void;
  onHoverTaskId: (taskId: string | null) => void;
}

type TaskFilter = 'all' | 'high' | 'active' | 'done';

const TaskWorkspace: React.FC<TaskWorkspaceProps> = ({
  tasks,
  activeTaskId,
  powerLevel,
  powerLabel,
  isTasksExpanded,
  isTasksPrivate,
  onToggleTasksExpanded,
  onToggleTasksPrivacy,
  onResetPowerLevel,
  onClearAllTasks,
  onAddTask,
  onToggleTask,
  onUpdateTaskText,
  onDeleteTask,
  onReorderTasks,
  onPinTask,
  onCycleTaskPriority,
  onSortTasksByPriority,
  onAddSubtask,
  onToggleSubtask,
  onUpdateSubtaskText,
  onDeleteSubtask,
  onHoverTaskId,
}) => {
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority | undefined>(undefined);
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);
  const [openSubtaskTaskIds, setOpenSubtaskTaskIds] = useState<Record<string, boolean>>({});
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all');

  // Desktop HTML5 Drag state
  const [draggedTaskIndex, setDraggedTaskIndex] = useState<number | null>(null);
  const [dragOverTaskIndex, setDragOverTaskIndex] = useState<number | null>(null);

  // Mobile Touch Drag state (strictly bound to the ⋮⋮ grip handle with synchronous non-passive window listeners!)
  const [touchDragIndex, setTouchDragIndex] = useState<number | null>(null);
  const [touchDropIndex, setTouchDropIndex] = useState<number | null>(null);
  const touchDragRef = useRef<{ from: number | null; to: number | null }>({ from: null, to: null });
  const touchCleanupRef = useRef<(() => void) | null>(null);
  const onReorderTasksRef = useRef(onReorderTasks);
  useEffect(() => {
    onReorderTasksRef.current = onReorderTasks;
  }, [onReorderTasks]);

  useEffect(() => {
    return () => {
      if (touchCleanupRef.current) {
        touchCleanupRef.current();
        touchCleanupRef.current = null;
      }
    };
  }, []);

  const taskInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const voice = useVoiceDictation({
    newTaskText,
    setNewTaskText,
    onCommitTask: cleanText => {
      onAddTask(cleanText, newTaskPriority);
      setNewTaskPriority(undefined);
    },
    taskInputRef,
  });

  const completedCount = useMemo(() => tasks.filter(t => t.completed).length, [tasks]);
  const progressTo9000 = Math.min(
    100,
    Math.round((powerLevel / APP_CONFIG.OVER_9000_THRESHOLD) * 100)
  );

  const visibleEntries = useMemo(() => {
    return tasks
      .map((task, realIndex) => ({ task, realIndex }))
      .filter(({ task }) => {
        if (!isTasksExpanded || taskFilter === 'all') return true;
        if (taskFilter === 'high') return task.priority === 'high';
        if (taskFilter === 'active') return !task.completed;
        if (taskFilter === 'done') return task.completed;
        return true;
      });
  }, [tasks, isTasksExpanded, taskFilter]);

  const handleCopyTask = (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();
    navigator.clipboard
      ?.writeText(task.text)
      .then(() => {
        setCopiedTaskId(task.id);
        setTimeout(() => {
          setCopiedTaskId(prev => (prev === task.id ? null : prev));
        }, 1800);
      })
      .catch(() => {});
  };

  const toggleSubtaskDrawer = (taskId: string) => {
    setOpenSubtaskTaskIds(prev => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const handleAddSubtaskDraft = (taskId: string) => {
    const draft = (subtaskDrafts[taskId] || '').trim();
    if (!draft) return;
    onAddSubtask(taskId, draft);
    setSubtaskDrafts(prev => ({ ...prev, [taskId]: '' }));
    setOpenSubtaskTaskIds(prev => ({ ...prev, [taskId]: true }));
  };

  // Desktop Drag & Drop
  const handleDragStart = (e: React.DragEvent<HTMLLIElement>, realIndex: number) => {
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
      e.preventDefault();
      return;
    }
    setDraggedTaskIndex(realIndex);
    onHoverTaskId(null);
  };

  const handleDragOverContainer = (e: React.DragEvent<HTMLUListElement>) => {
    e.preventDefault();
    const container = e.currentTarget;
    const rect = container.getBoundingClientRect();
    const y = e.clientY - rect.top;
    if (y < 40) container.scrollTop -= 10;
    else if (y > rect.height - 40) container.scrollTop += 10;
  };

  const handleDrop = (realIndex: number) => {
    if (draggedTaskIndex !== null && draggedTaskIndex !== realIndex) {
      onReorderTasks(draggedTaskIndex, realIndex);
    }
    setDraggedTaskIndex(null);
    setDragOverTaskIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedTaskIndex(null);
    setDragOverTaskIndex(null);
  };

  // Mobile Touch Drag on ⋮⋮ handle (uses native non-passive window listeners to prevent scroll/pull-to-refresh cleanly)
  const handleTouchStartHandle = (e: React.TouchEvent, realIndex: number) => {
    if (isTasksPrivate) return;
    e.stopPropagation();

    if (touchCleanupRef.current) {
      touchCleanupRef.current();
      touchCleanupRef.current = null;
    }

    touchDragRef.current = { from: realIndex, to: realIndex };
    setTouchDragIndex(realIndex);
    setTouchDropIndex(realIndex);
    onHoverTaskId(null);

    const onWindowTouchMove = (ev: TouchEvent) => {
      if (touchDragRef.current.from === null) return;
      const touch = ev.touches[0];
      if (!touch) return;
      if (ev.cancelable) ev.preventDefault();

      const listEl = listRef.current;
      if (!listEl) return;

      const listRect = listEl.getBoundingClientRect();
      if (touch.clientY < listRect.top + 44) {
        listEl.scrollTop -= 12;
      } else if (touch.clientY > listRect.bottom - 44) {
        listEl.scrollTop += 12;
      }

      const items = listEl.querySelectorAll<HTMLLIElement>('li[data-task-real-index]');
      let foundIndex: number | null = null;
      for (const item of items) {
        const r = item.getBoundingClientRect();
        if (touch.clientY >= r.top && touch.clientY <= r.bottom) {
          const parsed = parseInt(item.dataset.taskRealIndex || '', 10);
          if (!Number.isNaN(parsed)) {
            foundIndex = parsed;
            break;
          }
        }
      }
      if (foundIndex === null && items.length > 0) {
        const firstRect = items[0].getBoundingClientRect();
        const lastRect = items[items.length - 1].getBoundingClientRect();
        if (touch.clientY < firstRect.top) {
          foundIndex = parseInt(items[0].dataset.taskRealIndex || '0', 10);
        } else if (touch.clientY > lastRect.bottom) {
          foundIndex = parseInt(items[items.length - 1].dataset.taskRealIndex || '0', 10);
        }
      }

      if (foundIndex !== null && foundIndex !== touchDragRef.current.to) {
        touchDragRef.current.to = foundIndex;
        setTouchDropIndex(foundIndex);
      }
    };

    const detach = () => {
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchCancel);
      touchCleanupRef.current = null;
    };

    const onWindowTouchEnd = () => {
      const { from, to } = touchDragRef.current;
      touchDragRef.current = { from: null, to: null };
      setTouchDragIndex(null);
      setTouchDropIndex(null);
      detach();
      if (from !== null && to !== null && from !== to) {
        onReorderTasksRef.current(from, to);
      }
    };

    const onWindowTouchCancel = () => {
      touchDragRef.current = { from: null, to: null };
      setTouchDragIndex(null);
      setTouchDropIndex(null);
      detach();
    };

    window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', onWindowTouchEnd);
    window.addEventListener('touchcancel', onWindowTouchCancel);
    touchCleanupRef.current = detach;
  };

  const activeNewPriMeta = newTaskPriority ? PRIORITY_META[newTaskPriority] : null;

  return (
    <>
      {/* Power Level + Progress to 9,000 + Expand & Reset Controls */}
      <div id="tasks-section-anchor" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div>
            <h3 style={{ fontSize: isTasksExpanded ? '1.22rem' : '1.05rem' }}>Your Tasks</h3>
            <div
              style={{
                fontSize: '0.82rem',
                color: powerLevel >= 9000 ? '#fde047' : 'var(--primary)',
                fontWeight: 800,
                textShadow: '0 0 10px var(--primary-glow)',
                marginTop: '2px',
              }}
            >
              {powerLabel}: {powerLevel.toLocaleString()}{' '}
              <span style={{ fontSize: '0.72rem', opacity: 0.8, fontWeight: 600 }}>
                (+1,000 / task)
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="task-action-btn desktop-expand-btn"
              onClick={onToggleTasksExpanded}
              aria-pressed={isTasksExpanded}
              aria-label={
                isTasksExpanded ? 'Switch back to compact side view' : 'Expand task bar to wide view'
              }
              style={{
                borderColor: isTasksExpanded ? 'var(--accent)' : 'rgba(255,255,255,0.22)',
                background: isTasksExpanded
                  ? 'rgba(56, 189, 248, 0.22)'
                  : 'rgba(255,255,255,0.06)',
                color: isTasksExpanded ? '#bae6fd' : '#e2e8f0',
                fontWeight: 700,
              }}
              title={
                isTasksExpanded
                  ? 'Return to compact side-panel view (Shortcut: E or Esc)'
                  : 'Expand Task Bar to wide full-text view (Shortcut: E)'
              }
            >
              {isTasksExpanded ? '⤡ Compact' : '⤢ Expand'}
            </button>
            <button
              type="button"
              className="task-action-btn"
              onClick={onToggleTasksPrivacy}
              aria-pressed={isTasksPrivate}
              style={{
                borderColor: isTasksPrivate ? '#f59e0b' : 'rgba(255,255,255,0.2)',
                background: isTasksPrivate
                  ? 'rgba(245, 158, 11, 0.22)'
                  : 'rgba(255,255,255,0.06)',
                color: isTasksPrivate ? '#fde047' : '#e2e8f0',
                fontWeight: 700,
              }}
              title={
                isTasksPrivate
                  ? 'Show your written tasks (Shortcut: P)'
                  : 'Blur/hide your written tasks for privacy (Shortcut: P)'
              }
            >
              {isTasksPrivate ? '🙈 Private' : '👁️ Hide'}
            </button>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem', fontWeight: 600 }}>
              {completedCount}/{tasks.length} done
            </span>
          </div>
        </div>

        {/* 9,000 Milestone Progress Bar */}
        <div>
          <div className="power-bar-track" title={`${powerLevel.toLocaleString()} / 9,000`}>
            <div className="power-bar-fill" style={{ width: `${progressTo9000}%` }} />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '6px',
              gap: '6px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {powerLevel >= 9000
                ? '💥 OVER 9,000 ACHIEVED!'
                : `${Math.max(0, 9000 - powerLevel).toLocaleString()} to 9,000 Milestone`}
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="danger-btn"
                onClick={onResetPowerLevel}
                disabled={powerLevel === 0}
                title="Reset Power Level to 0"
              >
                ↺ Reset Power
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={onClearAllTasks}
                disabled={tasks.length === 0}
                title="Clear all tasks from your list (5-second Undo available)"
              >
                🗑️ Clear Tasks
              </button>
            </div>
          </div>
        </div>

        {/* Expanded View Workspace Filter & Priority Sort Bar */}
        {isTasksExpanded && tasks.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
              paddingTop: '2px',
            }}
          >
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'all', label: `All (${tasks.length})` },
                  { id: 'high', label: `🔴 High (${tasks.filter(t => t.priority === 'high').length})` },
                  { id: 'active', label: `Active (${tasks.length - completedCount})` },
                  { id: 'done', label: `Done (${completedCount})` },
                ] as { id: TaskFilter; label: string }[]
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`theme-chip ${taskFilter === f.id ? 'selected' : ''}`}
                  aria-pressed={taskFilter === f.id}
                  style={{ fontSize: '0.72rem', padding: '0.26rem 0.62rem' }}
                  onClick={() => setTaskFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="task-action-btn"
              onClick={onSortTasksByPriority}
              title="Move High, Medium, and Low priority tasks to the top"
            >
              ⇅ Sort by Priority
            </button>
          </div>
        )}
      </div>

      {/* Privacy Active Banner */}
      {isTasksPrivate && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '0.45rem 0.75rem',
            borderRadius: '10px',
            background: 'rgba(245, 158, 11, 0.14)',
            border: '1px solid rgba(245, 158, 11, 0.45)',
            color: '#fde68a',
            fontSize: '0.74rem',
            fontWeight: 600,
          }}
        >
          <span>🙈 Task Privacy Screen Active — Tasks are blurred</span>
          <button
            type="button"
            className="task-action-btn"
            style={{ borderColor: '#f59e0b', color: '#fde047' }}
            onClick={onToggleTasksPrivacy}
          >
            Reveal
          </button>
        </div>
      )}

      {/* Zero-Shake Task List (Desktop Drag + Mobile Touch Drag + Priority + Subtasks + Pin!) */}
      <ul
        ref={listRef}
        onDragOver={handleDragOverContainer}
        onMouseLeave={() => onHoverTaskId(null)}
        className={`task-list-scroll ${isTasksPrivate ? 'tasks-privacy-active' : ''} ${
          isTasksExpanded ? 'expanded-list' : ''
        }`}
      >
        {tasks.length === 0 && (
          <li
            style={{
              textAlign: 'center',
              padding: '2rem 1rem',
              color: 'var(--text-muted)',
              fontSize: '0.88rem',
              border: '1px dashed rgba(255,255,255,0.14)',
              borderRadius: '12px',
            }}
          >
            No tasks yet. Add a task below and check it off for <strong>+1,000 Power</strong>!
          </li>
        )}

        {tasks.length > 0 && visibleEntries.length === 0 && (
          <li
            style={{
              textAlign: 'center',
              padding: '1.5rem 1rem',
              color: 'var(--text-muted)',
              fontSize: '0.84rem',
              border: '1px dashed rgba(255,255,255,0.14)',
              borderRadius: '12px',
            }}
          >
            No tasks match this filter.{' '}
            <button
              type="button"
              className="footer-link-btn"
              style={{ color: 'var(--accent)', textDecoration: 'underline' }}
              onClick={() => setTaskFilter('all')}
            >
              Show all tasks
            </button>
          </li>
        )}

        {visibleEntries.map(({ task, realIndex }, visibleIdx) => {
          const isCopied = copiedTaskId === task.id;
          const isPinned = activeTaskId === task.id && !task.completed;
          const priMeta = task.priority ? PRIORITY_META[task.priority] : null;
          const subProgress = getSubtaskProgress(task);
          const isSubtasksOpen =
            openSubtaskTaskIds[task.id] !== undefined
              ? openSubtaskTaskIds[task.id]
              : isTasksExpanded && subProgress.total > 0;
          const pomos = task.pomodorosCompleted || 0;
          const isBeingDragged = draggedTaskIndex === realIndex || touchDragIndex === realIndex;
          const isDropTarget =
            (dragOverTaskIndex === realIndex && draggedTaskIndex !== null && draggedTaskIndex !== realIndex) ||
            (touchDropIndex === realIndex && touchDragIndex !== null && touchDragIndex !== realIndex);
          const allSubtasksDone =
            !task.completed && subProgress.total > 0 && subProgress.completed === subProgress.total;

          return (
            <li
              key={task.id}
              data-task-real-index={realIndex}
              className={`task-item ${isTasksExpanded ? 'expanded-task-item' : ''} ${
                isPinned ? 'task-pinned' : ''
              } ${task.priority ? `priority-${task.priority}` : ''} ${
                isBeingDragged ? 'task-dragging' : ''
              } ${isDropTarget ? 'task-drop-target' : ''}`}
              style={{ opacity: task.completed ? 0.68 : 1 }}
              draggable={!isTasksPrivate}
              onDragStart={e => handleDragStart(e, realIndex)}
              onDragOver={e => {
                e.preventDefault();
                if (dragOverTaskIndex !== realIndex) setDragOverTaskIndex(realIndex);
              }}
              onDrop={() => handleDrop(realIndex)}
              onDragEnd={handleDragEnd}
              onMouseEnter={() => {
                if (!isTasksPrivate && !isTasksExpanded && task.text.length > 24) {
                  onHoverTaskId(task.id);
                } else {
                  onHoverTaskId(null);
                }
              }}
            >
              {/* Main Task Row */}
              <div className="task-main-row">
                <span
                  className="task-drag-handle"
                  title="Drag or touch-drag to reorder task"
                  aria-hidden="true"
                  onTouchStart={e => handleTouchStartHandle(e, realIndex)}
                >
                  ⋮⋮
                </span>
                <input
                  type="checkbox"
                  className="task-checkbox"
                  aria-label={
                    isTasksPrivate
                      ? `Mark hidden task as ${task.completed ? 'not done' : 'completed'}`
                      : `Mark "${task.text}" as ${task.completed ? 'not done' : 'completed'}`
                  }
                  checked={task.completed}
                  onChange={() => onToggleTask(task.id, task.text, task.completed)}
                />
                {isTasksExpanded ? (
                  <textarea
                    rows={Math.max(
                      1,
                      Math.min(5, Math.max(task.text.split('\n').length, Math.ceil(task.text.length / 58)))
                    )}
                    className="task-privacy-text task-expanded-textarea"
                    aria-label="Edit task text"
                    value={task.text}
                    onChange={e => onUpdateTaskText(task.id, e.target.value)}
                    style={{
                      textDecoration: task.completed ? 'line-through' : 'none',
                    }}
                    disabled={task.completed || isTasksPrivate}
                  />
                ) : (
                  <input
                    type="text"
                    className="task-privacy-text"
                    aria-label="Edit task text"
                    value={task.text}
                    onChange={e => onUpdateTaskText(task.id, e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      color: 'white',
                      textDecoration: task.completed ? 'line-through' : 'none',
                      textOverflow: 'ellipsis',
                      fontSize: '0.92rem',
                      fontFamily: 'inherit',
                      padding: '2px 4px',
                      borderRadius: '6px',
                    }}
                    disabled={task.completed || isTasksPrivate}
                  />
                )}

                {!task.completed && (
                  <button
                    type="button"
                    className={`task-action-btn ${isPinned ? 'task-pin-active' : ''}`}
                    aria-pressed={isPinned}
                    aria-label={isPinned ? 'Unpin active focus task' : 'Pin task to Pomodoro timer'}
                    onClick={() => onPinTask(isPinned ? null : task.id)}
                    title={
                      isPinned
                        ? 'Pinned to Pomodoro timer (click to unpin)'
                        : 'Pin as Active Focus Task under timer'
                    }
                  >
                    {isPinned ? (isTasksExpanded ? '🎯 Active' : '🎯') : isTasksExpanded ? '📌 Pin' : '📌'}
                  </button>
                )}

                <button
                  type="button"
                  className="outline task-delete-btn"
                  aria-label={isTasksPrivate ? 'Delete hidden task' : `Delete task: ${task.text}`}
                  style={{
                    padding: '4px 8px',
                    fontSize: '0.78rem',
                    background: 'rgba(255,0,0,0.1)',
                    border: 'none',
                    color: '#ff4b4b',
                  }}
                  onClick={() => onDeleteTask(task.id)}
                  title="Delete task (5-second Undo available)"
                >
                  ✕
                </button>
              </div>

              {/* Stable Metadata & Quick Controls Row (Zero hover layout shift!) */}
              <div className="task-meta-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="task-meta-chip"
                    onClick={() => onCycleTaskPriority(task.id)}
                    aria-label={`Priority: ${priMeta ? priMeta.label : 'Normal'}. Click to change.`}
                    title="Click to cycle priority: High / Medium / Low"
                    style={
                      priMeta
                        ? {
                            color: priMeta.color,
                            background: priMeta.bg,
                            borderColor: priMeta.border,
                          }
                        : undefined
                    }
                  >
                    {priMeta ? `${priMeta.dot} ${priMeta.shortLabel}` : '🏷️ Priority'}
                  </button>

                  <button
                    type="button"
                    className={`task-meta-chip ${isSubtasksOpen ? 'active' : ''}`}
                    aria-expanded={isSubtasksOpen}
                    onClick={() => toggleSubtaskDrawer(task.id)}
                    title={
                      subProgress.total > 0
                        ? 'Show or hide checklist steps'
                        : 'Add checklist subtasks'
                    }
                  >
                    {subProgress.total > 0
                      ? `☑ ${subProgress.completed}/${subProgress.total} steps`
                      : '+ Steps'}
                  </button>

                  {pomos > 0 && (
                    <span
                      className="task-pomo-pill"
                      title={`${pomos} Pomodoro ${pomos === 1 ? 'round' : 'rounds'} completed on this task`}
                    >
                      🍅 {pomos}
                    </span>
                  )}

                  {isTasksExpanded && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        color: task.completed ? '#4ade80' : 'var(--text-muted)',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      +1,000
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  {/* Accessible Touch & Expanded Move Up / Down Reorder Buttons */}
                  {!isTasksPrivate && visibleEntries.length > 1 && (
                    <div
                      className={`task-reorder-arrows ${
                        isTasksExpanded ? 'always-visible' : ''
                      }`}
                    >
                      <button
                        type="button"
                        className="task-meta-chip"
                        disabled={visibleIdx === 0}
                        aria-label="Move task up"
                        title="Move task up"
                        onClick={() => {
                          if (visibleIdx > 0) {
                            onReorderTasks(realIndex, visibleEntries[visibleIdx - 1].realIndex);
                          }
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="task-meta-chip"
                        disabled={visibleIdx === visibleEntries.length - 1}
                        aria-label="Move task down"
                        title="Move task down"
                        onClick={() => {
                          if (visibleIdx < visibleEntries.length - 1) {
                            onReorderTasks(realIndex, visibleEntries[visibleIdx + 1].realIndex);
                          }
                        }}
                      >
                        ↓
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className="task-meta-chip"
                    aria-label={isCopied ? 'Task copied' : 'Copy task text'}
                    onClick={e => handleCopyTask(e, task)}
                    disabled={isTasksPrivate}
                    title="Copy task text to clipboard"
                  >
                    {isCopied ? '✓ Copied' : '📋'}
                  </button>
                </div>
              </div>

              {/* Subtasks / Checklist Drawer (Shines in Expanded View & Clean in Compact View!) */}
              {isSubtasksOpen && (
                <div className="subtasks-drawer">
                  {subProgress.total > 0 && (
                    <div className="subtasks-progress-row">
                      <div className="subtasks-progress-track">
                        <div
                          className="subtasks-progress-fill"
                          style={{
                            width: `${Math.round((subProgress.completed / subProgress.total) * 100)}%`,
                          }}
                        />
                      </div>
                      <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                        {subProgress.completed}/{subProgress.total}
                      </span>
                    </div>
                  )}

                  {(task.subtasks || []).map(sub => (
                    <div key={sub.id} className="subtask-row">
                      <input
                        type="checkbox"
                        className="subtask-checkbox"
                        aria-label={
                          isTasksPrivate
                            ? `Hidden checklist step (${sub.completed ? 'done' : 'not done'})`
                            : `Mark step "${sub.text}" as ${sub.completed ? 'not done' : 'done'}`
                        }
                        checked={sub.completed}
                        disabled={isTasksPrivate}
                        onChange={() => onToggleSubtask(task.id, sub.id)}
                      />
                      <input
                        type="text"
                        className="task-privacy-text subtask-input"
                        aria-label="Edit step text"
                        value={sub.text}
                        disabled={sub.completed || isTasksPrivate}
                        style={{
                          textDecoration: sub.completed ? 'line-through' : 'none',
                          opacity: sub.completed ? 0.65 : 1,
                        }}
                        onChange={e => onUpdateSubtaskText(task.id, sub.id, e.target.value)}
                      />
                      <button
                        type="button"
                        className="subtask-del-btn"
                        aria-label={
                          isTasksPrivate ? 'Remove step (hidden in privacy mode)' : `Remove step: ${sub.text}`
                        }
                        disabled={isTasksPrivate}
                        onClick={() => onDeleteSubtask(task.id, sub.id)}
                        title={isTasksPrivate ? 'Reveal tasks to remove steps' : 'Remove step'}
                      >
                        ✕
                      </button>
                    </div>
                  ))}

                  {allSubtasksDone && (
                    <button
                      type="button"
                      className="task-meta-chip"
                      style={{
                        alignSelf: 'flex-start',
                        borderColor: '#4ade80',
                        background: 'rgba(34, 197, 94, 0.18)',
                        color: '#bbf7d0',
                        fontWeight: 700,
                      }}
                      onClick={() => onToggleTask(task.id, task.text, task.completed)}
                    >
                      ✓ All steps done — Mark task complete (+1,000 Power)
                    </button>
                  )}

                  {!task.completed && !isTasksPrivate && (
                    <div className="subtask-add-row">
                      <input
                        type="text"
                        className="subtask-add-input"
                        aria-label={`Add a step to "${task.text}"`}
                        placeholder="Add a checklist step..."
                        value={subtaskDrafts[task.id] || ''}
                        onChange={e =>
                          setSubtaskDrafts(prev => ({ ...prev, [task.id]: e.target.value }))
                        }
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSubtaskDraft(task.id);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="task-meta-chip"
                        aria-label="Add checklist step"
                        onClick={() => handleAddSubtaskDraft(task.id)}
                      >
                        + Add
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Live Voice Dictation Banner (with Real-Time Mic Volume Meter & Device Picker) */}
      {(voice.isListening || voice.isTranscribingFallback) && (
        <div
          className="voice-status-banner"
          role="status"
          aria-live="polite"
          style={{ flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span
              style={{
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontWeight: 600,
              }}
            >
              {voice.isTranscribingFallback
                ? voice.voiceStatusText || '🧠 Transcribing your voice...'
                : voice.voiceStatusText || '🎙️ Listening... Speak your task now'}
            </span>
            {voice.isListening && (
              <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                <button
                  type="button"
                  className="task-action-btn"
                  onClick={() => voice.stopListening(true, true)}
                  style={{
                    borderColor: '#4ade80',
                    color: '#bbf7d0',
                    background: 'rgba(34, 197, 94, 0.2)',
                    fontWeight: 700,
                  }}
                  title="Stop microphone, finish transcribing, and add task to your list"
                >
                  ✓ Add Task
                </button>
                <button
                  type="button"
                  className="task-action-btn"
                  onClick={() => voice.stopListening(true, false)}
                  style={{ borderColor: '#ef4444', color: '#fecaca' }}
                  title="Stop microphone and keep text in input box to edit"
                >
                  Stop
                </button>
              </div>
            )}
          </div>

          {voice.isListening && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.68rem',
                color: '#cbd5e1',
              }}
            >
              <span style={{ whiteSpace: 'nowrap', opacity: 0.9 }}>
                {voice.micLevel > 8 ? '🔊 Mic Active' : '🔈 Speak up'}
              </span>
              <div
                style={{
                  flex: 1,
                  height: '6px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.12)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${Math.max(4, voice.micLevel)}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background:
                      voice.micLevel > 15
                        ? 'linear-gradient(90deg, #22c55e, #4ade80)'
                        : 'rgba(248, 113, 113, 0.7)',
                    transition: 'width 0.08s ease-out',
                  }}
                />
              </div>
            </div>
          )}

          {voice.isListening && voice.audioInputDevices.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem' }}>
              <span style={{ color: '#cbd5e1', whiteSpace: 'nowrap' }}>🎤 Mic:</span>
              <select
                aria-label="Choose microphone"
                value={voice.selectedMicId}
                onChange={e => voice.handleMicDeviceChange(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: 'rgba(15, 23, 42, 0.85)',
                  color: '#f8fafc',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: '6px',
                  padding: '2px 6px',
                  fontSize: '0.68rem',
                  outline: 'none',
                }}
              >
                {voice.audioInputDevices.map((dev, idx) => (
                  <option key={dev.deviceId || idx} value={dev.deviceId}>
                    {dev.label || `Microphone ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Voice Dictation Error Banner */}
      {voice.voiceError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '0.5rem 0.75rem',
            borderRadius: '10px',
            background: 'rgba(239, 68, 68, 0.16)',
            border: '1px solid rgba(239, 68, 68, 0.55)',
            color: '#fca5a5',
            fontSize: '0.76rem',
            lineHeight: 1.35,
          }}
        >
          <span style={{ flex: 1 }}>⚠️ {voice.voiceError}</span>
          <button
            type="button"
            className="task-action-btn"
            onClick={() => voice.setVoiceError(null)}
            style={{ borderColor: '#ef4444', color: '#fecaca' }}
            title="Dismiss voice error"
          >
            ✕
          </button>
        </div>
      )}

      {/* Add Task Input Bar (with Voice Mic + Optional Priority Tag Selector) */}
      <div style={{ display: 'flex', gap: '6px', marginTop: 'auto', alignItems: 'center' }}>
        <button
          type="button"
          className="outline"
          aria-label={voice.isListening ? 'Stop voice dictation' : 'Speak a task using your microphone'}
          aria-pressed={voice.isListening}
          style={{
            padding: '0.72rem',
            background: voice.isListening ? 'rgba(239, 68, 68, 0.25)' : 'transparent',
            borderColor: voice.isListening ? '#ef4444' : 'var(--primary)',
          }}
          onClick={voice.toggleListening}
          title={voice.isListening ? 'Stop voice dictation' : 'Dictate task with microphone'}
        >
          {voice.isListening ? '🛑' : '🎤'}
        </button>

        <button
          type="button"
          className="outline"
          aria-label={`New task priority: ${activeNewPriMeta ? activeNewPriMeta.label : 'Normal'}. Click to cycle.`}
          onClick={() => setNewTaskPriority(prev => cycleTaskPriority(prev))}
          style={{
            padding: '0.72rem 0.65rem',
            fontSize: '0.82rem',
            borderColor: activeNewPriMeta ? activeNewPriMeta.border : 'rgba(255,255,255,0.2)',
            background: activeNewPriMeta ? activeNewPriMeta.bg : 'rgba(255,255,255,0.04)',
            color: activeNewPriMeta ? activeNewPriMeta.color : '#cbd5e1',
          }}
          title="Set priority tag for new task (High / Med / Low)"
        >
          {activeNewPriMeta ? activeNewPriMeta.dot : '🏷️'}
        </button>

        <input
          ref={taskInputRef}
          type="text"
          className="input-field"
          aria-label="New task description"
          placeholder="Add a new task (+1,000 Power)..."
          style={{ flex: 1, padding: '0.75rem' }}
          value={newTaskText}
          onChange={e => voice.syncManualInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && voice.submitManualTask()}
        />

        <button
          type="button"
          aria-label="Add task"
          style={{ padding: '0.75rem 1.15rem' }}
          onClick={voice.submitManualTask}
        >
          +
        </button>
      </div>
    </>
  );
};

export default React.memo(TaskWorkspace);
