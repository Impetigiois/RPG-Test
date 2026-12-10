/* ============================================================
   Echoes of the Umbra — UI
   ------------------------------------------------------------
   Rendering only. Talks to the engine, never to the story files.
   ============================================================ */

import {
  visibleText, availableChoices, apply, test, render,
  rollDuality, traitMod, TRAITS
} from './engine.js';
import { resolveArt, sealSVG } from './art.js';

const $ = (sel) => document.querySelector(sel);

export class UI {
  constructor(game) {
    this.game = game;
    this.el = {
      stage: $('#stage'),
      prose: $('#prose'),
      choices: $('#choices'),
      sceneTitle: $('#scene-title'),
      chapterTitle: $('#chapter-title'),
      hope: $('#stat-hope'),
      fear: $('#stat-fear'),
      stress: $('#stat-stress'),
      hp: $('#stat-hp'),
      sheet: $('#sheet'),
      notes: $('#notes'),
      toast: $('#toast'),
      scenery: $('#scenery')
    };
    this.seals = true;        // set from the manifest at boot
    this.stats = {};          // per-campaign stat names
    this.companionData = {};  // roster, for the sheet
  }

  hideScenery() {
    if (this.el.scenery) { this.el.scenery.hidden = true; this.el.scenery.innerHTML = ''; }
  }

  /* ---------- scene art ---------- */

  renderScenery(scene, chapter, state) {
    const box = this.el.scenery;
    if (!box) return;

    const art = resolveArt(scene, chapter, state);

    if (art) {
      box.hidden = false;
      box.dataset.kind = 'image';
      box.innerHTML = `
        <img src="${esc(art.src)}" alt="${esc(art.alt)}"
             loading="eager" decoding="async"
             style="object-fit:${esc(art.fit)};object-position:${esc(art.position)}">
        ${art.credit ? `<figcaption>${markup(art.credit)}</figcaption>` : ''}`;
      // if the file is missing, fall back rather than showing a broken image
      const img = box.querySelector('img');
      img.addEventListener('error', () => this.renderSeal(scene, chapter), { once: true });
      return;
    }

    this.renderSeal(scene, chapter);
  }

  renderSeal(scene, chapter) {
    const box = this.el.scenery;
    const on = this.seals && chapter?.seal !== false && scene?.seal !== false;
    if (!on) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.dataset.kind = 'seal';
    box.innerHTML = sealSVG(scene.__id || scene.title || 'scene');
  }

  /* ---------- top-level screens ---------- */

  statName(key) {
    return this.stats?.[key] || { hope: 'Hope', fear: 'Fear', stress: 'Stress', hp: 'HP' }[key];
  }

  showCampaignSelect(campaigns, hasSave) {
    this.hideScenery();
    this.el.chapterTitle.textContent = '';
    this.el.sceneTitle.textContent = '';
    this.el.stage.dataset.mode = 'title';
    this.el.sheet.innerHTML = '';

    this.el.prose.innerHTML = `
      <div class="titlecard">
        <p class="eyebrow">Tales of the Halcyon Domain</p>
        <h1 class="gametitle">Echoes<span>of the</span>Umbra</h1>
        <p class="tagline">Two stories, one broken world. Choose where to begin.</p>
      </div>`;

    this.el.choices.innerHTML = '';
    if (hasSave) this.addButton('Continue where you left off', () => this.game.resume(), { kind: 'primary' });

    const grid = document.createElement('div');
    grid.className = 'cardgrid cardgrid--wide';
    for (const c of campaigns) {
      const card = document.createElement('button');
      card.className = 'charcard campcard';
      card.innerHTML = `
        <span class="charrole">${esc(c.kicker || 'Campaign')}</span>
        <span class="charname">${esc(c.title)}</span>
        <p class="charblurb">${esc(c.blurb || '')}</p>
        <span class="campmeta">${esc(c.length || '')}${c.system === 'omen'
          ? ' · <i>Omen system</i>' : ' · <i>Duality dice</i>'}</span>`;
      card.addEventListener('click', () => this.game.chooseCampaign(c.id));
      grid.appendChild(card);
    }
    this.el.choices.appendChild(grid);
  }

