import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSubtaskItem,
  cycleTaskPriority,
  deleteSubtaskItem,
  getSubtaskProgress,
  incrementTaskPomodoros,
  isInteractiveControlTarget,
  isTypingTarget,
  matchGlobalShortcut,
  normalizeTasks,
  reorderTasks,
  resolveValidActiveTaskId,
  setTaskPriority,
  sortTasksByPriority,
  toggleSubtaskItem,
  updateSubtaskText,
} from '../src/utils/taskHelpers.ts';

test('normalizeTasks: migrates legacy tasks and filters invalid entries safely', () => {
  const raw = [
    { id: '1', text: 'Legacy task', completed: false },
    { id: '2', text: '   ', completed: false }, // dropped
    null,
    {
      id: '3',
      text: 'Rich task',
      completed: true,
      priority: 'high',
      pomodorosCompleted: 2.7,
      subtasks: [
        { id: 's1', text: 'Sub A', completed: true },
        { id: 's2', text: '', completed: false }, // dropped
      ],
    },
    { id: '4', text: 'Bad priority', completed: false, priority: 'urgent', pomodorosCompleted: -3 },
  ];

  const normalized = normalizeTasks(raw);
  assert.equal(normalized.length, 3);
  assert.deepEqual(normalized[0], { id: '1', text: 'Legacy task', completed: false });
  assert.equal(normalized[1].priority, 'high');
  assert.equal(normalized[1].pomodorosCompleted, 2);
  assert.equal(normalized[1].subtasks.length, 1);
  assert.equal(normalized[2].priority, undefined);
  assert.equal(normalized[2].pomodorosCompleted, undefined);
});

test('reorderTasks: moves items forward, backward, and handles out-of-bounds safely', () => {
  const tasks = [
    { id: 'a', text: 'A', completed: false },
    { id: 'b', text: 'B', completed: false },
    { id: 'c', text: 'C', completed: false },
  ];

  const movedDown = reorderTasks(tasks, 0, 2);
  assert.deepEqual(
    movedDown.map(t => t.id),
    ['b', 'c', 'a']
  );
  // Original array must not be mutated
  assert.deepEqual(
    tasks.map(t => t.id),
    ['a', 'b', 'c']
  );

  const movedUp = reorderTasks(tasks, 2, 0);
  assert.deepEqual(
    movedUp.map(t => t.id),
    ['c', 'a', 'b']
  );

  // Boundary / invalid indices return same reference unchanged
  assert.equal(reorderTasks(tasks, -1, 1), tasks);
  assert.equal(reorderTasks(tasks, 0, 5), tasks);
  assert.equal(reorderTasks(tasks, 1, 1), tasks);
});

test('priority cycling, updating, and sorting', () => {
  assert.equal(cycleTaskPriority(undefined), 'high');
  assert.equal(cycleTaskPriority('high'), 'medium');
  assert.equal(cycleTaskPriority('medium'), 'low');
  assert.equal(cycleTaskPriority('low'), undefined);

  const base = [
    { id: '1', text: 'Done High', completed: true, priority: 'high' },
    { id: '2', text: 'Normal', completed: false },
    { id: '3', text: 'Low', completed: false, priority: 'low' },
    { id: '4', text: 'High', completed: false, priority: 'high' },
    { id: '5', text: 'Med', completed: false, priority: 'medium' },
  ];

  const sorted = sortTasksByPriority(base);
  assert.deepEqual(
    sorted.map(t => t.id),
    ['4', '5', '3', '2', '1']
  );

  const cleared = setTaskPriority(base, '4', undefined);
  assert.equal('priority' in cleared.find(t => t.id === '4'), false);
});

test('subtasks CRUD and progress calculation', () => {
  let tasks = [{ id: 't1', text: 'Build feature', completed: false }];

  // Empty/whitespace subtask is ignored
  tasks = addSubtaskItem(tasks, 't1', '   ');
  assert.equal(tasks[0].subtasks, undefined);

  tasks = addSubtaskItem(tasks, 't1', 'Design API');
  tasks = addSubtaskItem(tasks, 't1', 'Write unit tests');
  assert.equal(tasks[0].subtasks.length, 2);
  assert.deepEqual(getSubtaskProgress(tasks[0]), { completed: 0, total: 2 });

  const firstSubId = tasks[0].subtasks[0].id;
  tasks = toggleSubtaskItem(tasks, 't1', firstSubId);
  assert.deepEqual(getSubtaskProgress(tasks[0]), { completed: 1, total: 2 });

  tasks = updateSubtaskText(tasks, 't1', firstSubId, 'Design /api/coach');
  assert.equal(tasks[0].subtasks[0].text, 'Design /api/coach');

  tasks = deleteSubtaskItem(tasks, 't1', firstSubId);
  assert.equal(tasks[0].subtasks.length, 1);

  const secondSubId = tasks[0].subtasks[0].id;
  tasks = deleteSubtaskItem(tasks, 't1', secondSubId);
  assert.equal(tasks[0].subtasks, undefined);
  assert.deepEqual(getSubtaskProgress(tasks[0]), { completed: 0, total: 0 });
});

