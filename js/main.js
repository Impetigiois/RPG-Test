/* ============================================================
   Echoes of the Umbra — Game controller
   ------------------------------------------------------------
   Loads a campaign's story data, holds the current state, moves
   between scenes. The only file that knows about both the engine
   and the UI.

   The manifest lists CAMPAIGNS. Each campaign brings its own
   characters, chapters, endings, dice system and stat names, so
   adding a whole new story is adding one entry.
   ============================================================ */

import {
  newState, apply, test, rollDuality, rollOmen, traitMod, resolveEnding,
  save, load, clearSave
} from './engine.js';
import { UI } from './ui.js';
import { preloadNext } from './art.js';

class Game {
  constructor() {
    this.ui = new UI(this);
    this.manifest = null;
    this.campaign = null;
    this.scenes = {};
    this.sceneChapter = {};
    this.chapters = [];
    this.characters = [];
    this.companions = {};
    this.endings = [];
    this.state = null;
  }

  /* ---------- boot ---------- */

  async boot() {
    try {
      this.manifest = await getJSON('story/manifest.json');
      // older single-campaign manifests still work
      if (!this.manifest.campaigns) {
        this.manifest = { campaigns: [{ id: 'main', title: this.manifest.title, ...this.manifest }] };
      }
      const existing = load();
      this.ui.showCampaignSelect(this.manifest.campaigns, existing);
    } catch (err) {
      this.reportLoadFailure(err);
    }
  }

  /** Pull in one campaign's files. Scene ids only need to be unique inside it. */
  async loadCampaign(id) {
    const c = this.manifest.campaigns.find((x) => x.id === id);
    if (!c) throw new Error(`No campaign "${id}" in the manifest`);
    if (this.campaign?.id === id) return c;

    this.campaign = c;
    this.scenes = {}; this.sceneChapter = {}; this.chapters = [];

    this.characters = (await getJSON(c.characters)).characters;
    this.endings = (await getJSON(c.endings)).endings;
    this.companions = c.companions ? (await getJSON(c.companions)).companions : {};

    for (const entry of c.chapters) {
      const ch = await getJSON(entry.file);
      this.chapters.push(ch);
      for (const [sid, scene] of Object.entries(ch.scenes)) {
        if (this.scenes[sid]) console.warn(`Duplicate scene id "${sid}" — the later one wins.`);
        scene.__id = sid;
        this.scenes[sid] = scene;
        this.sceneChapter[sid] = ch;
      }
    }

    this.ui.seals = c.seals !== false && this.manifest.seals !== false;
    this.ui.stats = c.stats || {};
    this.ui.companionData = this.companions;
    this.firstScene = c.start;
    this.validate();
    return c;
  }

  async chooseCampaign(id) {
    try {
      await this.loadCampaign(id);
      this.ui.showCharacterSelect(this.characters, this.campaign);
    } catch (err) {
      this.reportLoadFailure(err);
    }
  }

  validate() {
    const problems = [];
    const seen = new Set(Object.keys(this.scenes));
    const check = (target, where) => {
      if (typeof target === 'string' && (target.startsWith('@') || target.startsWith('ending:'))) return;
      if (target && !seen.has(target) && target !== 'END') {
        problems.push(`${where} points at missing scene "${target}"`);
      }
    };
    for (const [id, sc] of Object.entries(this.scenes)) {
      check(sc.goto, `scene "${id}"`);
      for (const r of sc.redirect || []) check(r.goto, `redirect in "${id}"`);
      for (const c of sc.choices || []) {
        check(c.goto, `choice "${(c.text || '').slice(0, 40)}" in "${id}"`);
        for (const [k, o] of Object.entries(c.outcomes || {})) check(o.goto, `outcome "${k}" in "${id}"`);
      }
    }
    if (problems.length) {
      console.group('%cStory link problems', 'color:#e8a33d');
      problems.forEach((p) => console.warn(p));
      console.groupEnd();
    } else {
      console.log(`%c${this.campaign.title}: ${Object.keys(this.scenes).length} scenes, no broken links.`,
        'color:#8ab87a');
    }
  }

