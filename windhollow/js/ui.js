/* 바람골 농장 — 화면 UI: 대화창, 목록 창, 소지품, 일시정지 메뉴, HUD */
'use strict';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(n).toLocaleString('ko-KR');
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// *강조* 표시를 span으로
function markup(s) { return esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>'); }

const HEART_L = 'M8 14C8 14 0 9 0 4.5C0 2 2 0 4.2 0C6 0 7.3 1.3 8 2.6Z';
const HEART_R = 'M8 2.6C8.7 1.3 10 0 11.8 0C14 0 16 2 16 4.5C16 9 8 14 8 14Z';

const UI = (() => {
  const stack = [];
  let root;

  function push(m) { stack.push(m); if (m.el && !m.el.parentNode) root.appendChild(m.el); if (m.onShow) m.onShow(); }
  function pop(m) {
    const i = stack.indexOf(m); if (i >= 0) stack.splice(i, 1);
    if (m.el && m.el.parentNode && !m.keepEl) m.el.remove();
    INPUT.clear();
  }
  const top = () => stack[stack.length - 1];

  // ---------- 대화창 ----------
  const D = {};
  function initDialog() {
    D.el = $('dialog'); D.name = D.el.querySelector('.dlg-name'); D.text = D.el.querySelector('.dlg-text');
    D.choices = D.el.querySelector('.dlg-choices'); D.next = D.el.querySelector('.dlg-next');
    D.el.addEventListener('pointerdown', (e) => {
      const m = top(); if (!m || !m.isDialog) return;
      const li = e.target.closest('li');
      if (li && m.choicesShown) { m.sel = +li.dataset.i; m.render(); m.tapChoice = true; }
      else m.tap = true;
      e.preventDefault();
    });
  }
  function parsePage(s) {
    const segs = []; let hl = false;
    for (const part of String(s).split('*')) { if (part) segs.push({ t: part, hl }); hl = !hl; }
    return segs;
  }
  function say(pages, opts = {}) {
    if (!Array.isArray(pages)) pages = [pages];
    pages = pages.map((p) => String(p).replace(/\{name\}/g, S ? S.name : ''));
    return new Promise((resolve) => {
      const m = {
        isDialog: true, el: null, page: 0, n: 0, sel: opts.def || 0,
        segs: parsePage(pages[0]), total: 0, choicesShown: false, blipT: 0,
        onShow() { D.el.hidden = false; D.name.hidden = !opts.name; D.name.textContent = opts.name || ''; D.el.classList.toggle('sys', !opts.name); this.setPage(0); },
        setPage(i) { this.page = i; this.segs = parsePage(pages[i]); this.total = this.segs.reduce((a, s) => a + s.t.length, 0); this.n = 0; this.choicesShown = false; D.choices.innerHTML = ''; D.choices.hidden = true; this.render(); },
        render() {
          let left = Math.floor(this.n), html = '';
          for (const s of this.segs) {
            if (left <= 0) break;
            const t = s.t.slice(0, left); left -= t.length;
            const h = esc(t).replace(/\n/g, '<br>');
            html += s.hl ? `<em>${h}</em>` : h;
          }
          D.text.innerHTML = html;
          const full = this.n >= this.total;
          const last = this.page === pages.length - 1;
          D.next.hidden = !full || (last && opts.choices);
          D.next.classList.toggle('end', last);
          if (full && last && opts.choices && !this.choicesShown) {
            this.choicesShown = true; D.choices.hidden = false;
            D.choices.innerHTML = opts.choices.map((c, i) => `<li data-i="${i}">${esc(c)}</li>`).join('');
          }
          if (this.choicesShown) [...D.choices.children].forEach((li, i) => li.classList.toggle('sel', i === this.sel));
        },
        handle(dt) {
          const adv = INPUT.pressed('A') || INPUT.pressed('B') || this.tap;
          const tapC = this.tapChoice; this.tap = false; this.tapChoice = false;
          if (this.n < this.total) {
            const before = Math.floor(this.n);
            this.n = adv ? this.total : Math.min(this.total, this.n + dt * (opts.speed || 42));
            if (Math.floor(this.n) !== before) { this.blipT -= 1; if (this.blipT <= 0) { AUDIO.sfx('blip'); this.blipT = 2; } }
            this.render();
            return;
          }
          if (this.choicesShown) {
            const nav = INPUT.pad.nav;
            if (nav === 'up' || nav === 'down') { this.sel = (this.sel + (nav === 'down' ? 1 : -1) + opts.choices.length) % opts.choices.length; AUDIO.sfx('cursor'); this.render(); }
            if (INPUT.pressed('A') || tapC) { AUDIO.sfx('select'); finish(this.sel); }
            else if (INPUT.pressed('B') && opts.cancel != null) { AUDIO.sfx('cancel'); finish(opts.cancel); }
            return;
          }
          if (adv) {
            if (this.page < pages.length - 1) { AUDIO.sfx('cursor'); this.setPage(this.page + 1); }
            else finish(-1);
          }
        },
      };
      function finish(v) { D.el.hidden = true; pop(m); resolve(v); }
      push(m);
    });
  }
  const ask = (text, choices, opts = {}) => say(text, Object.assign({ choices, cancel: choices.length - 1 }, opts));

  // ---------- 알림 ----------
  const toasts = {};
  function toast(text, icon, key) {
    const box = $('toasts');
    if (key && toasts[key] && toasts[key].el.isConnected) {
      const t = toasts[key]; t.n += 1; t.el.querySelector('span').innerHTML = markup(text.replace('{n}', t.n));
      clearTimeout(t.timer); t.el.classList.remove('out');
      t.timer = setTimeout(() => out(t), 2600); return;
    }
    const e = el('div', 'toast');
    e.innerHTML = (icon ? `<img alt="" src="${icon}">` : '') + `<span>${markup(text.replace('{n}', 1))}</span>`;
    box.appendChild(e);
    while (box.children.length > 5) box.firstChild.remove();
    const t = { el: e, n: 1 };
    t.timer = setTimeout(() => out(t), 2600);
    if (key) toasts[key] = t;
  }
  function out(t) { t.el.classList.add('out'); setTimeout(() => t.el.remove(), 400); }

  function banner(main, sub, dur = 2600) {
    const b = $('banner');
    b.querySelector('.b-main').textContent = main; b.querySelector('.b-sub').textContent = sub || '';
    b.hidden = false; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(b._t); b._t = setTimeout(() => { b.hidden = true; }, dur);
  }
  function areaCard(name) {
    const a = $('areaCard'); a.textContent = name;
    a.hidden = false; a.classList.remove('show'); void a.offsetWidth; a.classList.add('show');
    clearTimeout(a._t); a._t = setTimeout(() => { a.hidden = true; }, 2800);
  }
  function fade(to, dur = 0.5) {
    const f = $('fade');
    f.style.transitionDuration = dur + 's';
    f.classList.toggle('on', !!to);
    return new Promise((r) => setTimeout(r, dur * 1000 + 30));
  }
  let lbCount = 0;
  function letterbox(on) { lbCount = Math.max(0, lbCount + (on ? 1 : -1)); document.body.classList.toggle('lb', lbCount > 0); }

  // ---------- 목록 창 (상점, 대장간, 꾸러미, 게시판) ----------
  function list(o) {
    return new Promise((resolve) => {
      const e = el('div', 'modal');
      const p = el('div', 'panel list-panel');
      p.innerHTML = `<header><h2>${esc(o.title)}</h2><div class="sub"></div></header><ul class="rows"></ul><div class="detail"></div><footer><span class="hint"></span><button class="x" type="button">닫기</button></footer>`;
      e.appendChild(p);
      const rowsEl = p.querySelector('.rows'), subEl = p.querySelector('.sub'), detEl = p.querySelector('.detail');
      p.querySelector('.hint').textContent = o.hint || (o.qty ? 'A 고르기 · ◀▶ 수량 · B 닫기' : 'A 고르기 · B 닫기');
      const m = {
        el: e, sel: 0, qty: 1, rows: [],
        refresh() {
          this.rows = o.rows();
          if (this.sel >= this.rows.length) this.sel = Math.max(0, this.rows.length - 1);
          subEl.textContent = o.sub ? o.sub() : '';
          rowsEl.innerHTML = this.rows.map((r, i) => `<li class="row${r.disabled ? ' dis' : ''}${r.done ? ' done' : ''}" data-i="${i}">
              ${r.icon ? `<img alt="" src="${r.icon}">` : '<i class="noicon"></i>'}
              <div class="rname">${esc(r.name)}${r.small ? `<small>${markup(r.small)}</small>` : ''}</div>
              <div class="rright">${r.right != null ? esc(r.right) : ''}</div></li>`).join('');
          this.paint();
        },
        paint() {
          [...rowsEl.children].forEach((li, i) => li.classList.toggle('sel', i === this.sel));
          const r = this.rows[this.sel];
          detEl.innerHTML = r ? markup(r.desc || '') + (o.qty && r.price != null && !r.single ? `<span class="qty">수량 ◀ ${this.qty} ▶ · ${fmt(r.price * this.qty)}G</span>` : '') : '';
          const s = rowsEl.children[this.sel]; if (s) s.scrollIntoView({ block: 'nearest' });
        },
        async choose() {
          const r = this.rows[this.sel]; if (!r) return;
          if (r.disabled) { AUDIO.sfx('error'); if (r.why) toast(r.why); return; }
          this.busy = true;
          const res = await o.onSelect(r, r.single ? 1 : this.qty, m);
          this.busy = false;
          if (res === 'close') close(); else if (stack.includes(m)) this.refresh();
        },
        handle() {
          if (this.busy) return;
          const nav = INPUT.pad.nav;
          if (nav === 'up' || nav === 'down') { if (this.rows.length) { this.sel = (this.sel + (nav === 'down' ? 1 : -1) + this.rows.length) % this.rows.length; AUDIO.sfx('cursor'); this.qty = 1; this.paint(); } }
          if (o.qty && (nav === 'left' || nav === 'right')) { this.qty = clamp(this.qty + (nav === 'right' ? (this.qty >= 5 ? 5 : 1) : (this.qty > 5 ? -5 : -1)), 1, 99); AUDIO.sfx('cursor'); this.paint(); }
          if (INPUT.pressed('A')) this.choose();
          else if (INPUT.pressed('B') || INPUT.pressed('START')) close();
        },
      };
      function close() { AUDIO.sfx('close'); pop(m); resolve(); }
      rowsEl.addEventListener('click', (ev) => { const li = ev.target.closest('li'); if (!li || m.busy || top() !== m) return; const i = +li.dataset.i; if (i === m.sel) m.choose(); else { m.sel = i; m.qty = 1; m.paint(); AUDIO.sfx('cursor'); } });
      p.querySelector('.x').addEventListener('click', () => { if (top() === m) close(); });
      AUDIO.sfx('open');
      push(m); m.refresh();
    });
  }

  // ---------- 소지품 격자 ----------
  function slotHTML(it, extra = '') {
    if (!it) return `<div class="slot empty">${extra}</div>`;
    return `<div class="slot"><img alt="" src="${iconFor(it.id)}">${it.n > 1 ? `<b>${it.n}</b>` : ''}${extra}</div>`;
  }
  function pick(o) {
    return new Promise((resolve) => {
      const e = el('div', 'modal');
      const p = el('div', 'panel grid-panel');
      p.innerHTML = `<header><h2>${esc(o.title)}</h2><div class="sub"></div></header><div class="grid"></div><div class="detail"></div><footer><span class="hint">${esc(o.hint || 'A 고르기 · B 닫기')}</span><button class="x" type="button">닫기</button></footer>`;
      e.appendChild(p);
      const grid = p.querySelector('.grid'), det = p.querySelector('.detail'), sub = p.querySelector('.sub');
      const COLS = 9;
      const m = {
        el: e, sel: 0,
        refresh() {
          grid.innerHTML = S.inv.map((it, i) => slotHTML(it).replace('class="slot', `data-i="${i}" class="slot${it && o.filter && !o.filter(it) ? ' dim' : ''}`)).join('');
          sub.textContent = o.sub ? o.sub() : '';
          this.paint();
        },
        paint() {
          [...grid.children].forEach((c, i) => c.classList.toggle('sel', i === this.sel));
          const it = S.inv[this.sel];
          det.innerHTML = it ? `<strong>${esc(ITEMS[it.id].name)}</strong> ${o.detail ? markup(o.detail(it)) : markup(ITEMS[it.id].desc || '')}` : '';
        },
        async choose() {
          const it = S.inv[this.sel];
          if (!it || (o.filter && !o.filter(it))) { AUDIO.sfx('error'); return; }
          if (!o.onPick) { AUDIO.sfx('select'); pop(m); resolve(this.sel); return; }
          this.busy = true;
          const r = await o.onPick(this.sel, it);
          this.busy = false;
          if (r === 'close' || !o.keepOpen) close(r); else this.refresh();
        },
        handle() {
          if (this.busy) return;
          const nav = INPUT.pad.nav, N = S.inv.length;
          if (nav) {
            const d = { left: -1, right: 1, up: -COLS, down: COLS }[nav];
            this.sel = (this.sel + d + N) % N; AUDIO.sfx('cursor'); this.paint();
          }
          if (INPUT.pressed('A')) this.choose();
          else if (INPUT.pressed('B') || INPUT.pressed('START')) close(-1);
        },
      };
      function close(v) { AUDIO.sfx('close'); pop(m); resolve(v); }
      grid.addEventListener('click', (ev) => { const c = ev.target.closest('.slot'); if (!c || m.busy || top() !== m) return; const i = +c.dataset.i; if (i === m.sel) m.choose(); else { m.sel = i; m.paint(); AUDIO.sfx('cursor'); } });
      p.querySelector('.x').addEventListener('click', () => { if (top() === m) close(-1); });
      AUDIO.sfx('open');
      push(m); m.refresh();
    });
  }

  // ---------- 하루 정산 ----------
  function summary(rows, total, extra) {
    return new Promise((resolve) => {
      const e = el('div', 'modal dark');
      const p = el('div', 'panel summary-panel');
      p.innerHTML = `<header><h2>오늘의 출하</h2><div class="sub">${esc(extra || '')}</div></header>
        <ul class="ship">${rows.length ? rows.map((r) => `<li><img alt="" src="${iconFor(r.id)}"><span>${esc(ITEMS[r.id].name)} × ${r.n}</span><b>${fmt(r.n * ITEMS[r.id].sell)}G</b></li>`).join('') : '<li class="none">출하한 물건이 없어요.</li>'}</ul>
        <div class="total"><span>합계</span><b>${fmt(total)}G</b></div>
        <footer><span class="hint">A 계속</span><button class="x" type="button">계속</button></footer>`;
      e.appendChild(p);
      const m = { el: e, t: 0, handle(dt) { this.t += dt; if (this.t > 0.4 && (INPUT.pressed('A') || INPUT.pressed('START'))) done(); } };
      function done() { AUDIO.sfx('select'); pop(m); resolve(); }
      p.querySelector('.x').addEventListener('click', () => { if (top() === m) done(); });
      if (total > 0) AUDIO.sfx('coin');
      push(m);
    });
  }

  // ---------- 낚시 미니게임 ----------
  function fishing(fish, rodLvl) {
    return new Promise((resolve) => {
      const e = el('div', 'modal clear');
      const p = el('div', 'fish-panel');
      p.innerHTML = '<canvas width="120" height="300"></canvas><div class="fish-hint">A를 누르고 있으면 초록 막대가 올라가요.<br>물고기를 막대 안에 붙잡아 두세요!</div>';
      e.appendChild(p);
      const cv = p.querySelector('canvas'), ctx = cv.getContext('2d');
      const H = 260, top0 = 20;
      const zoneH = 62 + rodLvl * 14;
      let zone = H - zoneH, zv = 0, fy = H * 0.6, ftarget = H * 0.5, ft = 0, prog = 0.32, t = 0, holdTap = false;
      const diff = fish.diff;
      p.addEventListener('pointerdown', (ev) => { holdTap = true; ev.preventDefault(); });
      p.addEventListener('pointerup', () => { holdTap = false; });
      p.addEventListener('pointercancel', () => { holdTap = false; });
      const m = {
        el: e,
        handle(dt) {
          t += dt;
          const hold = INPUT.held('A') || INPUT.held('B') || holdTap || ['CL', 'CD', 'CR'].some((b) => INPUT.held(b));
          zv += (hold ? -520 : 420) * dt; zv *= 0.985;
          zone += zv * dt;
          if (zone < 0) { zone = 0; zv = Math.max(0, zv) * 0.3; }
          if (zone > H - zoneH) { zone = H - zoneH; zv = Math.min(0, zv) * -0.25; }
          ft -= dt;
          if (ft <= 0) { ft = lerp(1.1, 0.35, diff) * (0.6 + Math.random() * 0.8); ftarget = 10 + Math.random() * (H - 20); }
          fy += (ftarget - fy) * Math.min(1, dt * lerp(1.6, 5.5, diff));
          fy += Math.sin(t * 9) * diff * 0.8;
          fy = clamp(fy, 8, H - 8);
          const inZone = fy > zone && fy < zone + zoneH;
          prog += (inZone ? 0.34 : -lerp(0.12, 0.26, diff)) * dt;
          if (inZone && Math.random() < 0.15) AUDIO.sfx('reel');
          draw(inZone);
          if (prog >= 1) end(true); else if (prog <= 0) end(false);
        },
      };
      function draw(inZone) {
        ctx.clearRect(0, 0, 120, 300);
        ctx.fillStyle = 'rgba(10,14,30,.85)'; ctx.fillRect(14, top0 - 6, 52, H + 12);
        ctx.strokeStyle = '#c9a64a'; ctx.lineWidth = 3; ctx.strokeRect(14, top0 - 6, 52, H + 12);
        ctx.fillStyle = '#1f3a6a'; ctx.fillRect(22, top0, 36, H);
        ctx.fillStyle = inZone ? '#7be06a' : '#4fae4a'; ctx.fillRect(22, top0 + zone, 36, zoneH);
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(22, top0 + zone, 36, 4);
        // 물고기
        const y = top0 + fy;
        ctx.fillStyle = '#' + fish.c1.toString(16).padStart(6, '0');
        ctx.beginPath(); ctx.ellipse(40, y, 11, 6, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(29, y); ctx.lineTo(22, y - 6); ctx.lineTo(22, y + 6); ctx.fill();
        ctx.fillStyle = '#111'; ctx.fillRect(45, y - 2, 2, 2);
        // 진행 막대
        ctx.fillStyle = 'rgba(10,14,30,.85)'; ctx.fillRect(76, top0 - 6, 22, H + 12);
        ctx.strokeStyle = '#c9a64a'; ctx.strokeRect(76, top0 - 6, 22, H + 12);
        const ph = H * clamp(prog, 0, 1);
        ctx.fillStyle = prog > 0.66 ? '#7be06a' : prog > 0.33 ? '#f2c94c' : '#e8543a';
        ctx.fillRect(81, top0 + H - ph, 12, ph);
      }
      function end(ok) { pop(m); resolve(ok); }
      push(m);
    });
  }

  // ---------- 일시정지 메뉴 ----------
  const TABS = ['소지품', '지도', '종탑', '주민', '설정'];
  function openMenu(startTab = 0) {
    return new Promise((resolve) => {
      const e = el('div', 'modal');
      const p = el('div', 'panel menu-panel');
      p.innerHTML = `<header class="tabs"><button class="tz" type="button" aria-label="이전 탭">◀ Z</button><nav></nav><button class="tr" type="button" aria-label="다음 탭">X ▶</button></header><div class="menu-body"></div><div class="detail"></div><footer><span class="hint"></span><button class="x" type="button">닫기</button></footer>`;
      e.appendChild(p);
      const nav = p.querySelector('nav'), body = p.querySelector('.menu-body'), det = p.querySelector('.detail'), hint = p.querySelector('.hint');
      nav.innerHTML = TABS.map((t, i) => `<button type="button" data-i="${i}">${t}</button>`).join('');
      const m = {
        el: e, tab: startTab, sel: 0, setSel: 0,
        go(i) { this.tab = (i + TABS.length) % TABS.length; this.sel = 0; this.setSel = 0; AUDIO.sfx('open'); this.render(); },
        render() {
          [...nav.children].forEach((b, i) => b.classList.toggle('on', i === this.tab));
          body.className = 'menu-body tab' + this.tab;
          det.innerHTML = '';
          [renderItems, renderMap, renderBell, renderPeople, renderSettings][this.tab].call(this);
        },
        handle(dt) {
          if (this.busy) return;
          if (INPUT.pressed('Z')) return this.go(this.tab - 1);
          if (INPUT.pressed('R')) return this.go(this.tab + 1);
          if (INPUT.pressed('START') || INPUT.pressed('B')) return close();
          const n = INPUT.pad.nav;
          if (this.tab === 0) itemsInput.call(this, n);
          else if (this.tab === 4) settingsInput.call(this, n);
          else if (n === 'left') this.go(this.tab - 1); else if (n === 'right') this.go(this.tab + 1);
        },
      };
      // --- 소지품 ---
      const COLS = 9;
      function cells() { return TOOL_ORDER.length + S.inv.length; }
      function cellId(i) { return i < TOOL_ORDER.length ? { tool: TOOL_ORDER[i] } : { slot: i - TOOL_ORDER.length }; }
      function cTag(id) { const k = S.c.indexOf(id); return k >= 0 ? `<i class="ctag">${['◀', '▼', '▶'][k]}</i>` : ''; }
      function renderItems() {
        hint.textContent = 'C◀▼▶ (1·2·3) 버튼에 지정 · A 먹기/보기 · Z X 탭';
        let h = '<div class="tools">';
        TOOL_ORDER.forEach((t, i) => {
          const lv = S.tools[t];
          if (lv === -2) h += `<div class="slot empty" data-c="${i}"></div>`;
          else h += `<div class="slot tool lv${Math.max(0, lv)}${lv === -1 ? ' away' : ''}" data-c="${i}"><img alt="" src="${iconFor(t, Math.max(0, lv))}">${cTag(t)}</div>`;
        });
        h += '</div><div class="grid">';
        S.inv.forEach((it, i) => { h += slotHTML(it, it ? cTag(it.id) : '').replace('class="slot', `data-c="${i + TOOL_ORDER.length}" class="slot`); });
        h += '</div>';
        body.innerHTML = h;
        body.querySelectorAll('[data-c]').forEach((c) => c.addEventListener('click', () => { const i = +c.dataset.c; if (i === m.sel) itemAction(); else { m.sel = i; paintItems(); AUDIO.sfx('cursor'); } }));
        paintItems();
      }
      function paintItems() {
        body.querySelectorAll('[data-c]').forEach((c) => c.classList.toggle('sel', +c.dataset.c === m.sel));
        const c = cellId(m.sel);
        if (c.tool) {
          const lv = S.tools[c.tool];
          if (lv === -2) det.innerHTML = '<span class="muted">아직 가지고 있지 않은 도구예요.</span>';
          else det.innerHTML = `<strong>${esc(toolName(c.tool))}</strong> ${esc(TOOLS[c.tool].desc)}${lv === -1 ? ' <em>(대장간에 맡김)</em>' : ''}${c.tool === 'can' ? ` <span class="muted">물 ${S.water}/${CAN_CAPACITY[Math.max(0, lv)]}</span>` : ''}`;
        } else {
          const it = S.inv[c.slot];
          det.innerHTML = it ? `<strong>${esc(ITEMS[it.id].name)}</strong> ${markup(ITEMS[it.id].desc || '')}${ITEMS[it.id].sell ? ` <span class="muted">판매가 ${ITEMS[it.id].sell}G</span>` : ''}${ITEMS[it.id].energy ? ` <span class="muted">· 먹으면 기력 +${ITEMS[it.id].energy}</span>` : ''}` : '';
        }
        const s = body.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
      }
      async function itemAction() {
        const c = cellId(m.sel);
        if (c.slot == null) return;
        const it = S.inv[c.slot]; if (!it) return;
        const def = ITEMS[it.id];
        if (def.energy) {
          m.busy = true;
          const r = await ask(`${josa(def.name, '을', '를')} 먹을까요?`, ['먹는다', '그만둔다']);
          m.busy = false;
          if (r === 0) { eatItem(it.id); renderItems(); }
        } else AUDIO.sfx('error');
      }
      function itemsInput(n) {
        const N = cells(), T = TOOL_ORDER.length;
        if (n) {
          let s = m.sel;
          if (s < T) { if (n === 'left') s = s > 0 ? s - 1 : s; else if (n === 'right') s = s < T - 1 ? s + 1 : s; else if (n === 'down') s = T + Math.min(s, COLS - 1); else if (n === 'up') { /* 맨 위 */ } }
          else { const g = s - T; if (n === 'left') s = g % COLS ? s - 1 : s; else if (n === 'right') s = (g % COLS < COLS - 1 && s < N - 1) ? s + 1 : s; else if (n === 'up') s = g >= COLS ? s - COLS : Math.min(g, T - 1); else if (n === 'down') s = s + COLS < N ? s + COLS : s; }
          if (s !== m.sel) { m.sel = s; AUDIO.sfx('cursor'); paintItems(); }
        }
        ['CL', 'CD', 'CR'].forEach((b, k) => {
          if (!INPUT.pressed(b)) return;
          const c = cellId(m.sel);
          const id = c.tool ? (S.tools[c.tool] === -2 ? null : c.tool) : (S.inv[c.slot] ? S.inv[c.slot].id : null);
          if (!id) { AUDIO.sfx('error'); return; }
          assignC(k, id); AUDIO.sfx('select'); renderItems();
        });
        if (INPUT.pressed('A')) itemAction();
      }
      // --- 지도 ---
      function renderMap() {
        hint.textContent = 'Z X 또는 ◀▶ 탭 바꾸기';
        body.innerHTML = '<canvas class="map" width="440" height="410"></canvas>';
        const cv = body.querySelector('canvas'), ctx = cv.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        const mp = WORLD.map; if (!mp) return;
        ctx.drawImage(mp, 0, 0, 440, 410);
        const k = 440 / 220;
        const P2 = (x, z) => { const [a, b] = mp.toPx(x, z); return [a * k, b * k * (410 / 440)]; };
        ctx.font = '15px "Do Hyeon", sans-serif'; ctx.textAlign = 'center';
        const label = (t, x, z) => { const [a, b] = P2(x, z); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,12,24,.85)'; ctx.strokeText(t, a, b); ctx.fillStyle = '#fff8e0'; ctx.fillText(t, a, b); };
        label(S.farm, -30, 6); label('바람골 마을', 32, 14); label('북쪽 숲', -26, -34); label('숲속 연못', -14, -49); label('채석장', 42, -48); label('남쪽 강', 20, 44);
        label('잡화점', 22, -17); label('대장간', 43, -17); label('종탑', 32, -5);
        for (const [id, n] of Object.entries(NPC_RT)) {
          if (n.hidden) continue;
          const [a, b] = P2(n.x, n.z); ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.arc(a, b, 4, 0, 7); ctx.fill();
        }
        const [px, pz] = P2(P.x, P.z);
        ctx.save(); ctx.translate(px, pz); ctx.rotate(-P.rot + Math.PI);
        ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        det.innerHTML = `지금 있는 곳: <strong>${esc(WORLD.REGION_NAME[WORLD.region(P.x, P.z)])}</strong> <span class="muted">· 하늘색 점은 주민이에요.</span>`;
      }
      // --- 종탑 (꾸러미 / 부탁 / 기록) ---
      function renderBell() {
        hint.textContent = 'Z X 또는 ◀▶ 탭 바꾸기';
        const done = S.bundlesDone.length;
        let h = `<div class="bell-head"><b>바람의 종 복원</b><span>${done} / ${BUNDLES.length}</span><i style="--p:${done / BUNDLES.length}"></i></div><ul class="bundles">`;
        for (const b of BUNDLES) {
          const st = S.bundles[b.id] || {};
          const fin = S.bundlesDone.includes(b.id);
          h += `<li class="${fin ? 'fin' : ''}"><strong>${esc(b.name)}</strong><span>${b.items.map(([id, n]) => `<em class="${st[id] ? 'ok' : ''}"><img alt="" src="${iconFor(id)}">${esc(ITEMS[id].name)} ${n}</em>`).join('')}</span></li>`;
        }
        h += '</ul>';
        const rq = S.req;
        h += `<div class="req"><b>게시판 부탁</b> ${rq ? `${esc(NPCS[rq.npc].name)}에게 ${esc(ITEMS[rq.item].name)} ${rq.n}개 · ${Math.max(0, rq.due - absDay())}일 남음 <span class="muted">(가진 수 ${countItem(rq.item)})</span>` : '<span class="muted">맡은 부탁이 없어요. 마을 게시판을 확인해 보세요.</span>'}</div>`;
        h += `<div class="stats"><span>번 돈 <b>${fmt(S.stats.earned)}G</b></span><span>수확 <b>${S.stats.crops}</b></span><span>물고기 <b>${S.stats.fish}</b></span><span>슬라임 <b>${S.stats.slimes}</b></span></div>`;
        body.innerHTML = h;
        det.innerHTML = '종탑 앞 제단에 꾸러미의 물건을 바치면 종이 조금씩 되살아나요.';
      }
      // --- 주민 ---
      function renderPeople() {
        hint.textContent = 'Z X 또는 ◀▶ 탭 바꾸기';
        let h = '<ul class="people">';
        for (const [id, d] of Object.entries(NPCS)) {
          const f = S.f[id];
          const hearts = Math.floor(f.p / 200);
          const today = absDay();
          h += `<li><i class="face" style="--c:#${d.look.shirt.toString(16).padStart(6, '0')}">${esc(d.name[0])}</i><div><strong>${f.met ? esc(d.name) : '???'}</strong>
            <span class="hrow">${[0, 1, 2, 3, 4].map((i) => `<svg viewBox="0 0 16 14" class="${i < hearts ? 'on' : ''}"><path d="${HEART_L}"/><path d="${HEART_R}"/></svg>`).join('')}</span>
            <small>${f.met ? `${f.talk === today ? '오늘 이야기함' : '오늘 아직 이야기 안 함'} · ${f.gift === today ? '선물함' : '선물 가능'}${hearts >= 2 ? ` · 좋아하는 것: ${d.loves.map((x) => ITEMS[x].name).join(', ')}` : ''}` : '아직 만나지 못했어요.'}</small></div></li>`;
        }
        body.innerHTML = h + '</ul>';
        det.innerHTML = '매일 말을 걸고 좋아하는 선물을 주면 하트가 늘어요. 하트 2개부터 좋아하는 것을 알 수 있어요.';
      }
      // --- 설정 ---
      function settingsRows() {
        const st = SETTINGS;
        return [
          ['소리', AUDIO.muted ? '끔' : '켬', () => { AUDIO.setMuted(!AUDIO.muted); st.muted = AUDIO.muted; }],
          ['음악 크기', ['끔', '작게', '보통', '크게'][Math.round(AUDIO.musicVol * 3)] || '보통', () => { const v = (Math.round(AUDIO.musicVol * 3) + 1) % 4 / 3; AUDIO.setMusicVol(v); st.music = v; }],
          ['화질', GFX.settings.hires ? '고해상도 (480p)' : 'N64 (240p)', () => { GFX.settings.hires = !GFX.settings.hires; st.hires = GFX.settings.hires; GFX.resize(); }],
          ['디더링', GFX.settings.dither ? '켬' : '끔', () => { GFX.settings.dither = !GFX.settings.dither; st.dither = GFX.settings.dither; }],
          ['조작 방법', '보기', () => showControls()],
          ['타이틀로 돌아가기', '', () => quitToTitle()],
        ];
      }
      function renderSettings() {
        hint.textContent = 'A 바꾸기 · Z X 탭';
        const rows = settingsRows();
        body.innerHTML = '<ul class="settings">' + rows.map((r, i) => `<li data-i="${i}" class="${i === m.setSel ? 'sel' : ''}"><span>${r[0]}</span><b>${r[1]}</b></li>`).join('') + '</ul>';
        body.querySelectorAll('li').forEach((li) => li.addEventListener('click', () => { m.setSel = +li.dataset.i; doSetting(); }));
        det.innerHTML = '게임은 잠자리에 들 때마다 이 브라우저에 저장돼요.';
      }
      async function doSetting() {
        const rows = settingsRows();
        AUDIO.sfx('select');
        const r = rows[m.setSel];
        if (r[0] === '타이틀로 돌아가기') { close(); r[2](); return; }
        if (r[0] === '조작 방법') { m.busy = true; await r[2](); m.busy = false; return; }
        r[2](); saveSettings(); renderSettings();
      }
      function settingsInput(n) {
        const N = settingsRows().length;
        if (n === 'up' || n === 'down') { m.setSel = (m.setSel + (n === 'down' ? 1 : -1) + N) % N; AUDIO.sfx('cursor'); renderSettings(); }
        if (INPUT.pressed('A')) doSetting();
      }
      nav.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b && !m.busy) m.go(+b.dataset.i); });
      p.querySelector('.tz').addEventListener('click', () => { if (!m.busy) m.go(m.tab - 1); });
      p.querySelector('.tr').addEventListener('click', () => { if (!m.busy) m.go(m.tab + 1); });
      p.querySelector('.x').addEventListener('click', () => { if (top() === m && !m.busy) close(); });
      function close() { AUDIO.sfx('close'); pop(m); resolve(); }
      AUDIO.sfx('open');
      push(m); m.render();
    });
  }

  function showControls() {
    return say([
      '*이동* WASD 또는 방향키 · 화면을 끌면 카메라가 돌아요.\n*A* Space/E — 말하기, 줍기, 수확, 달리며 누르면 구르기\n*B* F — 검 휘두르기',
      '*C◀ C▼ C▶* 1 · 2 · 3 (또는 J K L) — 지정한 도구나 아이템 쓰기\n*Z 주목* Q 또는 Z — 가까운 대상을 바라보기 · 혼자 누르면 카메라를 뒤로\n*C▲* R — 둘러보기 · *START* Enter/Esc — 메뉴',
      '게임패드: 왼쪽 스틱 이동, A·X(B)·오른쪽 스틱(C 버튼), LB/LT(Z), START.\n휴대폰: 왼쪽을 끌면 이동, 오른쪽 버튼으로 행동해요.',
    ]);
  }

  // ---------- HUD ----------
  const H = { cache: {} };
  function setText(id, v) { if (H.cache[id] !== v) { H.cache[id] = v; $(id).textContent = v; } }
  function setHTML(id, v) { if (H.cache[id] !== v) { H.cache[id] = v; $(id).innerHTML = v; } }
  function hud(d) {
    // 하트
    const hk = d.hp + '/' + d.maxHp;
    if (H.cache.hearts !== hk) {
      H.cache.hearts = hk;
      let h = '';
      for (let i = 0; i < d.maxHp / 2; i++) {
        const v = clamp(d.hp - i * 2, 0, 2);
        h += `<svg viewBox="0 0 16 14" class="h${v}"><path class="l" d="${HEART_L}"/><path class="r" d="${HEART_R}"/></svg>`;
      }
      $('hearts').innerHTML = h;
      $('hearts').classList.toggle('low', d.hp <= 2);
    }
    const ep = clamp(d.energy / d.maxEnergy, 0, 1);
    const ek = Math.round(ep * 200);
    if (H.cache.energy !== ek) {
      H.cache.energy = ek;
      const f = $('energyFill'); f.style.transform = `scaleX(${ep})`;
      $('energy').classList.toggle('low', ep < 0.25);
      $('energy').style.setProperty('--w', d.maxEnergy / 100);
    }
    setText('gold', fmt(d.gold));
    setText('clockDate', d.date); setText('clockTime', d.time);
    setHTML('clockWx', d.wxIcon);
    // 버튼
    setText('aLabel', d.aLabel || '');
    $('bA').classList.toggle('idle', !d.aLabel);
    ['CL', 'CD', 'CR'].forEach((b, i) => {
      const c = d.c[i];
      const key = c ? c.icon + '|' + c.n + '|' + c.dim : '';
      if (H.cache['c' + b] === key) return;
      H.cache['c' + b] = key;
      const e = $('b' + b);
      e.querySelector('img').src = c ? c.icon : 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      e.querySelector('img').hidden = !c;
      e.querySelector('.q').textContent = c && c.n != null ? c.n : '';
      e.classList.toggle('dim', !!(c && c.dim));
    });
    const bk = d.swordIcon;
    if (H.cache.b !== bk) { H.cache.b = bk; $('bB').querySelector('img').src = bk; }
    setText('cuLabel', d.cuLabel || '보기');
  }

  function init() {
    root = $('modals');
    initDialog();
  }

  return {
    init, say, ask, toast, banner, areaCard, fade, letterbox, list, pick, summary, fishing, openMenu, hud, showControls,
    update(dt) { const m = top(); if (m) m.handle(dt); },
    blocking: () => stack.length > 0,
    get lb() { return lbCount > 0; },
    get depth() { return stack.length; },
  };
})();
