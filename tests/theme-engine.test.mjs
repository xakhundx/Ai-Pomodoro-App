import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESET_THEMES,
  THEME_CATEGORIES,
  resolveEffectiveTheme,
  resolveThemeFromPrompt,
} from '../src/themes/themeEngine.ts';
import { askGemini } from '../src/services/gemini.ts';

test('PRESET_THEMES: all 21 worlds have valid category, artwork, 3 personas with aura visuals, and 5 milestones', () => {
  const worlds = Object.values(PRESET_THEMES);
  assert.equal(worlds.length, 21);

  const validCategories = new Set(THEME_CATEGORIES.map(c => c.id).filter(id => id !== 'all'));

  for (const world of worlds) {
    assert.ok(validCategories.has(world.category), `Invalid category on ${world.id}`);
    assert.ok(world.bgImageUrl, `Missing bgImageUrl on ${world.id}`);
    assert.ok(world.orbImageUrl, `Missing orbImageUrl on ${world.id}`);
    assert.equal(world.personas.length, 3, `Expected 3 personas on ${world.id}`);
    assert.equal(world.milestones.length, 5, `Expected 5 milestones on ${world.id}`);

    for (const p of world.personas) {
      assert.ok(p.visuals, `Missing persona visuals on ${world.id}:${p.characterName}`);
      assert.ok(p.visuals.primary, `Missing primary aura on ${world.id}:${p.characterName}`);
      assert.ok(p.visuals.auraLabel, `Missing auraLabel on ${world.id}:${p.characterName}`);
    }
  }
});

test('resolveEffectiveTheme: dynamically swaps 3D orb portrait & aura per persona across key worlds without mutating base theme', () => {
  // Blue Lock: Isagi Yoichi vs Rin Itoshi vs Jinpachi Ego
  const bl = PRESET_THEMES.bluelock;
  const isagi = resolveEffectiveTheme(bl, bl.personas.find(p => p.characterName === 'Isagi Yoichi'));
  const rin = resolveEffectiveTheme(bl, bl.personas.find(p => p.characterName === 'Rin Itoshi'));
  const ego = resolveEffectiveTheme(bl, bl.personas.find(p => p.characterName === 'Jinpachi Ego'));

  assert.equal(isagi.orbImageUrl, 'bluelock_orb.webp');
  assert.equal(rin.orbImageUrl, 'bluelock_rin_orb.webp');
  assert.equal(ego.orbImageUrl, 'bluelock_ego_orb.webp');
  assert.notEqual(isagi.primary, rin.primary);
  assert.notEqual(rin.primary, ego.primary);
  // Base theme must remain unmutated
  assert.equal(bl.orbImageUrl, 'bluelock_orb.webp');

  // Dragon Ball Super: Whis vs Vegeta vs Goku
  const dbz = PRESET_THEMES.dragonball;
  const dbzOrbs = new Set(dbz.personas.map(p => resolveEffectiveTheme(dbz, p).orbImageUrl));
  assert.equal(dbzOrbs.size, 3);

  // Upgraded Avengers: Iron Man vs Captain America vs Thor
  const avg = PRESET_THEMES.avengers;
  const avgOrbs = new Set(avg.personas.map(p => resolveEffectiveTheme(avg, p).orbImageUrl));
  assert.equal(avgOrbs.size, 3);

  // Upgraded Formula 1: Max Verstappen vs Lewis Hamilton vs Charles Leclerc
  const f1 = PRESET_THEMES.f1;
  const f1Orbs = new Set(f1.personas.map(p => resolveEffectiveTheme(f1, p).orbImageUrl));
  assert.equal(f1Orbs.size, 3);

  // Upgraded Walking Dead: Rick vs Daryl vs Carol
  const twd = PRESET_THEMES.walkingdead;
  const twdOrbs = new Set(twd.personas.map(p => resolveEffectiveTheme(twd, p).orbImageUrl));
  assert.equal(twdOrbs.size, 3);

  // Graceful fallback when persona is null/undefined
  assert.equal(resolveEffectiveTheme(bl, null), bl);
  assert.equal(resolveEffectiveTheme(bl, undefined), bl);
});