  reportLoadFailure(err) {
    const isFile = location.protocol === 'file:';
    this.ui.showError(
      isFile ? 'Run it from a local server' : 'The story would not load',
      isFile
        ? `<p>Browsers refuse to read the story files when a page is opened straight
             from disk. Start a one-line server in the project folder instead:</p>
           <pre>python3 -m http.server 8000</pre>
           <p>Then open <code>http://localhost:8000</code>.</p>`
        : `<p>${String(err.message || err)}</p>
           <p class="dim">Check the console — malformed JSON in <code>/story</code> is the usual cause.</p>`
    );
  }

  /* ---------- lifecycle ---------- */

  start(character) {
    this.state = newState(character, this.campaign.id);
    if (this.campaign.openingStats) apply(this.campaign.openingStats, this.state);
    this.go(this.firstScene);
  }

  async resume() {
    const s = load();
    if (!s) return this.boot();
    try {
      await this.loadCampaign(s.campaign || this.manifest.campaigns[0].id);
    } catch (err) { return this.reportLoadFailure(err); }
    this.state = s;
    if (!s.companions) s.companions = [];
    if (s.ending) {
      const e = this.endings.find((x) => x.id === s.ending);
      if (e) return this.ui.showEnding(e, s);
    }
    this.renderCurrent();
  }

  reset() {
    clearSave();
    this.state = null;
    this.campaign = null;
    this.ui.showCampaignSelect(this.manifest.campaigns, null);
  }

  /* ---------- movement ---------- */

  resolveTarget(target) {
    if (typeof target === 'string' && target.startsWith('@')) {
      return this.state?.flags?.[target.slice(1)] || null;
    }
    return target;
  }

  handleDeath(returnTo) {
    const s = this.state;
    s.dead = false;
    s.flags.__deathReturn = this.resolveTarget(returnTo) || s.scene;
    s.flags.faced_death = true;
    const move = ['death_move', 'edge'].find((id) => this.scenes[id]) || null;
    return move ? this.go(move) : this.finish('unmade');
  }

  go(sceneId) {
    sceneId = this.resolveTarget(sceneId);
    if (!sceneId) return;

    if (sceneId === 'END' || sceneId.startsWith('ending:')) {
      return this.finish(sceneId.startsWith('ending:') ? sceneId.slice(7) : null);
    }

    const scene = this.scenes[sceneId];
    if (!scene) {
      console.error(`Missing scene: ${sceneId}`);
      return this.ui.showError('A door that goes nowhere',
        `<p>The story asked for <code>${sceneId}</code> and there isn't one.</p>`);
    }

    const s = this.state;
    s.scene = sceneId;
    s.chapter = (this.sceneChapter[sceneId] || {}).id || null;
    s.history.push(sceneId);

    const firstVisit = !s.visited[sceneId];
    s.visited[sceneId] = (s.visited[sceneId] || 0) + 1;

    const notes = [];
    if (scene.onEnter && (firstVisit || !scene.onEnterOnce)) notes.push(...apply(scene.onEnter, s));

    if (scene.redirect) {
      for (const r of scene.redirect) {
        if (test(r.requires, s)) { this.saveNow(); return this.go(r.goto); }
      }
    }

    this.renderCurrent();
    if (notes.length) this.ui.notes(notes);

    if (s.dead && !scene.allowDeath) return this.handleDeath(scene.goto);
    this.saveNow();
  }

  renderCurrent() {
    const s = this.state;
    const scene = this.scenes[s.scene];
    if (!scene) return this.boot();
    this.ui.showScene(scene, this.sceneChapter[s.scene], s);
    preloadNext(scene, this.scenes, (id) => this.sceneChapter[id], s);
  }

