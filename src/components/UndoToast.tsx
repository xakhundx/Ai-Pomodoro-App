import React from 'react';
import type { UndoTaskPayload } from '../types/app';

interface UndoToastProps {
  undoPayload: UndoTaskPayload | null;
  pendingCount?: number;
  onUndo: () => void;
  onDismiss: () => void;
}

const UndoToast: React.FC<UndoToastProps> = ({
  undoPayload,
  pendingCount = 0,
  onUndo,
  onDismiss,
}) => {
  if (!undoPayload) return null;

  return (
    <div
      key={undoPayload.id}
      className="undo-toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="undo-toast-row">
        <span className="undo-toast-label">
          🗑️ {undoPayload.label}
          {pendingCount > 1 ? ` (${pendingCount} actions)` : ''}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            className="undo-toast-btn"
            onClick={onUndo}
            aria-label="Undo deleting task"
          >
            ↩ Undo
          </button>
          <button
            type="button"
            className="task-action-btn"
            onClick={onDismiss}
            aria-label="Dismiss undo notification"
          >
            ✕
          </button>
        </div>
      </div>
      <div className="undo-toast-track" aria-hidden="true">
        <div className="undo-toast-bar" />
      </div>
    </div>
  );
};

export default React.memo(UndoToast);
