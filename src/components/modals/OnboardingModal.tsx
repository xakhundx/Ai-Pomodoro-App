import React, { useMemo, useState } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { AppTheme, PRESET_THEMES, ThemeCategory } from '../../themes/themeEngine';
import type { UserProfile } from '../../types/app';

interface OnboardingModalProps {
  open: boolean;
  userProfile: UserProfile | null;
  nicknameInput: string;
  setNicknameInput: (val: string) => void;
  syncPinInput: string;
  setSyncPinInput: (val: string) => void;
  onboardingBonusChoice: string;
  setOnboardingBonusChoice: (id: string) => void;
  setThemePromptInput: (val: string) => void;
  onboardingError: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onQuickGuestStart: () => void;
}

const WELCOME_CATEGORIES: { id: 'all' | ThemeCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'anime', label: 'Anime' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'music', label: 'Music' },
  { id: 'tv_cinema', label: 'TV & Film' },
  { id: 'sports_lifestyle', label: 'Sports & Gym' },
];

const CATEGORY_LABELS: Record<ThemeCategory, string> = {
  anime: 'Anime World',
  music: 'Music World',
  gaming: 'Gaming World',
  tv_cinema: 'TV & Cinema',
  sports_lifestyle: 'Sports & Lifestyle',
};

function cleanWorldTitle(theme: AppTheme): string {
  return theme.name
    .replace(/\s*\(Free Tier\)/i, '')
    .replace(/^AMC's\s+/i, '')
    .trim();
}

function shortWorldTitle(theme: AppTheme): string {
  const cleaned = cleanWorldTitle(theme);
  const colonIdx = cleaned.indexOf(':');
  const parenIdx = cleaned.indexOf('(');
  const cut = Math.min(
    colonIdx > 0 ? colonIdx : cleaned.length,
    parenIdx > 0 ? parenIdx : cleaned.length
  );
  return cleaned.slice(0, cut).trim();
}

const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  userProfile,
  nicknameInput,
  setNicknameInput,
  syncPinInput,
  setSyncPinInput,
  onboardingBonusChoice,
  setOnboardingBonusChoice,
  setThemePromptInput,
  onboardingError,
  onClose,
  onSubmit,
  onQuickGuestStart,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | ThemeCategory>('all');
  const [showSyncPasscode, setShowSyncPasscode] = useState(Boolean(syncPinInput));

  const starterWorlds = useMemo(() => {
    const all = Object.values(PRESET_THEMES).filter(p => p.id !== 'dragonball');
    // Put showcase flagship worlds with bespoke 4K per-persona artwork first
    const priorityOrder = [
      'bluelock',
      'juicewrld',
      'lastofus',
      'godofwar',
      'avengers',
      'f1',
      'walkingdead',
      'strangerthings',
      'gtavi',
      'minecraft',
      'gymaesthetic',
    ];
    return [...all].sort((a, b) => {
      const ia = priorityOrder.indexOf(a.id);
      const ib = priorityOrder.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });
  }, []);

  const filteredWorlds = useMemo(
    () =>
      selectedCategory === 'all'
        ? starterWorlds
        : starterWorlds.filter(w => w.category === selectedCategory),
    [starterWorlds, selectedCategory]
  );

  if (!open) return null;

  const selectedWorld =
    PRESET_THEMES[onboardingBonusChoice] || PRESET_THEMES.bluelock || PRESET_THEMES.dragonball;

  return (
    <div className="modal-backdrop">
      <div
        className="welcome-shell"
        role="dialog"
        aria-modal="true"
        aria-label="Set up Focus Arena"
      >
        {/* Left Visual Showcase Column — Live 4K World Preview */}
        <div
          className="welcome-preview"
          style={{
            backgroundImage: selectedWorld.bgImageUrl
              ? `url(${selectedWorld.bgImageUrl})`
              : selectedWorld.bgCssGradient,
          }}
        >
          <div className="welcome-preview-scrim" />

          <div className="welcome-brand-row">
            <div className="welcome-brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="8.5" stroke="#f8fafc" strokeWidth="1.8" opacity="0.92" />
                <circle cx="12" cy="12" r="3.5" fill="#f8fafc" />
                <path d="M12 2.5V5.5M12 18.5V21.5M2.5 12H5.5M18.5 12H21.5" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <div className="welcome-brand-title">Focus Arena</div>
              <div className="welcome-brand-sub">by {APP_CONFIG.OWNER_NAME}</div>
            </div>
          </div>

          <div className="welcome-preview-footer">
            <div className="welcome-selected-world">
              <div
                className="welcome-selected-orb"
                style={{
                  backgroundImage: selectedWorld.orbImageUrl
                    ? `url(${selectedWorld.orbImageUrl})`
                    : undefined,
                  backgroundColor: selectedWorld.primary,
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div className="welcome-selected-kicker">
                  {CATEGORY_LABELS[selectedWorld.category]}
                </div>
                <div className="welcome-selected-name">{cleanWorldTitle(selectedWorld)}</div>
              </div>
            </div>

            <div className="welcome-companions-row" aria-label="Included AI study companions">
              {selectedWorld.personas.map(persona => {
                const orbUrl = persona.visuals?.orbImageUrl || selectedWorld.orbImageUrl;
                return (
                  <span key={persona.id} className="welcome-companion-pill">
                    <span
                      className="welcome-companion-dot"
                      style={{
                        backgroundImage: orbUrl ? `url(${orbUrl})` : undefined,
                        backgroundColor: persona.visuals?.primary || selectedWorld.primary,
                      }}
                    />
                    {persona.characterName}
                  </span>
                );
              })}
            </div>

            <div className="welcome-highlights">
              <span className="welcome-highlight-item">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" strokeLinecap="round" />
                </svg>
                Pomodoro timer
              </span>
              <span className="welcome-highlight-item">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M9 11l3 3L22 4" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" strokeLinecap="round" />
                </svg>
                Tasks &amp; streaks
              </span>
              <span className="welcome-highlight-item">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M9 18V5l12-2v13" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                </svg>
                Focus audio &amp; Spotify
              </span>
            </div>
          </div>
        </div>

        {/* Right Setup Form Column */}
        <form className="welcome-form-col" onSubmit={onSubmit}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <h2 className="welcome-heading">Set up your workspace</h2>
              <p className="welcome-sub">
                Choose a display name and pick a world to start focusing.
              </p>
            </div>
            {userProfile && (
              <button
                type="button"
                className="studio-icon-close"
                aria-label="Close setup"
                onClick={onClose}
              >
                ✕
              </button>
            )}
          </div>

          {onboardingError && (
            <div
              role="alert"
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                padding: '0.6rem 0.85rem',
                borderRadius: '10px',
                fontSize: '0.8rem',
              }}
            >
              {onboardingError}
            </div>
          )}

          {/* Display Name */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div className="studio-label-row">
              <label htmlFor="welcome-display-name" className="studio-label">
                Display name
              </label>
              <span className="studio-helper">Shown to your AI coach</span>
            </div>
            <input
              id="welcome-display-name"
              type="text"
              autoComplete="nickname"
              className="studio-input"
              placeholder="Enter your name or handle"
              value={nicknameInput}
              onChange={e => setNicknameInput(e.target.value)}
            />
          </div>

          {/* Starter World Picker */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="studio-label-row">
              <span className="studio-label">Choose your starter world</span>
              <span className="studio-helper">Dragon Ball Super + 1 world included</span>
            </div>

            <div className="studio-cat-tabs" role="tablist" aria-label="Filter starter worlds">
              {WELCOME_CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === cat.id}
                  className={`studio-cat-tab ${selectedCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="welcome-world-grid" role="radiogroup" aria-label="Starter worlds">
              {filteredWorlds.map(preset => {
                const isSelected = onboardingBonusChoice === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`welcome-world-tile ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      setOnboardingBonusChoice(preset.id);
                      setThemePromptInput(preset.interestPrompt);
                    }}
                  >
                    <span
                      className="welcome-tile-avatar"
                      style={{
                        backgroundImage: preset.orbImageUrl
                          ? `url(${preset.orbImageUrl})`
                          : undefined,
                        backgroundColor: preset.primary,
                      }}
                    />
                    <span className="welcome-tile-meta">
                      <span className="welcome-tile-name" style={{ display: 'block' }}>
                        {shortWorldTitle(preset)}
                      </span>
                      <span className="welcome-tile-chars" style={{ display: 'block' }}>
                        {preset.personas.map(p => p.characterName.split(' ')[0]).join(' · ')}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Optional Multi-Device Passcode (Hidden by Default — Zero Sus Vibes) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <button
              type="button"
              className="studio-disclosure-btn"
              aria-expanded={showSyncPasscode}
              onClick={() => setShowSyncPasscode(prev => !prev)}
            >
              <span>{showSyncPasscode ? '▾' : '▸'}</span>
              <span>Optional: sync progress across devices</span>
            </button>

            {showSyncPasscode && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', paddingTop: '2px' }}>
                <input
                  id="welcome-sync-passcode"
                  type="password"
                  inputMode="numeric"
                  maxLength={12}
                  aria-label="Optional cross-device sync passcode"
                  className="studio-input"
                  placeholder="Optional 4-digit passcode (e.g., 4829)"
                  value={syncPinInput}
                  onChange={e => setSyncPinInput(e.target.value)}
                />
                <span className="studio-helper">
                  Use the same name and passcode on your phone or laptop to carry over tasks and streaks.
                </span>
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: 'auto', paddingTop: '4px' }}>
            <button type="submit" className="studio-btn-primary">
              <span>Enter {shortWorldTitle(selectedWorld)}</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="studio-btn-ghost" onClick={onQuickGuestStart}>
              Continue as guest
            </button>
          </div>

          <div className="studio-trust-foot">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>Saved locally in your browser · No email required · Switch worlds anytime</span>
          </div>
        </form>
      </div>
    </div>
  );
};

export default React.memo(OnboardingModal);
