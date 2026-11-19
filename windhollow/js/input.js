/* 바람골 농장 — 입력: 키보드·게임패드·터치를 하나의 N64식 가상 컨트롤러로 */
'use strict';

const INPUT = (() => {
  const BTNS = ['A', 'B', 'CL', 'CD', 'CR', 'CU', 'Z', 'R', 'START'];
  const pad = { x: 0, y: 0, mag: 0 };
  const held = {}, prev = {};
  const keys = new Set();
  const touch = {};
  let stick = null;         // { id, ox, oy, x, y }
  let camDelta = 0;         // 카메라 회전 (드래그)
  let drag = null;
  let isTouch = false;
  let lastNav = null, navT = 0;
  const listeners = [];

  const KEYMAP = {
    Space: 'A', KeyE: 'A', KeyF: 'B',
    Digit1: 'CL', KeyJ: 'CL', Digit2: 'CD', KeyK: 'CD', Digit3: 'CR', KeyL: 'CR', KeyR: 'CU', KeyI: 'CU',
    KeyQ: 'Z', KeyZ: 'Z', KeyX: 'R', Enter: 'START', Escape: 'START', Tab: 'START',
  };
  const MOVE = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };

  function typing() {
    const a = document.activeElement;
    return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
  }
  window.addEventListener('keydown', (e) => {
    listeners.forEach((f) => f());
    if (typing()) return;
    if (KEYMAP[e.code] || MOVE[e.code]) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); for (const b of BTNS) touch[b] = false; stick = null; });

  function setTouchMode(on) {
    if (isTouch === on) return;
    isTouch = on;
    document.body.classList.toggle('touch', on);
  }
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) setTouchMode(true);

  // 화면 버튼 (데스크톱에서도 클릭 가능)
  function bindButtons(root) {
    root.querySelectorAll('[data-btn]').forEach((el) => {
      const b = el.dataset.btn;
      const down = (e) => { e.preventDefault(); e.stopPropagation(); touch[b] = true; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ } listeners.forEach((f) => f()); };
      const up = (e) => { touch[b] = false; el.classList.remove('down'); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  // 스틱과 카메라 드래그
  function bindStage(el, stickEl) {
    el.addEventListener('pointerdown', (e) => {
      listeners.forEach((f) => f());
      if (e.pointerType === 'touch') setTouchMode(true);
      if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.5 && !stick) {
        stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
        stickEl.hidden = false;
        stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
        stickEl.firstElementChild.style.transform = 'translate(-50%,-50%)';
      } else {
        drag = { id: e.pointerId, x: e.clientX };
      }
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
    });
    el.addEventListener('pointermove', (e) => {
      if (stick && e.pointerId === stick.id) {
        let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
        const R = 46, d = Math.hypot(dx, dy);
        if (d > R) { dx = dx / d * R; dy = dy / d * R; }
        stick.x = dx / R; stick.y = -dy / R;
        stickEl.firstElementChild.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      } else if (drag && e.pointerId === drag.id) {
        camDelta += (e.clientX - drag.x) * 0.008;
        drag.x = e.clientX;
      }
    });
    const end = (e) => {
      if (stick && e.pointerId === stick.id) { stick = null; stickEl.hidden = true; }
      if (drag && e.pointerId === drag.id) drag = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  let gpCam = 0;
  function poll(dt) {
    for (const b of BTNS) { prev[b] = held[b]; held[b] = false; }
    let x = 0, y = 0;
    for (const k of keys) {
      const m = MOVE[k]; if (m === 'u') y += 1; else if (m === 'd') y -= 1; else if (m === 'l') x -= 1; else if (m === 'r') x += 1;
      const b = KEYMAP[k]; if (b) held[b] = true;
    }
    if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; }
    for (const b of BTNS) if (touch[b]) held[b] = true;
    if (stick) { x = stick.x; y = stick.y; }
    gpCam = 0;
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gps) {
      if (!gp) continue;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.2) { x = ax; y = -ay; }
      const B = (i) => gp.buttons[i] && gp.buttons[i].pressed;
      if (B(12)) y = 1; if (B(13)) y = -1; if (B(14)) x = -1; if (B(15)) x = 1;
      if (B(0)) held.A = true;
      if (B(2)) held.B = true;
      if (B(3)) held.CL = true;
      if (B(1)) held.CR = true;
      if (B(7)) held.CD = true;
      if (B(4) || B(6)) held.Z = true;
      if (B(5)) held.R = true;
      if (B(9) || B(8)) held.START = true;
      const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
      if (rx < -0.6) held.CL = true; if (rx > 0.6) held.CR = true; if (ry > 0.6) held.CD = true; if (ry < -0.6) held.CU = true;
      if (B(10) || B(11)) held.CU = true;
    }
    const mag = Math.min(1, Math.hypot(x, y));
    if (mag < 0.15) { x = 0; y = 0; }
    pad.x = x; pad.y = y; pad.mag = mag < 0.15 ? 0 : mag;
    // 메뉴 이동 (자동 반복)
    const dir = Math.abs(x) > 0.5 || Math.abs(y) > 0.5 ? (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'up' : 'down')) : null;
    pad.nav = null;
    if (dir !== lastNav) { lastNav = dir; navT = 0.32; pad.nav = dir; }
    else if (dir) { navT -= dt; if (navT <= 0) { navT = 0.09; pad.nav = dir; } }
  }

  return {
    pad, poll, bindButtons, bindStage,
    pressed: (b) => held[b] && !prev[b],
    released: (b) => !held[b] && prev[b],
    held: (b) => !!held[b],
    any: () => BTNS.some((b) => held[b] && !prev[b]),
    takeCam() { const d = camDelta + gpCam; camDelta = 0; return d; },
    onAny(f) { listeners.push(f); },
    get touch() { return isTouch; },
    // 모달을 닫은 버튼이 게임 동작으로 이어지지 않도록, 지금 눌린 버튼은 뗄 때까지 무시
    clear() { for (const b of BTNS) { held[b] = prev[b] = true; } },
  };
})();