  showCharacterSelect(characters, campaign) {
    this.el.sceneTitle.textContent = campaign?.castTitle || 'Choose your character';
    this.el.chapterTitle.textContent = campaign?.title || '';
    this.el.stage.dataset.mode = 'select';
    this.hideScenery();

    this.el.prose.innerHTML = `<p class="lead">${esc(campaign?.castBlurb
      || 'Choose who you are going to be.')}</p>`;

    this.el.choices.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'cardgrid';

    for (const c of characters) {
      const card = document.createElement('button');
      card.className = 'charcard';
      card.innerHTML = `
        ${c.portrait ? `<img class="portrait" src="${esc(c.portrait)}" alt=""
            loading="lazy" decoding="async"
            onerror="this.remove()">` : ''}
        <span class="charname">${esc(c.name)}</span>
        <span class="charrole">${esc(c.role)}</span>
        <p class="charblurb">${esc(c.blurb)}</p>
        <span class="chartraits">${TRAITS.map((t) =>
          `<i title="${t}"><b>${t.slice(0, 3)}</b>${fmt(c.traits[t])}</i>`).join('')}</span>
        <span class="charexp">${c.experiences.map((e) =>
          `<em>${esc(e.name)} +${e.bonus ?? 2}</em>`).join('')}</span>`;
      card.addEventListener('click', () => this.game.start(c));
      grid.appendChild(card);
    }
    this.el.choices.appendChild(grid);
  }

  /* ---------- scene rendering ---------- */

  showScene(scene, chapter, state) {
    this.el.stage.dataset.mode = 'scene';
    this.el.chapterTitle.textContent = chapter ? chapter.title : '';
    this.el.sceneTitle.textContent = scene.title ? render(scene.title, state) : '';

    this.renderScenery(scene, chapter, state);

    // prose
    this.el.prose.innerHTML = '';
    const paras = visibleText(scene.text, state);
    paras.forEach((p, i) => {
      const node = document.createElement('p');
      node.className = p.startsWith('>') ? 'readaloud' : '';
      node.innerHTML = markup(p.replace(/^>\s*/, ''));
      node.style.animationDelay = `${Math.min(i * 90, 600)}ms`;
      this.el.prose.appendChild(node);
    });

    if (scene.aside) {
      const a = document.createElement('div');
      a.className = 'aside';
      a.innerHTML = markup(render(scene.aside, state));
      this.el.prose.appendChild(a);
    }

    this.renderChoices(scene, state);
    this.renderSheet(state);
    this.el.stage.scrollTo({ top: 0, behavior: 'smooth' });
  }

  renderChoices(scene, state) {
    this.el.choices.innerHTML = '';

    const choices = availableChoices(scene, state);

    if (!choices.length && scene.goto) {
      this.addButton(scene.continueText || 'Go on', () => this.game.go(scene.goto), { kind: 'primary' });
      return;
    }

    for (const c of choices) {
      if (c.locked) {
        const b = this.addButton(render(c.text, state), null, { kind: 'locked' });
        if (c.lockedText) {
          const n = document.createElement('span');
          n.className = 'lockednote';
          n.textContent = render(c.lockedText, state);
          b.appendChild(n);
        }
        continue;
      }

      const label = render(c.text, state);
      const btn = this.addButton(label, () => this.game.choose(c), {
        kind: c.roll ? 'roll' : 'normal'
      });

      if (c.roll) {
        const tag = document.createElement('span');
        tag.className = 'rolltag';
        const mod = traitMod(state, c.roll.trait);
        tag.textContent = `${cap(c.roll.trait)} ${mod >= 0 ? '+' : ''}${mod} vs ${c.roll.difficulty}`;
        btn.appendChild(tag);
      }
      if (c.note) {
        const n = document.createElement('span');
        n.className = 'choicenote';
        n.textContent = render(c.note, state);
        btn.appendChild(n);
      }
    }
  }

  /* ---------- the duality roll ---------- */

