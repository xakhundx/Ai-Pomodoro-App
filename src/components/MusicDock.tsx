import React, { useState } from 'react';
import type { SoundscapeType } from '../services/soundscapes';
import type { SpotifyLivePlayback } from '../services/spotifyAuth';
import type { MusicPreset } from '../types/app';
import {
  convertToMusicEmbedUrl,
  getSpotifyWebUrl,
  MUSIC_PRESETS,
  SOUNDSCAPE_LABELS,
} from '../utils/soundEffects';

interface MusicDockProps {
  showMusicDock: boolean;
  onClose: () => void;
  isAnyMusicActive: boolean;
  spotifyConnected: boolean;
  spotifyLiveTrack: SpotifyLivePlayback | null;
  spotifyClientId: string;
  activeSoundscape: SoundscapeType;
  soundscapeVolume: number;
  isMusicPlaying: boolean;
  externalMusicActive: boolean;
  activeMusicEmbed: string;
  isAppleMusicEmbed: boolean;
  musicError: string;
  setMusicError: (err: string) => void;
  spotifyEmbedContainerRef: React.RefObject<HTMLDivElement | null>;
  onSelectSoundscape: (type: SoundscapeType) => void;
  onSoundscapeVolumeChange: (vol: number) => void;
  onConnectSpotify: () => void;
  onDisconnectSpotify: () => void;
  onExternalSpotifyControl: (action: 'play' | 'pause' | 'next' | 'previous') => void;
  onToggleExternalMusicActive: () => void;
  onSelectMusicPreset: (preset: MusicPreset) => void;
  onApplyCustomMusicEmbed: (embedUrl: string) => void;
}

