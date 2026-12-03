import React, { useEffect, useMemo, useState } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import {
  AppTheme,
  PRESET_THEMES,
  THEME_CATEGORIES,
  ThemeCategory,
} from '../../themes/themeEngine';

interface ThemeModalProps {
  open: boolean;
  onClose: () => void;
  activeTheme: AppTheme;
  themePromptInput: string;
  setThemePromptInput: (val: string) => void;
  isProMember: boolean;
  isOwner: boolean;
  claimedBonusThemeId: string | null;
  isThemeUnlockedForUser: (themeId: string) => boolean;
  onGenerateTheme: (promptValue: string) => void;
  onClaimBonusWorld: (themeId: string) => void;
}

const ThemeModal: React.FC<ThemeModalProps> = ({
  open,
  onClose,
  activeTheme,
  themePromptInput,
  setThemePromptInput,
  isProMember,
  isOwner,
  claimedBonusThemeId,
  isThemeUnlockedForUser,
  onGenerateTheme,
  onClaimBonusWorld,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | ThemeCategory>('all');
  const [quickFilter, setQuickFilter] = useState('');

  // Reset search filter when modal re-opens so all 21 worlds are immediately visible
  useEffect(() => {
    if (open) {
      setQuickFilter('');
    }
  }, [open]);

  const allPresets = useMemo(() => Object.values(PRESET_THEMES), []);

  const filteredPresets = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    return allPresets.filter(preset => {
      if (selectedCategory !== 'all' && preset.category !== selectedCategory) return false;
      if (!q) return true;
      const haystack = [
        preset.name,
        preset.badge,
        preset.interestPrompt,
        ...preset.personas.map(p => `${p.characterName} ${p.label}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allPresets, selectedCategory, quickFilter]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Choose or Create a World"
        style={{ maxWidth: '600px' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>🎨 AI Theme &amp; World Generator</h2>
          <button
            type="button"
            className="outline"
            aria-label="Close World Generator"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          Type <strong>any</strong> anime, artist, TV show, game, or vibe (e.g.{' '}
          <em>Juice WRLD, Stranger Things, Minecraft, GTA 6, The Weeknd, Blue Lock</em>) to switch
          your 4K world, persona-reactive 3D orb, and AI coaches instantly!
        </p>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
            <input
              type="text"
              className="input-field"
              aria-label="Type any anime, artist, TV show, game, or vibe"
              placeholder="Try: Juice WRLD, Stranger Things, GTA 6, God of War, The Weeknd..."
              value={themePromptInput}
              style={{ width: '100%', paddingRight: themePromptInput ? '2.1rem' : undefined }}
              onChange={e => {
                setThemePromptInput(e.target.value);
                setQuickFilter(e.target.value);
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  onClose();
                  onGenerateTheme(themePromptInput);
                }
              }}
            />
            {themePromptInput && (
              <button
                type="button"
                aria-label="Clear world search"
                onClick={() => {
                  setThemePromptInput('');
                  setQuickFilter('');
                }}
                style={{
                  position: 'absolute',
                  right: '8px',
                  background: 'transparent',
                  border: 'none',
                  boxShadow: 'none',
                  padding: '2px 6px',
                  fontSize: '0.78rem',
                  color: '#94a3b8',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onGenerateTheme(themePromptInput);
            }}
          >
            ✨ Generate
          </button>
        </div>

        {/* Category Filter Pills */}
        <div
          className="theme-category-bar"
          role="tablist"
          aria-label="Filter worlds by category"
        >
          {THEME_CATEGORIES.map(cat => {
            const count =
              cat.id === 'all'
                ? allPresets.length
                : allPresets.filter(p => p.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat.id}
                className={`theme-chip ${selectedCategory === cat.id ? 'selected' : ''}`}
                style={{ fontSize: '0.73rem', padding: '0.34rem 0.72rem' }}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setQuickFilter('');
                }}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div
          style={{
            fontSize: '0.78rem',
            fontWeight: 700,
            color: '#cbd5e1',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '6px',
          }}
        >
          <span>
            Instant 4K Worlds ({filteredPresets.length}
            {filteredPresets.length !== allPresets.length ? ` of ${allPresets.length}` : ''} Pre-Built):
          </span>
          <span style={{ fontSize: '0.72rem', color: isProMember || isOwner ? '#4ade80' : '#fbbf24' }}>
            {isProMember || isOwner
              ? '💎 Pro Unlocked: All Worlds Active'
              : claimedBonusThemeId
              ? `🎁 Free: Dragon Ball + ${PRESET_THEMES[claimedBonusThemeId]?.badge || '1 Bonus'} • Pro ${APP_CONFIG.PRO_PRICE_DISPLAY}`
              : `🎁 Pick 1 Free Bonus World below! • Pro ${APP_CONFIG.PRO_PRICE_DISPLAY}`}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            maxHeight: '360px',
            overflowY: 'auto',
            paddingRight: '4px',
          }}
        >
          {filteredPresets.length === 0 ? (
            <div
              style={{
                padding: '1.2rem',
                borderRadius: '14px',
                background: 'rgba(255,255,255,0.04)',
                border: '1px dashed rgba(255,255,255,0.18)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                alignItems: 'center',
              }}
            >
              <div style={{ fontSize: '0.84rem', color: '#e2e8f0' }}>
                No preset matched &ldquo;{quickFilter}&rdquo; — press{' '}
                <strong>✨ Generate</strong> to create a custom world for it!
              </div>
              <button
                type="button"
                className="outline"
                style={{ fontSize: '0.76rem', padding: '0.4rem 0.85rem' }}
                onClick={() => {
                  setQuickFilter('');
                  setSelectedCategory('all');
                }}
              >
                Show All {allPresets.length} Worlds
              </button>
            </div>
          ) : (
            filteredPresets.map(preset => {
              const isFreeTheme = preset.id === 'dragonball';
              const isBonusTheme = claimedBonusThemeId === preset.id;
              const isLockedForUser = !isThemeUnlockedForUser(preset.id);
              const canClaimBonusHere =
                !isFreeTheme && !claimedBonusThemeId && !isProMember && !isOwner;
              const uniquePersonaOrbs = new Set(
                preset.personas.map(p => p.visuals?.orbImageUrl).filter(Boolean)
              ).size;

              return (
                <div
                  key={preset.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onClose();
                    if (canClaimBonusHere) {
                      onClaimBonusWorld(preset.id);
                    } else {
                      onGenerateTheme(preset.interestPrompt);
                    }
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onClose();
                      if (canClaimBonusHere) {
                        onClaimBonusWorld(preset.id);
                      } else {
                        onGenerateTheme(preset.interestPrompt);
                      }
                    }
                  }}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '14px',
                    background:
                      activeTheme.id === preset.id
                        ? 'rgba(255,255,255,0.12)'
                        : 'rgba(255,255,255,0.04)',
                    border:
                      activeTheme.id === preset.id
                        ? `2px solid ${preset.primary}`
                        : '1px solid rgba(255,255,255,0.1)',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    opacity: isLockedForUser ? 0.9 : 1,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '0.92rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '7px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>
                        {preset.badge} — {preset.name}
                      </span>
                      {uniquePersonaOrbs >= 2 && (
                        <span
                          style={{
                            fontSize: '0.62rem',
                            padding: '2px 6px',
                            borderRadius: '999px',
                            background: 'rgba(56,189,248,0.16)',
                            border: '1px solid rgba(56,189,248,0.45)',
                            color: '#bae6fd',
                            fontWeight: 700,
                          }}
                          title="3D Orb portrait & aura dynamically swap when you switch AI coaches!"
                        >
                          ✨ {uniquePersonaOrbs} Dynamic Orbs
                        </span>
                      )}
                      {isFreeTheme ? (
                        <span
                          style={{
                            fontSize: '0.65rem',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(34,197,94,0.2)',
                            border: '1px solid #4ade80',
                            color: '#86efac',
                            fontWeight: 800,
                          }}
                        >
                          FREE TIER
                        </span>
                      ) : isBonusTheme ? (
                        <span
                          style={{
                            fontSize: '0.65rem',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(34,197,94,0.22)',
                            border: '1px solid #4ade80',
                            color: '#bbf7d0',
                            fontWeight: 800,
                          }}
                        >
                          🎁 YOUR FREE BONUS
                        </span>
                      ) : canClaimBonusHere ? (
                        <span
                          style={{
                            fontSize: '0.65rem',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(168,85,247,0.25)',
                            border: '1px solid #c084fc',
                            color: '#e9d5ff',
                            fontWeight: 800,
                          }}
                        >
                          🎁 CLAIM 1 FREE
                        </span>
                      ) : isLockedForUser ? (
                        <span
                          style={{
                            fontSize: '0.65rem',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(251,191,36,0.2)',
                            border: '1px solid #fbbf24',
                            color: '#fde047',
                            fontWeight: 800,
                          }}
                        >
                          🔒 PRO $1.99
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: '0.65rem',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(56,189,248,0.18)',
                            border: '1px solid #38bdf8',
                            color: '#bae6fd',
                            fontWeight: 800,
                          }}
                        >
                          💎 PRO UNLOCKED
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-muted)',
                        marginTop: '3px',
                      }}
                    >
                      Coaches &amp; Aura: {preset.personas.map(p => p.characterName).join(' • ')}
                    </div>
                  </div>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: preset.orbImageUrl
                        ? `url(${preset.orbImageUrl}) center/cover`
                        : `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})`,
                      boxShadow: `0 0 12px ${preset.primary}`,
                      border: `1px solid ${preset.primary}`,
                      flexShrink: 0,
                    }}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default React.memo(ThemeModal);
