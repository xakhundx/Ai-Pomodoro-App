import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { APP_CONFIG } from '../config/appConfig';
import type { Task } from '../types/app';
import { getSubtaskProgress, PRIORITY_META } from '../utils/taskHelpers';
import { playSound } from '../utils/soundEffects';

export interface PomodoroTimerHandle {
  toggle: () => void;
  pause: () => void;
  getTimeLeft: () => number;
  isEditing: () => boolean;
  closeEdit: () => void;
}

interface PomodoroTimerProps {
  compact: boolean;
  mode: 'Work' | 'Break';
  isRunning: boolean;
  workDuration: number;
  workSecondsExtra: number;
  breakDuration: number;
  autoStartNext: boolean;
  activeThemeName: string;
  activeTask: Task | null;
  topIncompleteTask: Task | null;
  isTasksPrivate: boolean;
  onModeChange: (nextMode: 'Work' | 'Break') => void;
  onRunningChange: (running: boolean) => void;
  onWorkDurationChange: (mins: number) => void;
  onWorkSecondsChange: (secs: number) => void;
  onBreakDurationChange: (mins: number) => void;
  onAutoStartChange: (enabled: boolean) => void;
  onSessionComplete: (completedMode: 'Work' | 'Break', completedMinutes: number) => void;
  onRequestCompactExit: () => void;
  onPinTask: (taskId: string | null) => void;
  onCompleteActiveTask: (task: Task) => void;
  onOpenShortcuts: () => void;
}

