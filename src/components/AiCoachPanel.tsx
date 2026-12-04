import React, { useEffect, useRef, useState } from 'react';
import type { AppTheme, PersonaOption } from '../themes/themeEngine';
import type { ChatTurn } from '../types/app';

interface AiCoachPanelProps {
  isOpen: boolean;
  isTasksExpanded: boolean;
  assistantName: string;
  onAssistantNameChange: (name: string) => void;
  activeTheme: AppTheme;
  aiPersonality: string;
  onPersonalityChange: (id: string) => void;
  currentPersona: PersonaOption;
  chatHistory: ChatTurn[];
  isTyping: boolean;
  a11yReduceMotion: boolean;
  onResetChat: () => void;
  onSendMessage: (msg: string) => void;
  onToggleLeftPanel: () => void;
}

const SHORT_NAME_OVERRIDES: Record<string, string> = {
  'Isagi Yoichi': 'Isagi',
  'Rin Itoshi': 'Rin',
  'Jinpachi Ego': 'Ego',
  'Iron Man': 'Stark',
  'Tony Stark': 'Stark',
  'Captain America': 'Cap',
  'Chief Jim Hopper': 'Hopper',
  'Steve & Dustin': 'Scoops',
  '999 Studio Flow': '999',
  'Midnight Freestyle': 'Hype',
  'Abyssal Grind': 'Grind',
  'End Speedrunner': 'Speedrun',
  'Vice City Fixer': 'Fixer',
  'Golden Era Legend': 'Golden',
  'PR Beast Mode': 'Beast',
  'Stoic Iron Monk': 'Stoic',
  'Sung Jin-Woo': 'Jin-Woo',
  'Blood-Red Igris': 'Igris',
  'Satoru Gojo': 'Gojo',
  'Ryomen Sukuna': 'Sukuna',
  'Toji Fushiguro': 'Toji',
  'Yuji Itadori': 'Yuji',
  'Tanjiro & Nezuko': 'Tanjiro',
  'Rengoku & Giyu': 'Rengoku',
  'Muzan Kibutsuji': 'Muzan',
  'Monkey D. Luffy': 'Luffy',
  'Roronoa Zoro': 'Zoro',
  'Yuno Grinberryall': 'Yuno',
  'Captain Yami': 'Yami',
  'Joel Miller': 'Joel',
  'Tommy Miller': 'Tommy',
  'Captain Levi': 'Levi',
  'Eren Yeager': 'Eren',
  'Erwin & Mikasa': 'Mikasa',
  'David Martinez': 'David',
  'Johnny Silverhand': 'Johnny',
  'Kakashi Sensei': 'Kakashi',
  'Ranni the Witch': 'Ranni',
  'General Radahn': 'Radahn',
  'Alfred Pennyworth': 'Alfred',
  'Byakuya Kuchiki': 'Byakuya',
  'Ichigo Kurosaki': 'Ichigo',
  'Sosuke Aizen': 'Aizen',
  'Grandpa Max': 'Max',
  'Ben Tennyson': 'Ben 10',
  'Gwen Tennyson': 'Gwen',
  'King of Monsters': 'Titan',
  'Monarch Lead': 'Monarch',
  'Titan Tracker': 'Scout',
  'Gingka Hagane': 'Gingka',
  'Kyoya Tategami': 'Kyoya',
  'Michael Jackson': 'MJ',
  'Studio Maestro': 'Maestro',
  'Moonwalk Legend': 'Stage',
  'Studio Producer': 'Mix',
  'The Weeknd': 'XO',
  'XO Producer': 'Synth',
  'Post Malone': 'Posty',
  'Tour Hype': 'Tour',
  'Rick Grimes': 'Rick',
  'Daryl Dixon': 'Daryl',
  'Carol Peletier': 'Carol',
  'Max Verstappen': 'Max',
  'Lewis Hamilton': 'Lewis',
  'Charles Leclerc': 'Charles',
};

function getShortPersonaName(persona: PersonaOption): string {
  const clean = persona.characterName.split('(')[0].trim();
  if (SHORT_NAME_OVERRIDES[clean]) return SHORT_NAME_OVERRIDES[clean];
  if (clean.length <= 8) return clean;
  return clean.split(' ')[0];
}

