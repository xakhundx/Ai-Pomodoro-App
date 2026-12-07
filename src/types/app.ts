export type TaskPriority = 'high' | 'medium' | 'low';

export interface Subtask {
  id: string;
  text: string;
  completed: boolean;
}

export interface Task {
  id: string;
  text: string;
  completed: boolean;
  priority?: TaskPriority;
  subtasks?: Subtask[];
  pomodorosCompleted?: number;
}

export interface ChatTurn {
  id: string;
  sender: 'user' | 'ai';
  author: string;
  text: string;
  timestamp: string;
}

export interface UserProfile {
  nickname: string;
  gmail: string; // Optional — no longer required!
  visitorId?: string;
  isGuest?: boolean;
  syncPin?: string;
  accountKey?: string;
  claimedBonusThemeId?: string | null;
  interestPrompt: string;
  joinedAt: string;
  lastActive: string;
}

export interface FocusDayLog {
  date: string; // YYYY-MM-DD
  minutes: number;
  sessions: number;
  tasksCompleted: number;
}

export interface FocusMetrics {
  todayMinutes: number;
  todaySessions: number;
  totalMinutes: number;
  totalSessions: number;
  totalTasksDone: number;
  streak: number;
  last7Days: { label: string; date: string; minutes: number }[];
}

export interface AdminNotification {
  id: string;
  type: 'feedback' | 'survey' | 'new_user';
  nickname: string;
  gmail: string;
  isGuest?: boolean;
  rating?: number;
  favoriteTheme?: string;
  featureRequest?: string;
  activeTheme?: string;
  sourceHost?: string;
  message: string;
  createdAt: string;
  createdAtIso?: string;
  read: boolean;
  syncedFromCloud?: boolean;
  deliveryStatus?: 'delivered' | 'local_only' | 'needs_activation';
}

export interface MusicPreset {
  id: string;
  label: string;
  embedUrl: string;
  streamUrl: string;
  platform: 'Spotify' | 'Apple Music';
}

export interface UndoTaskPayload {
  id: string;
  kind: 'delete' | 'clear_all';
  label: string;
  deletedTask?: Task;
  originalIndex?: number;
  wasPinned?: boolean;
  clearedTasks?: Task[];
  previousActiveTaskId: string | null;
  expiresAt: number;
}

export type GlobalShortcutAction =
  | 'escape'
  | 'toggle_timer'
  | 'toggle_privacy'
  | 'toggle_expand'
  | 'toggle_shortcuts_help'
  | null;