const PomodoroTimer = forwardRef<PomodoroTimerHandle, PomodoroTimerProps>(
  function PomodoroTimer(
    {
      compact,
      mode,
      isRunning,
      workDuration,
      workSecondsExtra,
      breakDuration,
      autoStartNext,
      activeThemeName,
      activeTask,
      topIncompleteTask,
      isTasksPrivate,
      onModeChange,
      onRunningChange,
      onWorkDurationChange,
      onWorkSecondsChange,
      onBreakDurationChange,
      onAutoStartChange,
      onSessionComplete,
      onRequestCompactExit,
      onPinTask,
      onCompleteActiveTask,
      onOpenShortcuts,
    },
    ref
  ) {
    // Isolated per-second countdown state — ticking NEVER re-renders App, 3D Canvas, Chat, or Task List!
    const [timeLeft, setTimeLeft] = useState<number>(() =>
      Math.max(1, workDuration * 60 + workSecondsExtra)
    );
    const [isEditingTimer, setIsEditingTimer] = useState(false);
    const [editMinsInput, setEditMinsInput] = useState(String(workDuration));
    const [editSecsInput, setEditSecsInput] = useState(String(workSecondsExtra));

    const timeLeftRef = useRef(timeLeft);
    useEffect(() => {
      timeLeftRef.current = timeLeft;
    }, [timeLeft]);

    const targetEndTimeRef = useRef<number | null>(null);

    // Keep latest props in a ref so the drift-free interval never reads stale values
    const latestPropsRef = useRef({
      mode,
      isRunning,
      workDuration,
      workSecondsExtra,
      breakDuration,
      autoStartNext,
      onModeChange,
      onRunningChange,
      onSessionComplete,
    });
    latestPropsRef.current = {
      mode,
      isRunning,
      workDuration,
      workSecondsExtra,
      breakDuration,
      autoStartNext,
      onModeChange,
      onRunningChange,
      onSessionComplete,
    };

    // Sync timeLeft ONLY when the active mode's own duration changes externally (e.g. cloud sync)
    // and NOT when the user explicitly edited the clock inline or edited the inactive mode's duration.
    const prevDurationsRef = useRef({ workDuration, workSecondsExtra, breakDuration });
    const skipNextDurationSyncRef = useRef(false);
    useEffect(() => {
      const prev = prevDurationsRef.current;
      const workChanged =
        prev.workDuration !== workDuration || prev.workSecondsExtra !== workSecondsExtra;
      const breakChanged = prev.breakDuration !== breakDuration;
      prevDurationsRef.current = { workDuration, workSecondsExtra, breakDuration };

      if (skipNextDurationSyncRef.current) {
        skipNextDurationSyncRef.current = false;
        return;
      }

      if (!isRunning && !isEditingTimer) {
        if (mode === 'Work' && workChanged) {
          const next = Math.max(1, workDuration * 60 + workSecondsExtra);
          setTimeLeft(next);
          timeLeftRef.current = next;
        } else if (mode === 'Break' && breakChanged) {
          const next = Math.max(1, breakDuration * 60);
          setTimeLeft(next);
          timeLeftRef.current = next;
        }
      }
    }, [workDuration, workSecondsExtra, breakDuration, isRunning, isEditingTimer, mode]);

    // Dynamic Browser Tab Title (kept local so ticking only touches this component)
    useEffect(() => {
      const m = Math.floor(timeLeft / 60)
        .toString()
        .padStart(2, '0');
      const s = (timeLeft % 60).toString().padStart(2, '0');
      document.title = isRunning
        ? `(${m}:${s}) ${mode} - ${activeThemeName}`
        : `Focus Arena by ${APP_CONFIG.OWNER_NAME}`;
    }, [timeLeft, isRunning, mode, activeThemeName]);

    // Drift-Free Timestamp Countdown & Exact Single-Fire Completion Handler
    useEffect(() => {
      if (!isRunning) {
        targetEndTimeRef.current = null;
        return;
      }

      if (targetEndTimeRef.current === null && timeLeftRef.current > 0) {
        targetEndTimeRef.current = Date.now() + timeLeftRef.current * 1000;
      }

      const syncRemaining = () => {
        if (targetEndTimeRef.current === null) return;
        const remaining = Math.max(0, Math.ceil((targetEndTimeRef.current - Date.now()) / 1000));

        if (remaining > 0) {
          setTimeLeft(prev => (prev !== remaining ? remaining : prev));
          return;
        }

        // Exact 00:00 reached — clear target synchronously so completion can NEVER double-fire
        targetEndTimeRef.current = null;
        playSound('achievement');

        const p = latestPropsRef.current;
        const completedMins =
          p.mode === 'Work'
            ? Math.max(1, Math.round((p.workDuration * 60 + p.workSecondsExtra) / 60))
            : Math.max(1, p.breakDuration);

        p.onSessionComplete(p.mode, completedMins);

        const nextMode: 'Work' | 'Break' = p.mode === 'Work' ? 'Break' : 'Work';
        const nextSecs =
          nextMode === 'Break'
            ? Math.max(1, p.breakDuration * 60)
            : Math.max(1, p.workDuration * 60 + p.workSecondsExtra);

        p.onModeChange(nextMode);
        setTimeLeft(nextSecs);
        timeLeftRef.current = nextSecs;

        if (p.autoStartNext) {
          targetEndTimeRef.current = Date.now() + nextSecs * 1000;
        } else {
          p.onRunningChange(false);
        }
      };

      const interval = window.setInterval(syncRemaining, 250);
      const onVisChange = () => {
        if (document.visibilityState === 'visible') syncRemaining();
      };
      document.addEventListener('visibilitychange', onVisChange);

      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', onVisChange);
      };
    }, [isRunning]);

    const toggleTimer = () => {
      const p = latestPropsRef.current;
      if (!p.isRunning) {
        setIsEditingTimer(false);
        playSound('hum');
        const currentSecs = Math.max(1, timeLeftRef.current);
        targetEndTimeRef.current = Date.now() + currentSecs * 1000;
        if ('Notification' in window && Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
        p.onRunningChange(true);
      } else {
        targetEndTimeRef.current = null;
        p.onRunningChange(false);
      }
    };

    const pauseTimer = () => {
      targetEndTimeRef.current = null;
      latestPropsRef.current.onRunningChange(false);
    };

    useImperativeHandle(ref, () => ({
      toggle: toggleTimer,
      pause: pauseTimer,
      getTimeLeft: () => timeLeftRef.current,
      isEditing: () => isEditingTimer,
      closeEdit: () => setIsEditingTimer(false),
    }));

    const switchMode = (newMode: 'Work' | 'Break') => {
      targetEndTimeRef.current = null;
      onRunningChange(false);
      setIsEditingTimer(false);
      onModeChange(newMode);
      const nextSecs =
        newMode === 'Work'
          ? Math.max(1, workDuration * 60 + workSecondsExtra)
          : Math.max(1, breakDuration * 60);
      setTimeLeft(nextSecs);
      timeLeftRef.current = nextSecs;
    };

    const handleTimerClick = () => {
      if (isRunning) return;
      setIsEditingTimer(true);
      setEditMinsInput(Math.floor(timeLeft / 60).toString());
      setEditSecsInput((timeLeft % 60).toString());
    };

    const handleTimerSubmit = () => {
      setIsEditingTimer(false);
      const parsedMins = Math.max(0, parseInt(editMinsInput, 10) || 0);
      const parsedSecs = Math.max(0, Math.min(59, parseInt(editSecsInput, 10) || 0));
      const totalSecs = Math.max(1, parsedMins * 60 + parsedSecs);
      setTimeLeft(totalSecs);
      timeLeftRef.current = totalSecs;
      if (mode === 'Work') {
        const nextMins = Math.floor(totalSecs / 60);
        const nextSecs = totalSecs % 60;
        if (nextMins !== workDuration || nextSecs !== workSecondsExtra) {
          skipNextDurationSyncRef.current = true;
        }
        onWorkDurationChange(nextMins);
        onWorkSecondsChange(nextSecs);
      } else if (totalSecs >= 60) {
        const nextBreak = Math.floor(totalSecs / 60);
        if (nextBreak !== breakDuration) {
          skipNextDurationSyncRef.current = true;
        }
        onBreakDurationChange(nextBreak);
      }
    };

    const handleQuickTimerSet = (mins: number, secs: number) => {
      targetEndTimeRef.current = null;
      onRunningChange(false);
      setIsEditingTimer(false);
      const total = Math.max(1, mins * 60 + secs);
      setTimeLeft(total);
      timeLeftRef.current = total;
      if (mode === 'Work') {
        if (mins !== workDuration || secs !== workSecondsExtra) {
          skipNextDurationSyncRef.current = true;
        }
        onWorkDurationChange(mins);
        onWorkSecondsChange(secs);
      }
    };

    const handleWorkMinChange = (val: number) => {
      const cleanMin = Math.max(0, val);
      onWorkDurationChange(cleanMin);
      if (!isRunning && mode === 'Work') {
        const total = Math.max(1, cleanMin * 60 + workSecondsExtra);
        setTimeLeft(total);
        timeLeftRef.current = total;
      }
    };

    const handleWorkSecChange = (val: number) => {
      const cleanSec = Math.max(0, Math.min(59, val));
      onWorkSecondsChange(cleanSec);
      if (!isRunning && mode === 'Work') {
        const total = Math.max(1, workDuration * 60 + cleanSec);
        setTimeLeft(total);
        timeLeftRef.current = total;
      }
    };

    const handleBreakChange = (val: number) => {
      const cleanBreak = Math.max(1, val);
      onBreakDurationChange(cleanBreak);
      if (!isRunning && mode === 'Break') {
        const total = cleanBreak * 60;
        setTimeLeft(total);
        timeLeftRef.current = total;
      }
    };

    const handleApplyPomodoroPreset = (wMins: number, bMins: number) => {
      targetEndTimeRef.current = null;
      onRunningChange(false);
      setIsEditingTimer(false);
      onWorkDurationChange(wMins);
      onWorkSecondsChange(0);
      onBreakDurationChange(bMins);
      onModeChange('Work');
      const total = wMins * 60;
      setTimeLeft(total);
      timeLeftRef.current = total;
    };

    const mins = Math.floor(timeLeft / 60)
      .toString()
      .padStart(2, '0');
    const secs = (timeLeft % 60).toString().padStart(2, '0');

    // Shared Pinned Active Task Strip (renders cleanly under BOTH full & expanded timer!)
    const renderActiveTaskBanner = () => {
      if (activeTask && !activeTask.completed) {
        const subProgress = getSubtaskProgress(activeTask);
        const priMeta = activeTask.priority ? PRIORITY_META[activeTask.priority] : null;
        const pomos = activeTask.pomodorosCompleted || 0;

        return (
          <div
            className={`active-task-banner ${isTasksPrivate ? 'tasks-privacy-active' : ''}`}
            role="region"
            aria-label="Pinned active focus task"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
              <span style={{ fontSize: '0.95rem', flexShrink: 0 }} aria-hidden="true">
                🎯
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    flexWrap: 'wrap',
                    marginBottom: '2px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.7px',
                      color: 'var(--accent)',
                    }}
                  >
                    Active Focus
                  </span>
                  {priMeta && (
                    <span
                      style={{
                        fontSize: '0.64rem',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: '999px',
                        color: priMeta.color,
                        background: priMeta.bg,
                        border: `1px solid ${priMeta.border}`,
                      }}
                    >
                      {priMeta.dot} {priMeta.shortLabel}
                    </span>
                  )}
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: '#fde047',
                      background: 'rgba(250, 204, 21, 0.14)',
                      border: '1px solid rgba(250, 204, 21, 0.35)',
                      borderRadius: '999px',
                      padding: '1px 6px',
                    }}
                    title="Focus rounds completed on this task"
                  >
                    🍅 {pomos} {pomos === 1 ? 'round' : 'rounds'}
                  </span>
                  {subProgress.total > 0 && (
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        color: '#bae6fd',
                      }}
                    >
                      ☑ {subProgress.completed}/{subProgress.total}
                    </span>
                  )}
                </div>
                <div
                  className="task-privacy-text"
                  style={{
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: '#ffffff',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={isTasksPrivate ? 'Task hidden in Privacy mode' : activeTask.text}
                >
                  {activeTask.text}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
              <button
                type="button"
                className="task-action-btn"
                style={{
                  borderColor: 'rgba(74, 222, 128, 0.55)',
                  background: 'rgba(34, 197, 94, 0.18)',
                  color: '#bbf7d0',
                  fontWeight: 700,
                }}
                onClick={() => onCompleteActiveTask(activeTask)}
                title="Mark active focus task complete (+1,000 Power)"
                aria-label="Mark active focus task complete"
              >
                ✓ Done
              </button>
              <button
                type="button"
                className="task-action-btn"
                onClick={() => onPinTask(null)}
                title="Unpin active task"
                aria-label="Unpin active task"
              >
                ✕
              </button>
            </div>
          </div>
        );
      }

      if (topIncompleteTask) {
        return (
          <div className="active-task-empty-hint">
            <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              🎯 Pin a task to track Focus rounds on it
            </span>
            <button
              type="button"
              className="task-action-btn"
              style={{
                borderColor: 'rgba(56, 189, 248, 0.45)',
                color: '#bae6fd',
                fontWeight: 700,
              }}
              onClick={() => onPinTask(topIncompleteTask.id)}
              title="Pin your top task to the timer"
            >
              📌 Pin #1
            </button>
          </div>
        );
      }

      return null;
    };

    if (compact) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div
            className="expanded-timer-strip"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '0.65rem 0.9rem',
              borderRadius: '16px',
              background: 'rgba(0, 0, 0, 0.28)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '1px',
                  color: 'var(--accent)',
                }}
              >
                {mode}
              </span>
              <button
                type="button"
                className="footer-link-btn"
                onClick={() => {
                  if (isRunning) return;
                  onRequestCompactExit();
                  handleTimerClick();
                }}
                title="Click to edit timer minutes and seconds"
                style={{
                  fontSize: '1.85rem',
                  fontWeight: 900,
                  fontFamily: 'monospace',
                  color: '#ffffff',
                  textShadow: '0 0 18px var(--primary-glow)',
                  textDecoration: 'none',
                  padding: 0,
                }}
              >
                {mins}:{secs}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { label: '25/5', w: 25, b: 5 },
                { label: '50/10', w: 50, b: 10 },
                { label: '90/20', w: 90, b: 20 },
              ].map(p => (
                <button
                  key={p.label}
                  type="button"
                  className={`theme-chip ${
                    workDuration === p.w && breakDuration === p.b && workSecondsExtra === 0
                      ? 'selected'
                      : ''
                  }`}
                  style={{ fontSize: '0.7rem', padding: '0.24rem 0.55rem' }}
                  onClick={() => handleApplyPomodoroPreset(p.w, p.b)}
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                style={{ padding: '0.45rem 1rem', fontSize: '0.82rem' }}
                onClick={toggleTimer}
              >
                {isRunning ? 'Pause' : 'Start Focus'}
              </button>
              <button
                type="button"
                className="outline"
                style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem' }}
                onClick={() => switchMode(mode === 'Work' ? 'Break' : 'Work')}
              >
                {mode === 'Work' ? 'Break' : 'Work'}
              </button>
            </div>
          </div>
          {renderActiveTaskBanner()}
        </div>
      );
    }

    return (
      <>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '6px',
          }}
        >
          <h2>{mode} Time</h2>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                background: 'rgba(0,0,0,0.3)',
                padding: '4px 7px',
                borderRadius: '6px',
              }}
              title="Set Work Minutes and Seconds"
            >
              <input
                type="number"
                aria-label="Work minutes"
                min="0"
                value={workDuration}
                onChange={e => handleWorkMinChange(parseInt(e.target.value, 10) || 0)}
                style={{
                  width: '32px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--glass-border)',
                  color: 'white',
                  textAlign: 'center',
                  fontSize: '0.8rem',
                }}
                disabled={isRunning}
              />
              <span style={{ fontSize: '0.68rem', color: 'var(--accent)', fontWeight: 700 }}>
                min
              </span>
              <input
                type="number"
                aria-label="Work seconds"
                min="0"
                max="59"
                value={workSecondsExtra}
                onChange={e => handleWorkSecChange(parseInt(e.target.value, 10) || 0)}
                style={{
                  width: '30px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--glass-border)',
                  color: 'white',
                  textAlign: 'center',
                  fontSize: '0.8rem',
                }}
                disabled={isRunning}
              />
              <span style={{ fontSize: '0.68rem', color: 'var(--accent)', fontWeight: 700 }}>
                sec
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                background: 'rgba(0,0,0,0.3)',
                padding: '4px 7px',
                borderRadius: '6px',
              }}
              title="Set Break Minutes"
            >
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Brk</span>
              <input
                type="number"
                aria-label="Break minutes"
                min="1"
                value={breakDuration}
                onChange={e => handleBreakChange(parseInt(e.target.value, 10) || 1)}
                style={{
                  width: '28px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--glass-border)',
                  color: 'white',
                  textAlign: 'center',
                  fontSize: '0.8rem',
                }}
                disabled={isRunning}
              />
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>m</span>
            </div>
          </div>
        </div>

        {isEditingTimer ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(0,0,0,0.28)',
              padding: '12px',
              borderRadius: '14px',
              border: '1px solid var(--primary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <input
                  type="number"
                  aria-label="Edit timer minutes"
                  min="0"
                  value={editMinsInput}
                  onChange={e => setEditMinsInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleTimerSubmit()}
                  autoFocus
                  style={{
                    fontSize: '2.4rem',
                    fontWeight: 800,
                    textAlign: 'center',
                    fontFamily: 'monospace',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '8px',
                    color: 'white',
                    width: '85px',
                  }}
                />
                <span
                  style={{
                    fontSize: '0.68rem',
                    color: 'var(--accent)',
                    fontWeight: 700,
                    marginTop: '3px',
                  }}
                >
                  MINUTES
                </span>
              </div>
              <span style={{ fontSize: '2.2rem', fontWeight: 800 }}>:</span>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <input
                  type="number"
                  aria-label="Edit timer seconds"
                  min="0"
                  max="59"
                  value={editSecsInput}
                  onChange={e => setEditSecsInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleTimerSubmit()}
                  style={{
                    fontSize: '2.4rem',
                    fontWeight: 800,
                    textAlign: 'center',
                    fontFamily: 'monospace',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '8px',
                    color: 'white',
                    width: '85px',
                  }}
                />
                <span
                  style={{
                    fontSize: '0.68rem',
                    color: 'var(--accent)',
                    fontWeight: 700,
                    marginTop: '3px',
                  }}
                >
                  SECONDS
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="theme-chip"
                style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
                onClick={() => handleQuickTimerSet(0, 5)}
              >
                ⚡ 5 sec
              </button>
              <button
                type="button"
                className="theme-chip"
                style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
                onClick={() => handleQuickTimerSet(1, 0)}
              >
                1 min
              </button>
              <button
                type="button"
                className="theme-chip"
                style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
                onClick={() => handleQuickTimerSet(25, 0)}
              >
                25 min
              </button>
              <button
                type="button"
                style={{ padding: '0.3rem 0.85rem', fontSize: '0.76rem' }}
                onClick={handleTimerSubmit}
              >
                ✓ Set Timer
              </button>
            </div>
          </div>
        ) : (
          <div
            role={isRunning ? undefined : 'button'}
            tabIndex={isRunning ? undefined : 0}
            aria-label={isRunning ? undefined : `Timer ${mins} minutes ${secs} seconds. Press Enter to edit.`}
            onClick={handleTimerClick}
            onKeyDown={e => {
              if (!isRunning && e.key === 'Enter') {
                e.preventDefault();
                handleTimerClick();
              }
            }}
            style={{
              textAlign: 'center',
              cursor: isRunning ? 'default' : 'pointer',
              borderRadius: '12px',
            }}
            title={isRunning ? '' : 'Click to edit Minutes & Seconds (e.g. 5 sec)'}
          >
            <div
              style={{
                fontSize: '4.4rem',
                fontWeight: 800,
                margin: 0,
                fontFamily: 'monospace',
                textShadow: '0 0 30px var(--primary-glow)',
                color: 'white',
                letterSpacing: '-2px',
                lineHeight: 1,
              }}
            >
              {mins}:{secs}
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '3.2rem',
                fontSize: '0.65rem',
                fontWeight: 700,
                color: 'var(--text-muted)',
                letterSpacing: '1.5px',
                marginTop: '4px',
              }}
            >
              <span>MINUTES</span>
              <span>SECONDS</span>
            </div>
          </div>
        )}

        {/* Pinned Active Task right beneath the timer */}
        {renderActiveTaskBanner()}

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
          <button type="button" style={{ flex: 1 }} onClick={toggleTimer}>
            {isRunning ? 'Pause' : 'Start Focus'}
          </button>
          <button
            type="button"
            className="outline"
            onClick={() => switchMode(mode === 'Work' ? 'Break' : 'Work')}
          >
            {mode === 'Work' ? 'Break' : 'Work'}
          </button>
        </div>

        {/* 1-Click Pomodoro Presets & Auto-Start Toggle */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
            {[
              { label: '25/5', w: 25, b: 5 },
              { label: '50/10', w: 50, b: 10 },
              { label: '90/20', w: 90, b: 20 },
            ].map(p => (
              <button
                key={p.label}
                type="button"
                className={`theme-chip ${
                  workDuration === p.w && breakDuration === p.b && workSecondsExtra === 0
                    ? 'selected'
                    : ''
                }`}
                style={{ fontSize: '0.68rem', padding: '0.2rem 0.55rem' }}
                onClick={() => handleApplyPomodoroPreset(p.w, p.b)}
                title={`Set ${p.w} min Focus / ${p.b} min Break`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '0.7rem',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              userSelect: 'none',
            }}
            title="Automatically start the next Work/Break round when timer hits 00:00"
          >
            <input
              type="checkbox"
              checked={autoStartNext}
              onChange={e => onAutoStartChange(e.target.checked)}
              style={{ accentColor: 'var(--primary)' }}
            />
            Auto-next
          </label>
        </div>

        {/* Subtle Desktop Keyboard Shortcuts Hint */}
        <div className="timer-shortcut-hint">
          <span>
            <kbd>Space</kbd> Start/Pause • <kbd>P</kbd> Privacy • <kbd>E</kbd> Expand
          </span>
          <button
            type="button"
            className="footer-link-btn"
            style={{ fontSize: '0.68rem', color: 'var(--accent)' }}
            onClick={onOpenShortcuts}
            aria-label="Open keyboard shortcuts guide"
          >
            ? Help
          </button>
        </div>

        <div style={{ height: '1px', background: 'var(--glass-border)', margin: '0.1rem 0' }} />
      </>
    );
  }
);

export default React.memo(PomodoroTimer);
