import React from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { AppTheme, PRESET_THEMES } from '../../themes/themeEngine';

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
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Choose or Create a World"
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
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Type <strong>any</strong> anime, show, game, or sport below to switch your 4K environment,
          3D orb, and AI personas instantly!
        </p>

        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            className="input-field"
            aria-label="Type any anime, show, game, or sport"
            placeholder="Type any interest (e.g. Blue Lock, Black Clover, The Last of Us...)"
            value={themePromptInput}
            onChange={e => setThemePromptInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                onClose();
                onGenerateTheme(themePromptInput);
              }
            }}
          />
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
          <span>Instant 4K Worlds ({Object.keys(PRESET_THEMES).length} Pre-Built):</span>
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
            maxHeight: '380px',
            overflowY: 'auto',
            paddingRight: '4px',
          }}
        >
          {Object.values(PRESET_THEMES).map(preset => {
            const isFreeTheme = preset.id === 'dragonball';
            const isBonusTheme = claimedBonusThemeId === preset.id;
            const isLockedForUser = !isThemeUnlockedForUser(preset.id);
            const canClaimBonusHere = !isFreeTheme && !claimedBonusThemeId && !isProMember && !isOwner;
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
                <div>
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: '0.94rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>
                      {preset.badge} — {preset.name}
                    </span>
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
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Orb &amp; Personas: {preset.personas.map(p => p.characterName).join(' • ')}
                  </div>
                </div>
                <div
                  style={{
                    width: '34px',
                    height: '34px',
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
          })}
        </div>
      </div>
    </div>
  );
};

export default React.memo(ThemeModal);