  async showRoll(result, state) {
    const omen = result.system === 'omen';
    const box = document.createElement('div');
    box.className = 'rollbox' + (omen ? ' rollbox--omen' : '');
    box.innerHTML = omen ? `
      <div class="dice">
        <div class="die action"><span>—</span><label>d20</label></div>
        <div class="die omen"><span>—</span><label>Omen</label></div>
      </div>
      <p class="rollsum"></p><p class="rolllabel"></p>`
      : `
      <div class="dice">
        <div class="die hope"><span>—</span><label>Hope</label></div>
        <div class="die fear"><span>—</span><label>Fear</label></div>
      </div>
      <p class="rollsum"></p><p class="rolllabel"></p>`;

    this.el.choices.innerHTML = '';
    this.el.choices.appendChild(box);

    const [aEl, bEl] = box.querySelectorAll('.die span');
    const tumble = (node, final, sides) => new Promise((res) => {
      let n = 0;
      const iv = setInterval(() => {
        node.textContent = 1 + Math.floor(Math.random() * sides);
        if (++n > 11) { clearInterval(iv); node.textContent = final; res(); }
      }, 55);
    });

    await Promise.all(omen
      ? [tumble(aEl, result.face, 20), tumble(bEl, result.omen, 6)]
      : [tumble(aEl, result.hope, 12), tumble(bEl, result.fear, 12)]);

    const dice = box.querySelectorAll('.die');
    if (omen) {
      dice[0].classList.toggle('winner', result.success);
      dice[0].classList.toggle('loser', !result.success);
      dice[1].classList.toggle('winner', result.fair);
      dice[1].classList.toggle('loser', !result.fair);
      if (result.triumph) box.classList.add('crit');
      if (result.ruin) box.classList.add('ruin');
    } else {
      dice[0].classList.toggle('winner', result.withHope && !result.crit);
      dice[1].classList.toggle('winner', !result.withHope && !result.crit);
      if (result.crit) box.classList.add('crit');
    }

    const sign = (n) => `${n >= 0 ? '+' : '\u2212'} ${Math.abs(n)}`;
    const head = omen
      ? `${result.face}${result.modifier ? ' ' + sign(result.modifier) : ''} = ${result.total}`
      : `${result.hope} + ${result.fear}${result.modifier ? ' ' + sign(result.modifier) : ''} = ${result.total}`;
    const bits = [head];
    if (result.bonus) bits.push(`+${result.bonus} adv`);
    if (result.penalty) bits.push(`\u2212${result.penalty} dis`);
    box.querySelector('.rollsum').textContent =
      `${bits.join(' ')}  \u00b7  difficulty ${result.difficulty}`;

    const lab = box.querySelector('.rolllabel');
    lab.textContent = result.label;
    lab.className = 'rolllabel ' + (result.ruin ? 'bad'
      : (result.crit || result.triumph) ? 'crit'
      : result.success ? 'good' : 'bad');

    await wait(750);
  }

  /* ---------- character sheet rail ---------- */

  renderSheet(s) {
    this.el.hope.parentElement.querySelector('label').textContent = this.statName('hope');
    this.el.fear.parentElement.querySelector('label').textContent = this.statName('fear');
    this.el.stress.parentElement.querySelector('label').textContent = this.statName('stress');
    this.el.hp.parentElement.querySelector('label').textContent = this.statName('hp');
    this.el.hope.textContent = s.hope;
    this.el.fear.textContent = s.fear;
    this.el.stress.textContent = `${s.stress}/${s.maxStress}`;
    this.el.hp.textContent = `${s.hp}/${s.maxHp}`;

    this.el.hope.parentElement.classList.toggle('full', s.hope >= 6);
    this.el.fear.parentElement.classList.toggle('full', s.fear >= 6);
    this.el.stress.parentElement.classList.toggle('danger', s.stress >= s.maxStress - 1);
    this.el.hp.parentElement.classList.toggle('danger', s.hp >= s.maxHp - 1);

    const section = (title, body) => body
      ? `<section><h3>${title}</h3>${body}</section>` : '';

    this.el.sheet.innerHTML = `
      <header class="sheethead">
        <h2>${esc(s.name)}</h2>
        <p>${TRAITS.map((t) => `<i><b>${t.slice(0, 3)}</b>${fmt(s.traits[t])}</i>`).join('')}</p>
      </header>
      ${section('Experiences', s.experiences.map((e) =>
        `<p class="exp">${esc(e.name)} <b>+${e.bonus ?? 2}</b></p>`).join(''))}
      ${section('With you', (s.companions || []).length
        ? s.companions.map((c) => this.companionLine(c)).join('')
        : '')}
      ${section('Carried', s.inventory.length
        ? s.inventory.map((i) => `<p class="item">${esc(i.replace(/_/g, ' '))}</p>`).join('')
        : '')}
      ${section('Recollections', s.recollections.length
        ? s.recollections.map((r) =>
          `<p class="card-rec" title="${esc(r.text || '')}">“${esc(r.label)}”</p>`).join('')
        : '')}
      ${section('Sold to the carnival', s.whispers.length
        ? s.whispers.map((w) => `<p class="whisper">“${esc(w.label)}”</p>`).join('')
        : '')}
      ${section('Held by Mourncross', s.surrendered.length
        ? s.surrendered.map((r) => `<p class="gone">“${esc(r.label)}”</p>`).join('')
        : '')}`;
  }