const AiCoachPanel: React.FC<AiCoachPanelProps> = ({
  isOpen,
  isTasksExpanded,
  assistantName,
  onAssistantNameChange,
  activeTheme,
  aiPersonality: _aiPersonality,
  onPersonalityChange,
  currentPersona,
  chatHistory,
  isTyping,
  a11yReduceMotion,
  onResetChat,
  onSendMessage,
  onToggleLeftPanel,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [userInput, setUserInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const personaButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: a11yReduceMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [chatHistory, isTyping, a11yReduceMotion]);

  const submitChat = () => {
    const clean = userInput.trim();
    if (!clean || isTyping) return;
    setUserInput('');
    onSendMessage(clean);
  };

  return (
    <div
      className={`panel-wrapper panel-wrapper-left ${isOpen && !isTasksExpanded ? '' : 'closed'}`}
    >
      <div className="panel panel-left">
        {isEditingName ? (
          <input
            type="text"
            aria-label="Edit persona header name"
            value={assistantName}
            onChange={e => onAssistantNameChange(e.target.value)}
            onBlur={() => setIsEditingName(false)}
            onKeyDown={e => e.key === 'Enter' && setIsEditingName(false)}
            autoFocus
            style={{
              fontSize: '1.5rem',
              fontWeight: 700,
              background: 'transparent',
              border: 'none',
              borderBottom: '2px solid var(--primary)',
              color: 'white',
              outline: 'none',
              width: '100%',
              margin: 0,
              fontFamily: 'inherit',
            }}
          />
        ) : (
          <h2
            onClick={() => setIsEditingName(true)}
            style={{ cursor: 'pointer', margin: 0, display: 'flex', alignItems: 'center' }}
            title="Click to rename persona header"
          >
            {assistantName}
            <span
              style={{
                fontSize: '0.8rem',
                opacity: 0.45,
                marginLeft: '8px',
                fontWeight: 'normal',
              }}
            >
              ✎
            </span>
          </h2>
        )}

        {/* Interactive Persona-Reactive Orb Switcher */}
        <div
          className="persona-switcher-row"
          role="radiogroup"
          aria-label="Choose your AI coach and 3D orb aura"
        >
          {activeTheme.personas.map((p, idx) => {
            const isSelected = p.id === currentPersona.id;
            const thumbUrl = p.visuals?.orbImageUrl || activeTheme.orbImageUrl;
            const chipPrimary = p.visuals?.primary || activeTheme.primary;
            return (
              <button
                key={p.id}
                ref={el => {
                  personaButtonRefs.current[idx] = el;
                }}
                type="button"
                role="radio"
                tabIndex={isSelected ? 0 : -1}
                aria-checked={isSelected}
                aria-label={`Switch coach and 3D orb to ${p.label}`}
                title={`${p.label}${p.visuals?.auraLabel ? ` • ${p.visuals.auraLabel}` : ''}`}
                className={`persona-orb-chip ${isSelected ? 'active' : ''}`}
                style={
                  isSelected
                    ? {
                        borderColor: chipPrimary,
                        boxShadow: `0 0 14px ${p.visuals?.primaryGlow || activeTheme.primaryGlow}`,
                      }
                    : undefined
                }
                onClick={() => onPersonalityChange(p.id)}
                onKeyDown={e => {
                  if (
                    e.key === 'ArrowRight' ||
                    e.key === 'ArrowDown' ||
                    e.key === 'ArrowLeft' ||
                    e.key === 'ArrowUp'
                  ) {
                    e.preventDefault();
                    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
                    const nextIdx =
                      (idx + dir + activeTheme.personas.length) % activeTheme.personas.length;
                    const nextPersona = activeTheme.personas[nextIdx];
                    if (nextPersona) {
                      onPersonalityChange(nextPersona.id);
                      personaButtonRefs.current[nextIdx]?.focus();
                    }
                  }
                }}
              >
                <span
                  className="persona-orb-thumb"
                  aria-hidden="true"
                  style={{
                    backgroundImage: thumbUrl ? `url(${thumbUrl})` : undefined,
                    borderColor: chipPrimary,
                    boxShadow: isSelected ? `0 0 10px ${chipPrimary}` : 'none',
                  }}
                />
                <span className="persona-orb-name">{getShortPersonaName(p)}</span>
              </button>
            );
          })}
        </div>

        {/* Multi-Turn AI Coach Chat Thread */}
        <div className="chat-box" aria-live="polite" aria-label="AI Coach conversation">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '6px',
              paddingBottom: '5px',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--accent)',
                  fontWeight: 800,
                  letterSpacing: '0.5px',
                  textTransform: 'uppercase',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {currentPersona.characterName} • {activeTheme.badge}
              </span>
              {currentPersona.visuals?.auraLabel && (
                <span style={{ fontSize: '0.64rem', color: 'rgba(203, 213, 225, 0.78)' }}>
                  ✨ Active Orb Aura: {currentPersona.visuals.auraLabel}
                </span>
              )}
            </div>
            {chatHistory.length > 1 && (
              <button
                type="button"
                className="footer-link-btn"
                style={{ fontSize: '0.68rem', color: 'var(--text-muted)', flexShrink: 0 }}
                onClick={onResetChat}
                title="Reset conversation"
              >
                ↺ New Chat
              </button>
            )}
          </div>

          {chatHistory.map(turn => (
            <div
              key={turn.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: turn.sender === 'user' ? 'flex-end' : 'flex-start',
                gap: '3px',
              }}
            >
              <div
                style={{
                  background:
                    turn.sender === 'user'
                      ? 'rgba(255, 255, 255, 0.12)'
                      : 'linear-gradient(135deg, var(--primary), var(--secondary))',
                  border:
                    turn.sender === 'user' ? '1px solid rgba(255, 255, 255, 0.2)' : 'none',
                  padding: '11px 14px',
                  borderRadius:
                    turn.sender === 'user' ? '15px 15px 4px 15px' : '15px 15px 15px 4px',
                  maxWidth: '94%',
                  lineHeight: '1.48',
                  fontSize: '0.88rem',
                  color: '#ffffff',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.22)',
                  wordBreak: 'break-word',
                }}
              >
                {turn.text}
              </div>
              <span
                style={{
                  fontSize: '0.64rem',
                  color: 'rgba(203, 213, 225, 0.65)',
                  padding: '0 4px',
                }}
              >
                {turn.sender === 'user' ? 'You' : turn.author} • {turn.timestamp}
              </span>
            </div>
          ))}

          {isTyping && (
            <div
              style={{
                fontSize: '0.76rem',
                color: 'var(--accent)',
                fontWeight: 700,
                padding: '4px 6px',
              }}
            >
              {currentPersona.characterName} is thinking...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Smart Quick Action Prompts */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="theme-chip"
            disabled={isTyping}
            style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
            onClick={() => onSendMessage('How should I start and organize my tasks?')}
          >
            ⚡ Plan Tasks
          </button>
          <button
            type="button"
            className="theme-chip"
            disabled={isTyping}
            style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
            onClick={() => onSendMessage('Break down my top task step by step')}
          >
            🧩 Break Down #1
          </button>
          <button
            type="button"
            className="theme-chip"
            disabled={isTyping}
            style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
            onClick={() => onSendMessage('Motivate me to stay locked in!')}
          >
            🔥 Motivate
          </button>
          <button
            type="button"
            className="theme-chip"
            disabled={isTyping}
            style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
            onClick={() =>
              onSendMessage('Tell me some cool lore or a fun fact about your world!')
            }
          >
            📖 Lore
          </button>
        </div>

        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            type="text"
            className="input-field"
            aria-label={`Chat with ${currentPersona.characterName}`}
            placeholder={`Ask ${currentPersona.characterName} anything, study tips, or lore...`}
            value={userInput}
            onChange={e => setUserInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') submitChat();
            }}
            disabled={isTyping}
            style={{ flex: 1, padding: '0.7rem 0.85rem' }}
          />
          <button
            type="button"
            aria-label="Send message to AI Coach"
            disabled={isTyping || !userInput.trim()}
            style={{ padding: '0.7rem 0.95rem', fontSize: '0.88rem' }}
            onClick={submitChat}
          >
            ➤
          </button>
        </div>
      </div>

      <button
        type="button"
        className="toggle-btn toggle-left"
        aria-label={isOpen && !isTasksExpanded ? 'Collapse AI Coach panel' : 'Expand AI Coach panel'}
        aria-expanded={isOpen && !isTasksExpanded}
        onClick={onToggleLeftPanel}
      >
        {isOpen && !isTasksExpanded ? '◀' : '▶'}
      </button>
    </div>
  );
};

export default React.memo(AiCoachPanel);
