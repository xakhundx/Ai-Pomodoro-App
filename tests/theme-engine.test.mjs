import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRESET_THEMES,
  THEME_CATEGORIES,
  resolveEffectiveTheme,
  resolveThemeFromPrompt,
} from '../src/themes/themeEngine.ts';
import { askGemini } from '../src/services/gemini.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../src/assets');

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

  // Upgraded The Last of Us: Joel vs Ellie vs Tommy (realistic game portraits)
  const tlou = PRESET_THEMES.lastofus;
  const tlouOrbs = new Set(tlou.personas.map(p => resolveEffectiveTheme(tlou, p).orbImageUrl));
  assert.equal(tlouOrbs.size, 3);
  assert.ok(tlouOrbs.has('tlou_joel_orb.webp'));
  assert.ok(tlouOrbs.has('tlou_ellie_orb.webp'));
  assert.ok(tlouOrbs.has('tlou_tommy_orb.webp'));

  // Upgraded God of War: Kratos vs Mimir vs Atreus (never Yggdrasil tree)
  const gow = PRESET_THEMES.godofwar;
  const gowOrbs = new Set(gow.personas.map(p => resolveEffectiveTheme(gow, p).orbImageUrl));
  assert.equal(gowOrbs.size, 3);
  assert.ok(!gowOrbs.has('godofwar_orb.webp'), 'God of War personas must not fall back to background tree orb');
  assert.ok(gowOrbs.has('godofwar_kratos_orb.webp'));
  assert.ok(gowOrbs.has('godofwar_mimir_orb.webp'));
  assert.ok(gowOrbs.has('godofwar_atreus_orb.webp'));

  // Upgraded Juice WRLD 999: animated Juice WRLD portraits + purple 999 wings emblem
  const jw = PRESET_THEMES.juicewrld;
  const jwOrbs = new Set(jw.personas.map(p => resolveEffectiveTheme(jw, p).orbImageUrl));
  assert.equal(jwOrbs.size, 3);
  assert.ok(jwOrbs.has('juicewrld_flow_orb.webp'));
  assert.ok(jwOrbs.has('juicewrld_hype_orb.webp'));
  assert.ok(jwOrbs.has('juicewrld_orb.webp'));

  // Solo Leveling: 3 distinct character orbs + 3 distinct character backgrounds
  const sl = PRESET_THEMES.sololeveling;
  const slOrbs = new Set(sl.personas.map(p => resolveEffectiveTheme(sl, p).orbImageUrl));
  const slBgs = new Set(sl.personas.map(p => resolveEffectiveTheme(sl, p).bgImageUrl));
  assert.equal(slOrbs.size, 3);
  assert.equal(slBgs.size, 3);
  assert.ok(slOrbs.has('sololeveling_jinwoo_orb.webp'));
  assert.ok(slOrbs.has('sololeveling_igris_orb.webp'));
  assert.ok(slOrbs.has('sololeveling_beru_orb.webp'));

  // Jujutsu Kaisen: 3 distinct character orbs + 3 distinct Domain Expansion backgrounds
  const jjk = PRESET_THEMES.jjk;
  const jjkOrbs = new Set(jjk.personas.map(p => resolveEffectiveTheme(jjk, p).orbImageUrl));
  const jjkBgs = new Set(jjk.personas.map(p => resolveEffectiveTheme(jjk, p).bgImageUrl));
  assert.equal(jjkOrbs.size, 3);
  assert.equal(jjkBgs.size, 3);
  assert.ok(jjkOrbs.has('jjk_gojo_orb.webp'));
  assert.ok(jjkOrbs.has('jjk_sukuna_orb.webp'));
  assert.ok(jjkOrbs.has('jjk_toji_orb.webp'));
  assert.ok(jjkBgs.has('jjk_gojo_bg.webp'));
  assert.ok(jjkBgs.has('jjk_sukuna_bg.webp'));

  // Demon Slayer: 3 distinct character orbs + 3 distinct character backgrounds (Hashira / Mugen Train / Infinity Castle)
  const ds = PRESET_THEMES.demonslayer;
  const dsOrbs = new Set(ds.personas.map(p => resolveEffectiveTheme(ds, p).orbImageUrl));
  const dsBgs = new Set(ds.personas.map(p => resolveEffectiveTheme(ds, p).bgImageUrl));
  assert.equal(dsOrbs.size, 3);
  assert.equal(dsBgs.size, 3);
  assert.ok(dsOrbs.has('demonslayer_tanjiro_orb.webp'));
  assert.ok(dsOrbs.has('demonslayer_rengoku_orb.webp'));
  assert.ok(dsOrbs.has('demonslayer_muzan_orb.webp'));
  assert.ok(dsBgs.has('demonslayer_rengoku_bg.webp'));
  assert.ok(dsBgs.has('demonslayer_muzan_bg.webp'));

  // Naruto (Shinobi): 3 distinct character orbs (Kakashi, Sasuke, Naruto)
  const nin = PRESET_THEMES.shinobi;
  const ninOrbs = new Set(nin.personas.map(p => resolveEffectiveTheme(nin, p).orbImageUrl));
  assert.equal(ninOrbs.size, 3);
  assert.ok(ninOrbs.has('shinobi_kakashi_orb.webp'));
  assert.ok(ninOrbs.has('shinobi_sasuke_orb.webp'));
  assert.ok(ninOrbs.has('shinobi_naruto_orb.webp'));

  // One Piece, Black Clover, Cyberpunk, Attack on Titan & Elden Ring per-character orbs
  const op = PRESET_THEMES.onepiece;
  assert.equal(new Set(op.personas.map(p => resolveEffectiveTheme(op, p).orbImageUrl)).size, 3);
  const bc = PRESET_THEMES.blackclover;
  assert.equal(new Set(bc.personas.map(p => resolveEffectiveTheme(bc, p).orbImageUrl)).size, 3);
  const cp = PRESET_THEMES.cyberpunk;
  assert.equal(new Set(cp.personas.map(p => resolveEffectiveTheme(cp, p).orbImageUrl)).size, 3);
  const aot = PRESET_THEMES.aot;
  assert.ok(new Set(aot.personas.map(p => resolveEffectiveTheme(aot, p).orbImageUrl)).size >= 2);
  const fan = PRESET_THEMES.fantasy;
  assert.ok(new Set(fan.personas.map(p => resolveEffectiveTheme(fan, p).orbImageUrl)).size >= 2);

  // Every referenced asset across all 21 preset worlds & 63 personas must exist on disk
  for (const world of Object.values(PRESET_THEMES)) {
    assert.ok(fs.existsSync(path.join(ASSETS_DIR, world.bgImageUrl)), `Missing bg asset ${world.bgImageUrl}`);
    assert.ok(fs.existsSync(path.join(ASSETS_DIR, world.orbImageUrl)), `Missing orb asset ${world.orbImageUrl}`);
    for (const p of world.personas) {
      const eff = resolveEffectiveTheme(world, p);
      assert.ok(
        fs.existsSync(path.join(ASSETS_DIR, eff.orbImageUrl)),
        `Missing persona orb asset ${eff.orbImageUrl} for ${world.id}:${p.characterName}`
      );
      assert.ok(
        fs.existsSync(path.join(ASSETS_DIR, eff.bgImageUrl)),
        `Missing persona bg asset ${eff.bgImageUrl} for ${world.id}:${p.characterName}`
      );
    }
  }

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

    // Music aliases must not leak Juice WRLD's personal portrait orb, and Godzilla must not leak Kratos
    for (const artist of ['The Weeknd', 'Post Malone', 'Michael Jackson']) {
      const theme = resolveThemeFromPrompt(artist);
      for (const p of theme.personas) {
        const eff = resolveEffectiveTheme(theme, p);
        assert.notEqual(eff.orbImageUrl, 'juicewrld_flow_orb.webp');
        assert.notEqual(eff.orbImageUrl, 'juicewrld_hype_orb.webp');
      }
    }
    const godzilla = resolveThemeFromPrompt('Godzilla');
    for (const p of godzilla.personas) {
      const eff = resolveEffectiveTheme(godzilla, p);
      assert.notEqual(eff.orbImageUrl, 'godofwar_kratos_orb.webp');
      assert.notEqual(eff.orbImageUrl, 'godofwar_mimir_orb.webp');
    }
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