test('resolveThemeFromPrompt: maps new mass-market worlds and artist/pop-culture aliases accurately', () => {
  assert.equal(resolveThemeFromPrompt('Juice WRLD').id, 'juicewrld');
  assert.equal(resolveThemeFromPrompt('999 legends never die').id, 'juicewrld');
  assert.equal(resolveThemeFromPrompt('Stranger Things').id, 'strangerthings');
  assert.equal(resolveThemeFromPrompt('upside down').id, 'strangerthings');
  assert.equal(resolveThemeFromPrompt('Minecraft').id, 'minecraft');
  assert.equal(resolveThemeFromPrompt('GTA 6').id, 'gtavi');
  assert.equal(resolveThemeFromPrompt('Vice City').id, 'gtavi');
  assert.equal(resolveThemeFromPrompt('God of War').id, 'godofwar');
  assert.equal(resolveThemeFromPrompt('Kratos').id, 'godofwar');
  assert.equal(resolveThemeFromPrompt('gym aesthetic').id, 'gymaesthetic');
  assert.equal(resolveThemeFromPrompt('Itoshi Rin').id, 'bluelock');

  // Smart artist & pop-culture aliases
  assert.equal(resolveThemeFromPrompt('The Weeknd').id, 'weeknd');
  assert.equal(resolveThemeFromPrompt('Post Malone').id, 'postmalone');
  assert.equal(resolveThemeFromPrompt('Michael Jackson').id, 'michaeljackson');
  assert.equal(resolveThemeFromPrompt('Apex Legends').id, 'apexlegends');
  assert.equal(resolveThemeFromPrompt('Godzilla').id, 'godzilla');
  assert.equal(resolveThemeFromPrompt('Ben 10').id, 'ben10');
  assert.equal(resolveThemeFromPrompt('Beyblade').id, 'beyblade');

  // Empty prompt defaults safely to free-tier Dragon Ball
  assert.equal(resolveThemeFromPrompt('').id, 'dragonball');
});

test('askGemini offline persona engine: every preset & pop-culture alias persona has bespoke identity with zero cross-world leakage', async () => {
  const prevWindow = globalThis.window;
  globalThis.window = { location: { hostname: 'xakhundx.github.io' } };
  try {
    // 1. All 21 preset worlds (63 personas)
    for (const world of Object.values(PRESET_THEMES)) {
      for (const persona of world.personas) {
        const intro = await askGemini(
          'Who are you?',
          [],
          { mode: 'Work', timeLeft: 1500 },
          persona,
          'Ammar',
          0,
          []
        );
        assert.ok(
          !intro.includes('your AI productivity coach in Focus Arena!'),
          `Preset persona ${world.id}:${persona.characterName} fell back to generic intro: ${intro}`
        );
      }
    }

    // 2. All 9 smart pop-culture aliases must have dedicated in-universe personas (no leaked Cyberpunk/Kratos/Steve/Isagi/IronMan)
    const aliasChecks = [
      { prompt: 'The Weeknd', forbidden: ['999 Studio Flow', 'Midnight Freestyle'] },
      { prompt: 'Post Malone', forbidden: ['999 Studio Flow'] },
      { prompt: 'Michael Jackson', forbidden: ['999 Studio Flow'] },
      { prompt: 'Apex Legends', forbidden: ['V (Mercenary)', 'Lucy', 'David Martinez'] },
      { prompt: 'Godzilla', forbidden: ['Kratos', 'Mimir', 'Atreus'] },
      { prompt: 'Ben 10', forbidden: ['Steve', 'Alex', 'End Speedrunner'] },
      { prompt: 'Beyblade', forbidden: ['Isagi Yoichi', 'Rin Itoshi', 'Jinpachi Ego'] },
      { prompt: 'Batman', forbidden: ['Tony Stark', 'Captain America', 'Thor'] },
      { prompt: 'Bleach', forbidden: ['Sung Jin-Woo', 'Igris'] },
    ];

    for (const { prompt, forbidden } of aliasChecks) {
      const theme = resolveThemeFromPrompt(prompt);
      assert.equal(theme.personas.length, 3, `Expected 3 personas for alias ${prompt}`);
      for (const p of theme.personas) {
        assert.ok(
          !forbidden.includes(p.characterName),
          `Alias "${prompt}" leaked unrelated character "${p.characterName}"`
        );
        const intro = await askGemini(
          'Who are you?',
          [],
          { mode: 'Work', timeLeft: 1500 },
          p,
          'Ammar',
          0,
          []
        );
        assert.ok(
          !intro.includes('your AI productivity coach in Focus Arena!'),
          `Alias persona ${prompt}:${p.characterName} fell back to generic intro: ${intro}`
        );
      }
    }

    // Batman must not leak Avengers Iron Man / Cap / Thor orb artwork
    const batman = resolveThemeFromPrompt('Batman');
    for (const p of batman.personas) {
      const eff = resolveEffectiveTheme(batman, p);
      assert.equal(eff.orbImageUrl, undefined);
    }
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