  async choose(choice) {
    const s = this.state;
    if (!s.takenChoices) s.takenChoices = {};
    if (choice.__key) s.takenChoices[choice.__key] = true;

    if (choice.roll) {
      const mod = traitMod(s, choice.roll.trait)
        + (choice.roll.bonus || 0)
        + this.experienceBonus(choice.roll);

      const omen = (choice.roll.system || this.campaign.system) === 'omen';
      const result = omen
        ? rollOmen(mod, choice.roll.difficulty, choice.roll.advantage || 0)
        : rollDuality(mod, choice.roll.difficulty, choice.roll.advantage || 0);

      await this.ui.showRoll(result, s);

      const metaNotes = apply(result.withHope ? { hope: 1 } : { fear: 1 }, s);

      const outcome = pickOutcome(choice.outcomes, result.key);
      if (!outcome) { console.error('No outcome for', result.key, choice); return; }

      const notes = [...metaNotes, ...apply(outcome.effects, s)];
      if (outcome.text) {
        this.ui.el.prose.insertAdjacentHTML('beforeend',
          `<p class="outcome">${inlineMarkup(outcome.text)}</p>`);
      }
      this.ui.renderSheet(s);
      this.ui.notes(notes);
      this.saveNow();

      if (s.dead) return this.handleDeath(outcome.goto);
      await wait(outcome.text ? 1300 : 400);
      return this.go(outcome.goto);
    }

    const notes = apply(choice.effects, s);
    this.ui.notes(notes);
    this.saveNow();
    if (s.dead) return this.handleDeath(choice.goto);
    this.go(choice.goto);
  }

  experienceBonus(roll) {
    if (!roll.experience) return 0;
    const s = this.state;
    const exp = s.experiences.find((e) =>
      e.name.toLowerCase() === String(roll.experience).toLowerCase());
    if (!exp || s.hope < 1) return 0;
    s.hope -= 1;
    this.ui.toast(`Spent 1 ${this.ui.statName('hope')} on “${exp.name}” (+${exp.bonus ?? 2})`);
    return exp.bonus ?? 2;
  }

  finish(forcedId) {
    const s = this.state;
    const ending = forcedId
      ? this.endings.find((e) => e.id === forcedId) || resolveEnding(this.endings, s)
      : resolveEnding(this.endings, s);
    s.ending = ending.id;
    this.saveNow();
    this.ui.showEnding(ending, s);
  }

  saveNow() { save(this.state); }
}

/* ---------- helpers ---------- */

function pickOutcome(outcomes, key) {
  if (!outcomes) return null;
  if (outcomes[key]) return outcomes[key];
  const fallbacks = {
    // duality
    critical:    ['successHope', 'triumph', 'success', 'successFair', 'successFear'],
    successHope: ['success', 'successFair', 'successFear', 'successIll'],
    successFear: ['success', 'successIll', 'successHope', 'successFair'],
    failHope:    ['fail', 'failFair', 'failFear', 'failIll'],
    failFear:    ['fail', 'failIll', 'failHope', 'failFair'],
    // omen
    triumph:     ['successFair', 'critical', 'success', 'successHope'],
    successFair: ['success', 'successHope', 'successIll', 'successFear'],
    successIll:  ['success', 'successFear', 'successFair', 'successHope'],
    failFair:    ['fail', 'failHope', 'failIll', 'failFear'],
    failIll:     ['fail', 'failFear', 'failFair', 'failHope'],
    ruin:        ['failIll', 'fail', 'failFear', 'failFair']
  };
  for (const f of fallbacks[key] || []) if (outcomes[f]) return outcomes[f];
  return outcomes.success || outcomes.fail || null;
}

async function getJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path} — ${res.status} ${res.statusText}`);
  try { return await res.json(); }
  catch (e) { throw new Error(`${path} is not valid JSON (${e.message})`); }
}

function inlineMarkup(str) {
  return String(str)
    .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- go ---------- */

const game = new Game();
window.__umbra = game;
game.boot();