const MusicDock: React.FC<MusicDockProps> = ({
  showMusicDock,
  onClose,
  isAnyMusicActive,
  spotifyConnected,
  spotifyLiveTrack,
  spotifyClientId,
  activeSoundscape,
  soundscapeVolume,
  isMusicPlaying,
  externalMusicActive,
  activeMusicEmbed,
  isAppleMusicEmbed,
  musicError,
  setMusicError,
  spotifyEmbedContainerRef,
  onSelectSoundscape,
  onSoundscapeVolumeChange,
  onConnectSpotify,
  onDisconnectSpotify,
  onExternalSpotifyControl,
  onToggleExternalMusicActive,
  onSelectMusicPreset,
  onApplyCustomMusicEmbed,
}) => {
  const [customMusicUrlInput, setCustomMusicUrlInput] = useState('');

  const submitCustomUrl = () => {
    const converted = convertToMusicEmbedUrl(customMusicUrlInput);
    if (!converted) {
      setMusicError('Please paste a link from Spotify or Apple Music (tap Share → Copy Link).');
      return;
    }
    onApplyCustomMusicEmbed(converted);
    setCustomMusicUrlInput('');
    setMusicError('');
  };

  return (
    <div
      className={`music-floating-dock ${showMusicDock ? '' : 'minimized'}`}
      role="dialog"
      aria-label="Music and Focus Sounds"
      aria-hidden={!showMusicDock}
      inert={!showMusicDock}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>🎵 Music & Focus Sounds</div>
          <div
            style={{
              fontSize: '0.74rem',
              color: isAnyMusicActive ? '#4ade80' : 'var(--text-muted)',
            }}
          >
            {spotifyConnected
              ? spotifyLiveTrack
                ? `● ${spotifyLiveTrack.isPlaying ? 'Playing' : 'Paused'} on ${spotifyLiveTrack.deviceName}`
                : '● Spotify connected — play a song on Spotify'
              : activeSoundscape !== 'off'
              ? `● Playing ${SOUNDSCAPE_LABELS[activeSoundscape]}`
              : isMusicPlaying
              ? '● Playing right here in Focus Arena'
              : externalMusicActive
              ? '● Listening on your Spotify App'
              : '● Tap any sound or playlist below to start'}
          </div>
        </div>
        <button
          type="button"
          className="outline"
          aria-label="Close Music and Focus Sounds"
          style={{ padding: '0.32rem 0.7rem', fontSize: '0.78rem' }}
          onClick={onClose}
        >
          Done ▾
        </button>
      </div>

      {/* Section 1: Instant 1-Tap Focus Sounds (No Login Required) */}
      <div
        style={{
          padding: '0.68rem 0.78rem',
          borderRadius: '14px',
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.12)',
          display: 'flex',
          flexDirection: 'column',
          gap: '7px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
            🌊 Instant Focus Sounds (No Login)
          </span>
          {activeSoundscape !== 'off' && (
            <span style={{ fontSize: '0.7rem', color: '#4ade80', fontWeight: 700 }}>● Playing</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {(
            [
              { id: 'rain', label: '🌧️ Rain' },
              { id: 'brown', label: '🌊 Brown Noise' },
              { id: 'lofi', label: '🌌 Lo-Fi Glow' },
              { id: 'off', label: '🔇 Mute' },
            ] as { id: SoundscapeType; label: string }[]
          ).map(sc => (
            <button
              key={sc.id}
              type="button"
              className={`theme-chip ${activeSoundscape === sc.id ? 'selected' : ''}`}
              aria-pressed={activeSoundscape === sc.id}
              style={{ fontSize: '0.74rem', padding: '0.32rem 0.65rem' }}
              onClick={() => onSelectSoundscape(sc.id)}
            >
              {sc.label}
            </button>
          ))}
        </div>
        {activeSoundscape !== 'off' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem', color: '#e2e8f0' }}>
            <span>Volume</span>
            <input
              type="range"
              aria-label="Focus sound volume"
              min="0.05"
              max="0.9"
              step="0.05"
              value={soundscapeVolume}
              onChange={e => onSoundscapeVolumeChange(parseFloat(e.target.value))}
              style={{ flex: 1, accentColor: 'var(--primary)' }}
            />
          </label>
        )}
      </div>

      {/* Section 2: Simple Spotify Connection (ZERO Tech Jargon!) */}
      <div
        style={{
          padding: '0.72rem 0.8rem',
          borderRadius: '14px',
          background:
            spotifyConnected || externalMusicActive
              ? 'rgba(29, 185, 84, 0.12)'
              : 'rgba(255, 255, 255, 0.05)',
          border:
            spotifyConnected || externalMusicActive
              ? '1px solid rgba(29, 185, 84, 0.5)'
              : '1px solid rgba(255, 255, 255, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {spotifyConnected ? (
          <>
            {spotifyLiveTrack ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {spotifyLiveTrack.albumArt && (
                  <img
                    src={spotifyLiveTrack.albumArt}
                    alt={spotifyLiveTrack.trackName}
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '8px',
                      objectFit: 'cover',
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: '0.84rem',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {spotifyLiveTrack.trackName}
                  </div>
                  <div
                    style={{
                      fontSize: '0.74rem',
                      color: '#cbd5e1',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {spotifyLiveTrack.artistName}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#4ade80', marginTop: '2px' }}>
                    {spotifyLiveTrack.isPlaying ? '▶ Listening on ' : '⏸ Paused on '}
                    {spotifyLiveTrack.deviceName}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '0.76rem', color: '#e2e8f0', lineHeight: 1.4 }}>
                🎧 Spotify is connected! Start any song in your Spotify app and it will show up here
                automatically.
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="task-action-btn"
                  aria-label="Previous song"
                  onClick={() => onExternalSpotifyControl('previous')}
                  title="Previous song"
                >
                  ⏮️
                </button>
                <button
                  type="button"
                  className="task-action-btn"
                  aria-label={spotifyLiveTrack?.isPlaying ? 'Pause Spotify' : 'Play Spotify'}
                  onClick={() =>
                    onExternalSpotifyControl(spotifyLiveTrack?.isPlaying ? 'pause' : 'play')
                  }
                  title="Play or Pause"
                >
                  {spotifyLiveTrack?.isPlaying ? '⏸️ Pause' : '▶️ Play'}
                </button>
                <button
                  type="button"
                  className="task-action-btn"
                  aria-label="Next song"
                  onClick={() => onExternalSpotifyControl('next')}
                  title="Next song"
                >
                  ⏭️
                </button>
              </div>
              <button
                type="button"
                className="task-action-btn"
                style={{ borderColor: 'rgba(239,68,68,0.5)', color: '#fca5a5' }}
                onClick={onDisconnectSpotify}
              >
                Disconnect
              </button>
            </div>
          </>
        ) : spotifyClientId.trim() ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#f8fafc' }}>
                🎧 Connect Your Spotify
              </div>
              <div style={{ fontSize: '0.71rem', color: '#cbd5e1', marginTop: '2px' }}>
                1-click login to see &amp; control your Spotify app
              </div>
            </div>
            <button
              type="button"
              style={{
                padding: '0.45rem 0.85rem',
                fontSize: '0.78rem',
                background: '#1db954',
                color: '#04120a',
                fontWeight: 800,
                boxShadow: '0 0 12px rgba(29, 185, 84, 0.45)',
                animation: 'none',
                flexShrink: 0,
              }}
              onClick={onConnectSpotify}
            >
              Log in with Spotify
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
              🎧 Using Your Own Spotify App?
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                style={{
                  flex: 1,
                  padding: '0.45rem 0.75rem',
                  fontSize: '0.76rem',
                  background: '#1db954',
                  color: '#04120a',
                  fontWeight: 800,
                  boxShadow: 'none',
                  animation: 'none',
                }}
                onClick={() => window.open(getSpotifyWebUrl(activeMusicEmbed), '_blank', 'noopener,noreferrer')}
              >
                Open Spotify ↗
              </button>
              <button
                type="button"
                className="outline"
                aria-pressed={externalMusicActive}
                style={{
                  flex: 1,
                  padding: '0.45rem 0.7rem',
                  fontSize: '0.75rem',
                  borderColor: externalMusicActive ? '#1db954' : 'rgba(255,255,255,0.22)',
                  background: externalMusicActive ? 'rgba(29, 185, 84, 0.2)' : 'rgba(255,255,255,0.05)',
                  color: externalMusicActive ? '#86efac' : '#f8fafc',
                }}
                onClick={onToggleExternalMusicActive}
              >
                {externalMusicActive ? '✓ Listening Externally' : '🎵 Listening on My App'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Built-In Focus Playlists & Any Spotify/Apple Music Link */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
          🎶 Play a Focus Playlist Right Here
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {MUSIC_PRESETS.map(preset => (
            <button
              key={preset.id}
              type="button"
              className={`theme-chip ${activeMusicEmbed === preset.embedUrl ? 'selected' : ''}`}
              aria-pressed={activeMusicEmbed === preset.embedUrl}
              style={{ fontSize: '0.73rem', padding: '0.32rem 0.65rem' }}
              onClick={() => onSelectMusicPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div
          style={{
            borderRadius: '12px',
            overflow: 'hidden',
            minHeight: '152px',
            background: 'rgba(0,0,0,0.35)',
          }}
        >
          {isAppleMusicEmbed ? (
            <iframe
              title="Apple Music Player"
              allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
              height="152"
              style={{ width: '100%', border: 'none', borderRadius: '12px' }}
              src={activeMusicEmbed}
            />
          ) : (
            <div ref={spotifyEmbedContainerRef} />
          )}
        </div>

        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            type="url"
            className="input-field"
            aria-label="Paste a Spotify or Apple Music link"
            placeholder="Paste any Spotify or Apple Music link..."
            value={customMusicUrlInput}
            onChange={e => setCustomMusicUrlInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') submitCustomUrl();
            }}
            style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem' }}
          />
          <button
            type="button"
            style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}
            onClick={submitCustomUrl}
          >
            Play
          </button>
        </div>
        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
          Tip: In Spotify, tap <strong>Share → Copy Link</strong>, then paste it above.
        </div>
      </div>

      {musicError && (
        <div role="alert" style={{ color: '#fca5a5', fontSize: '0.74rem', fontWeight: 600 }}>
          {musicError}
        </div>
      )}
    </div>
  );
};

export default React.memo(MusicDock);