test('active pinned task validation and Pomodoro counter increment', () => {
  let tasks = [
    { id: 't1', text: 'Study algorithms', completed: false },
    { id: 't2', text: 'Finished task', completed: true },
  ];

  assert.equal(resolveValidActiveTaskId(tasks, 't1'), 't1');
  assert.equal(resolveValidActiveTaskId(tasks, 't2'), null);
  assert.equal(resolveValidActiveTaskId(tasks, 'missing'), null);

  tasks = incrementTaskPomodoros(tasks, 't1');
  tasks = incrementTaskPomodoros(tasks, 't1');
  assert.equal(tasks[0].pomodorosCompleted, 2);
  assert.equal(tasks[1].pomodorosCompleted, undefined);
});

test('keyboard shortcuts: typing targets, interactive buttons, modifiers, overlays, and Escape', () => {
  const bodyTarget = { tagName: 'BODY' };
  const inputTarget = { tagName: 'INPUT' };
  const textareaTarget = { tagName: 'TEXTAREA' };
  const selectTarget = { tagName: 'SELECT' };
  const editableTarget = { tagName: 'DIV', isContentEditable: true };
  const buttonTarget = { tagName: 'BUTTON' };
  const roleButtonTarget = { tagName: 'DIV', getAttribute: k => (k === 'role' ? 'button' : null) };

  assert.equal(isTypingTarget(inputTarget), true);
  assert.equal(isTypingTarget(textareaTarget), true);
  assert.equal(isTypingTarget(selectTarget), true);
  assert.equal(isTypingTarget(editableTarget), true);
  assert.equal(isTypingTarget(bodyTarget), false);
  assert.equal(isInteractiveControlTarget(buttonTarget), true);
  assert.equal(isInteractiveControlTarget(roleButtonTarget), true);

  const openCtx = { hasOpenOverlay: false, isEditingTimer: false };

  // Space toggles timer ONLY on non-typing, non-button targets
  assert.equal(matchGlobalShortcut({ key: ' ', code: 'Space', target: bodyTarget }, openCtx), 'toggle_timer');
  assert.equal(matchGlobalShortcut({ key: ' ', code: 'Space', target: inputTarget }, openCtx), null);
  assert.equal(matchGlobalShortcut({ key: ' ', code: 'Space', target: textareaTarget }, openCtx), null);
  assert.equal(matchGlobalShortcut({ key: ' ', code: 'Space', target: buttonTarget }, openCtx), null);
  assert.equal(matchGlobalShortcut({ key: ' ', code: 'Space', repeat: true, target: bodyTarget }, openCtx), null);
  assert.equal(
    matchGlobalShortcut({ key: ' ', code: 'Space', target: bodyTarget }, { hasOpenOverlay: true }),
    null
  );
  assert.equal(
    matchGlobalShortcut(
      { key: ' ', code: 'Space', target: bodyTarget },
      { hasOpenOverlay: false, isEditingTimer: true }
    ),
    null
  );

  // P toggles Privacy, E toggles Expand, ? opens Shortcuts help
  assert.equal(matchGlobalShortcut({ key: 'p', target: bodyTarget }, openCtx), 'toggle_privacy');
  assert.equal(matchGlobalShortcut({ key: 'P', target: bodyTarget }, openCtx), 'toggle_privacy');
  assert.equal(matchGlobalShortcut({ key: 'p', ctrlKey: true, target: bodyTarget }, openCtx), null);
  assert.equal(matchGlobalShortcut({ key: 'p', target: inputTarget }, openCtx), null);

  assert.equal(matchGlobalShortcut({ key: 'e', target: bodyTarget }, openCtx), 'toggle_expand');
  assert.equal(matchGlobalShortcut({ key: 'E', target: bodyTarget }, openCtx), 'toggle_expand');
  assert.equal(matchGlobalShortcut({ key: 'e', metaKey: true, target: bodyTarget }, openCtx), null);
  assert.equal(matchGlobalShortcut({ key: 'e', target: textareaTarget }, openCtx), null);

  assert.equal(matchGlobalShortcut({ key: '?', target: bodyTarget }, openCtx), 'toggle_shortcuts_help');
  assert.equal(matchGlobalShortcut({ key: '?', target: inputTarget }, openCtx), null);

  // Escape ALWAYS resolves to 'escape' regardless of focus or open modal
  assert.equal(
    matchGlobalShortcut({ key: 'Escape', target: inputTarget }, { hasOpenOverlay: true }),
    'escape'
  );
});