  /** A companion you haven't fought beside yet shows only an impression. */
  companionLine(entry) {
    const d = this.companionData[entry.id];
    if (!d) return '';
    if (!entry.revealed) {
      return `<p class="comp comp--hidden"><b>${esc(d.name)}</b>` +
why(d) + `</p>`;
    }
    return `<p class="comp"><b>${esc(d.name)}</b><i>${esc(d.title || '')}</i>` +
      (d.abilities || []).map((a) => `<em>${esc(a.name)}</em>`).join('') + `</p>`;
  }

  /* ---------- feedback ---------- */

  notes(list) {
    if (!list || !list.length) return;
    this.el.notes.innerHTML = list.map((n) => `<li>${esc(n)}</li>`).join('');
    this.el.notes.classList.add('show');
    clearTimeout(this._noteTimer);
    this._noteTimer = setTimeout(() => this.el.notes.classList.remove('show'), 5200);
  }

  toast(msg) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.el.toast.classList.remove('show'), 2600);
  }

  showEnding(ending, state) {
    this.el.stage.dataset.mode = 'ending';
    this.hideScenery();
    this.el.chapterTitle.textContent = 'An ending';
    this.el.sceneTitle.textContent = ending.title;

    this.el.prose.innerHTML = `<div class="endingcard">
      ${visibleText(ending.text, state).map((p) =>
        `<p class="${p.startsWith('>') ? 'readaloud' : ''}">${markup(p.replace(/^>\s*/, ''))}</p>`).join('')}
      ${ending.epitaph ? `<blockquote class="epitaph">${markup(render(ending.epitaph, state))}</blockquote>` : ''}
    </div>`;

    this.el.choices.innerHTML = '';
    this.addButton('Begin again', () => this.game.reset(), { kind: 'primary' });
    this.renderSheet(state);
  }

  showError(title, html) {
    this.el.stage.dataset.mode = 'error';
    this.hideScenery();
    this.el.sceneTitle.textContent = title;
    this.el.chapterTitle.textContent = '';
    this.el.prose.innerHTML = `<div class="errorcard">${html}</div>`;
    this.el.choices.innerHTML = '';
  }

  /* ---------- helpers ---------- */

  addButton(label, onClick, { kind = 'normal' } = {}) {
    const b = document.createElement('button');
    b.className = `choice choice--${kind}`;
    const span = document.createElement('span');
    span.className = 'choicelabel';
    span.innerHTML = markup(label);
    b.appendChild(span);
    if (onClick) b.addEventListener('click', onClick, { once: true });
    else b.disabled = true;
    this.el.choices.appendChild(b);
    return b;
  }
}

/* ---------- text helpers ---------- */

const why = (d) => `<i>${esc(d.epithet || 'you know nothing about them')}</i>`;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Tiny markdown: *italic*, **bold**, —em dashes kept as typed. */
function markup(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (n) => `${(n ?? 0) >= 0 ? '+' : ''}${n ?? 0}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export { rollDuality };
