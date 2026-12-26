import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { animate, stagger } from 'motion';
import Icon from '../Icons.jsx';
import './ComplaintCrowdHero.css';

/*
 * Landing hero: a crowd walks past with complaints over their heads. One at a time, a complaint
 * flies to the portal, the AI files it, and the resolution travels back to the person.
 * Adapted from the "Cold email crowd hero" component; people are Open Peeps (CC0), in public/peeps.
 */
const PEEPS = Array.from({ length: 20 }, (_, i) => `/peeps/peep-${String(i + 1).padStart(2, '0')}.svg`);

/** Complaints that are followed from start to finish. */
const STORIES = [
  { tag: 'Hostel', complaint: 'No water in our block for 3 days', routed: 'Hostel · High priority', reply: 'Pump repaired, supply is back' },
  { tag: 'Academic', complaint: 'My internal marks are wrong', routed: 'Academic · Medium priority', reply: 'Marks rechecked and corrected' },
  { tag: 'Anonymous', complaint: 'A senior keeps bullying me', routed: 'Harassment · High priority', reply: 'Action taken, identity kept hidden' },
  { tag: 'Finance', complaint: 'I was charged the exam fee twice', routed: 'Finance · Medium priority', reply: 'Extra payment refunded' },
  { tag: 'Infrastructure', complaint: 'Lab 204 projector is broken', routed: 'Infrastructure · Low priority', reply: 'New projector installed' },
];

/** Complaints that just drift by in the background. */
const MURMURS = [
  'The fan in C-12 is broken', 'Wi-Fi drops every night', 'Mess food was stale again', 'Scholarship still not credited',
  'No lights near the back gate', 'My attendance is marked wrong', 'The lift is stuck again', 'Washroom tap is leaking',
  'Refund pending since March', 'Room mate trouble, need help', 'Library AC is not working', 'Exam timetable clashes',
];

// When each part of a story happens, in seconds after it starts.
const T = { bubble: 0.5, send: 2.2, land: 3.05, back: 4.4, reply: 5.1, close: 7.1, end: 7.5 };

const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const easeOut = (k) => 1 - (1 - k) ** 3;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function node(className, ...children) {
  const el = document.createElement('div');
  el.className = className;
  el.append(...children);
  return el;
}

function startScene(root) {
  const $ = (selector) => root.querySelector(selector);
  const frozen = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const crowd = $('.cch-crowd');
  const canvas = $('.cch-fx');
  const g = canvas.getContext('2d');
  const beacon = $('.cch-beacon');
  const tile = $('.cch-tile');
  const filed = $('.cch-filed');
  const filedText = $('.cch-filed-text');
  const rgb = getComputedStyle(root).getPropertyValue('--cch-rgb').trim();
  const color = `rgb(${rgb})`;
  const glow = (alpha) => `rgba(${rgb},${alpha})`;

  // Seeded when motion is reduced, so the still frame is always the same one.
  let seed = frozen ? 11 : (Math.random() * 1e9) | 0;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  let W; let H; let hubY; let crowdTop; let crowdH; let scale; let filingBottom;
  const measure = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = root.clientWidth;
    H = root.clientHeight;
    hubY = beacon.offsetTop + beacon.offsetHeight / 2;
    filingBottom = filed.parentElement.offsetTop + filed.parentElement.offsetHeight;
    crowdTop = crowd.offsetTop;
    crowdH = crowd.offsetHeight;
    scale = W < 600 ? 0.8 : 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  measure();

  /* ---------------------------------------------------------------- crowd */

  // Farther away = smaller, paler and slightly out of focus.
  const faded = (p) =>
    `blur(${Math.max(0, (74 - p.t) * 0.045).toFixed(2)}px) contrast(${(0.36 + 0.3 * p.depth).toFixed(2)}) brightness(${(1 / (0.68 + 0.15 * p.depth)).toFixed(2)})`;

  const place = (p, anywhere) => {
    p.t = 31 + rnd() * 54;
    p.depth = (p.t - 31) / 54;
    p.w = (146 + (p.t - 31) * 2.62) * scale;
    p.h = p.w * 1.35;
    p.dir = rnd() < 0.5 ? 1 : -1;
    // Percent of the width per second: slower on a phone, where the width is short.
    p.speed = (108 / (12 + rnd() * 26)) * (W < 600 ? 0.8 : 0.75);
    p.x = p.dir > 0 ? -12 : 112;
    if (anywhere) p.x = -4 + rnd() * 108;
    p.v = 1;
    p.state = 'walk';
    p.reached = false;
    p.murmur = null;
    p.phase = rnd() * 6.283;
    p.step = 1.5 + p.speed * 0.22;
    p.bob = 0;
    p.px = (p.x / 100) * W;
    p.el.className = 'cch-person';
    p.el.style.cssText = `top:${p.t.toFixed(2)}%;width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px;z-index:${p.t | 0}`;
    p.img.src = PEEPS[(rnd() * PEEPS.length) | 0];
    p.img.style.filter = faded(p);
    p.img.style.transform = `scaleX(${p.dir})`;
  };

  const people = Array.from({ length: W < 600 ? 14 : W < 1100 ? 28 : 40 }, () => {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    const tick = node('cch-done');
    tick.textContent = '✓';
    const hop = node('cch-hop', img, tick);
    const walk = node('cch-walk', hop);
    const el = node('', walk);
    crowd.append(el);
    const p = { el, walk, hop, img };
    place(p, true);
    return p;
  });

  const headY = (p) => crowdTop + (crowdH * p.t) / 100 - p.h * 0.2 + p.bob;
  const bubbleY = (p) => headY(p) - p.h * 0.21 - 14;

  /* -------------------------------------------------------------- bubbles */

  const makeBubble = (extra) => {
    const box = node(`cch-bubble ${extra}`);
    const el = node('cch-tip', node('cch-centre', box));
    root.append(el);
    return { el, box, width: 0, lift: 0 };
  };
  const fill = (b, text, tag, resolved = false) => {
    b.box.replaceChildren();
    if (tag) {
      const t = document.createElement('span');
      t.className = `cch-tag ${resolved ? 'is-resolved' : ''}`;
      t.textContent = tag;
      b.box.append(t);
    }
    b.box.append(text);
    b.width = b.box.offsetWidth;
  };
  // Keeps the bubble on screen, with its pointer still aimed at the person.
  const moveBubble = (b, x, y) => {
    const half = b.width / 2 + 10;
    const cx = half * 2 > W ? W / 2 : clamp(x, half, W - half);
    b.x = cx;
    b.y = y;
    b.el.style.transform = `translate(${cx.toFixed(1)}px,${y.toFixed(1)}px)`;
    b.box.style.setProperty('--cch-arrow', `${clamp(x - cx, -b.width / 2 + 16, b.width / 2 - 16).toFixed(1)}px`);
  };
  const pop = (el, on) => {
    if (frozen) {
      el.style.transform = `scale(${on ? 1 : 0})`;
      el.style.opacity = on ? '1' : '0';
      return;
    }
    animate(el, { scale: on ? [0, 1] : [1, 0], opacity: on ? [0, 1] : [1, 0] },
      on ? { type: 'spring', stiffness: 420, damping: 24 } : { duration: 0.2 });
  };
  const bump = () => { if (!frozen) animate(tile, { scale: [1, 1.16, 1] }, { duration: 0.45 }); };
  const mark = (selector) => {
    if (frozen) return;
    const el = $(selector);
    el.classList.remove('is-hit');
    void el.offsetWidth; // restarts the CSS animation
    el.classList.add('is-hit');
  };

  /* -------------------------------------------------------------- stories */

  const stories = Array.from({ length: W < 900 ? 1 : 3 }, () => ({ ...makeBubble(''), p: null }));
  const murmurs = Array.from({ length: W < 600 ? 2 : W < 1100 ? 4 : 7 }, (_, i) => ({
    ...makeBubble('is-murmur'), p: null, next: frozen ? 0 : 0.8 + i * 0.5,
  }));
  let storyIndex = 0;
  let murmurIndex = (rnd() * MURMURS.length) | 0;
  let nextStory = 0.6;
  let side = 1;
  let filing = null;

  const free = (p) => p.state === 'walk' && !p.murmur && !p.reached;

  const startStory = (now) => {
    const s = stories.find((item) => !item.p);
    if (!s) return;
    const edge = W < 600 ? 0.2 : 0.13;
    const candidates = people.filter((p) => {
      if (!free(p) || p.t < 47) return false;
      const ahead = p.px + ((p.dir * p.speed) / 100) * W * 2.4;
      return p.px > W * edge && p.px < W * (1 - edge) && ahead > W * 0.1 && ahead < W * 0.9
        && (W < 900 || Math.abs(p.px - W / 2) > 120)
        && stories.every((o) => !o.p || Math.abs(o.p.px - p.px) > 340);
    });
    const preferred = candidates.filter((p) => (p.px - W / 2) * side > 0);
    const pool = preferred.length ? preferred : candidates;
    if (!pool.length) { nextStory = now + 0.3; return; }
    const p = pool[(rnd() * pool.length) | 0];
    side = -side;
    Object.assign(s, { p, d: STORIES[storyIndex++ % STORIES.length], t0: now, stage: 0, lift: 0 });
    nextStory = now + 2.6;
    p.state = 'locked';
    p.el.style.zIndex = 200;
    p.img.style.filter = 'none';
    p.img.style.transform = `scaleX(${p.dir}) scale(1.07)`;
  };

  const STAGES = [
    [T.bubble, (s) => { fill(s, s.d.complaint, s.d.tag); pop(s.box, true); mark('.cch-mark-1'); }],
    [T.land, (s, now) => {
      filing = { text: s.d.routed, t0: now, shown: -1 };
      filedText.textContent = '';
      pop(filed, true);
      bump();
      mark('.cch-mark-2');
    }],
    [T.back, (s) => { if (filing?.text === s.d.routed) { pop(filed, false); filing = null; } }],
    [T.reply, (s) => {
      const { p } = s;
      const swap = () => fill(s, s.d.reply, 'Resolved', true);
      p.state = 'read';
      p.reached = true;
      p.el.classList.add('is-done');
      p.img.style.filter = `drop-shadow(0 0 14px ${glow(0.6)})`;
      mark('.cch-mark-3');
      if (frozen) { swap(); return; }
      animate(p.hop, { y: [0, -26, 0], scale: [1, 1.06, 1] }, { duration: 0.6 });
      animate(s.box, { rotateX: [0, 90] }, { duration: 0.14 }).then(() => {
        swap();
        animate(s.box, { rotateX: [-90, 0] }, { type: 'spring', stiffness: 480, damping: 22 });
      });
    }],
    [T.close, (s) => {
      const { p } = s;
      pop(s.box, false);
      p.state = 'walk';
      p.el.style.zIndex = p.t | 0;
      p.img.style.transform = `scaleX(${p.dir})`;
      p.img.style.filter = `drop-shadow(0 0 8px ${glow(0.45)})`;
    }],
  ];

  const updateMurmur = (m, now) => {
    if (m.p) {
      const gone = m.p.state !== 'walk' || m.p.px < 20 || m.p.px > W - 20;
      if (!m.closing && (now > m.until || gone)) { m.closing = now; pop(m.box, false); }
      if (m.closing && now > m.closing + 0.25) {
        m.p.murmur = null;
        m.p = null;
        m.next = now + 0.4 + rnd() * 1.2;
      }
      return;
    }
    if (now < m.next) return;
    const shown = [...stories, ...murmurs].filter((b) => b.p);
    const pool = people.filter((p) => free(p) && p.px > W * 0.08 && p.px < W * 0.92
      && shown.every((b) => Math.abs(b.p.px - p.px) > 250 || Math.abs(bubbleY(b.p) - bubbleY(p)) > 60));
    if (!pool.length) { m.next = now + 0.4; return; }
    m.p = pool[(rnd() * pool.length) | 0];
    m.p.murmur = m;
    m.closing = 0;
    m.until = now + 4 + rnd() * 3;
    fill(m, MURMURS[murmurIndex++ % MURMURS.length]);
    pop(m.box, true);
  };

  /* -------------------------------------------------------------- drawing */

  const envelope = (x, y, angle, size) => {
    g.save();
    g.translate(x, y); g.rotate(angle); g.scale(size, size);
    g.shadowColor = glow(0.55); g.shadowBlur = 16;
    g.fillStyle = '#fffdf8'; g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = 'round';
    g.beginPath(); g.rect(-15, -10.5, 30, 21); g.fill();
    g.shadowBlur = 0; g.stroke();
    g.beginPath(); g.moveTo(-12.5, -7.5); g.lineTo(0, 2.5); g.lineTo(12.5, -7.5); g.stroke();
    g.restore();
  };

  const drawStory = (s, age, now) => {
    const { p } = s;
    const hx = p.px;
    const hy = headY(p);
    const cx = W / 2;
    const bendX = (cx + hx) / 2;
    const bendY = Math.min(hubY, hy) - (26 + Math.abs(hx - cx) * 0.07);
    // The arc runs from the person (0) to the portal (1).
    const at = (u) => {
      const v = 1 - u;
      return [v * v * hx + 2 * v * u * bendX + u * u * cx, v * v * hy + 2 * v * u * bendY + u * u * hubY];
    };
    const arc = (from, to, steps) => {
      g.beginPath();
      for (let i = 0; i <= steps; i++) g.lineTo(...at(from + ((to - from) * i) / steps));
      g.stroke();
    };
    const trail = (u, back, length, width) => {
      for (let i = 0; i < 12; i++) {
        const near = clamp(u + (back * length * i) / 12, 0, 1);
        const far = clamp(u + (back * length * (i + 1)) / 12, 0, 1);
        if (near === far) break;
        g.globalAlpha = (1 - i / 12) * 0.85;
        g.lineWidth = width * (1 - i / 12) + 1;
        arc(near, far, 3);
      }
    };

    g.save();
    g.strokeStyle = color;
    g.lineCap = 'round';

    if (age < T.send) { // a ring settles on whoever is about to be heard
      const k = Math.min(1, age / 0.5);
      const r = p.w * 0.27;
      g.save();
      g.translate(hx, hy); g.rotate(now * 1.2);
      g.globalAlpha = 0.9 * k; g.lineWidth = 2; g.setLineDash([r * 0.5, r * 0.285]);
      g.beginPath(); g.arc(0, 0, r * (2.2 - 1.2 * easeOut(k)), 0, 6.2832); g.stroke();
      g.restore();
    }
    if (age < T.reply) {
      g.save();
      g.lineWidth = 1.2; g.globalAlpha = 0.5;
      g.setLineDash([3, 6]); g.lineDashOffset = -now * 24;
      arc(0, Math.min(1, age / 0.6), 28);
      g.restore();
    }
    if (age >= T.send && age < T.land) { // the complaint is sent
      const u = easeInOut((age - T.send) / (T.land - T.send));
      trail(u, -1, 0.46, 6);
      const [x, y] = at(u);
      const [x2, y2] = at(Math.min(1, u + 0.02));
      const dx = x2 - x;
      g.globalAlpha = 1;
      envelope(x, y, Math.atan2(y2 - y, Math.abs(dx) || 1e-6) * (dx >= 0 ? 1 : -1) * 0.6, Math.min(1, (age - T.send) / 0.15));
    }
    if (age >= T.back && age < T.reply) { // the answer travels back
      const u = 1 - easeInOut((age - T.back) / (T.reply - T.back));
      trail(u, 1, 0.3, 3);
      const [x, y] = at(u);
      g.globalAlpha = 1; g.fillStyle = color;
      g.beginPath(); g.arc(x, y, 6, 0, 6.2832); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(x, y, 2.4, 0, 6.2832); g.fill();
    }
    if (age >= T.reply && age < T.reply + 0.65) { // it lands
      const k = (age - T.reply) / 0.65;
      g.globalAlpha = 1 - k; g.lineWidth = 2.5;
      g.beginPath(); g.arc(hx, hy, p.w * (0.2 + easeOut(k) * 0.32), 0, 6.2832); g.stroke();
    }
    g.restore();
  };

  /* ----------------------------------------------------------------- loop */

  let pointer = 0;
  let drift = 0;
  const onPointer = (e) => { pointer = e.clientX / window.innerWidth - 0.5; };

  const tick = (now, dt, draw) => {
    drift += (pointer - drift) * Math.min(1, dt * 4);
    for (const p of people) {
      const target = p.state === 'walk' ? 1 : p.state === 'locked' ? 0.45 : 0;
      p.v += (target - p.v) * Math.min(1, dt * 5);
      p.x += p.dir * p.speed * p.v * dt;
      // On a phone a person is wider than the usual margin, so let them leave the screen fully.
      const margin = Math.max(11, (p.w / 2 / W) * 100);
      if (p.state === 'walk' && !p.murmur && (p.x > 100 + margin || p.x < -margin)) {
        place(p, false);
        p.x = p.dir > 0 ? -margin : 100 + margin;
      }
      const sway = Math.sin(now * Math.PI * p.step + p.phase);
      p.bob = -Math.abs(sway) * (1.5 + 2.5 * p.depth) * p.v;
      p.px = (p.x / 100) * W - drift * p.depth * W * 0.02;
      if (draw) {
        p.walk.style.transform = `translate3d(${(p.px - p.w / 2).toFixed(1)}px,${(-p.h / 2 + p.bob).toFixed(1)}px,0) rotate(${(sway * 0.7 * p.v).toFixed(2)}deg)`;
      }
    }

    if (now >= nextStory) startStory(now);
    if (draw) g.clearRect(0, 0, W, H);

    for (const s of stories) {
      if (!s.p) continue;
      const age = now - s.t0;
      while (s.stage < STAGES.length && age >= STAGES[s.stage][0]) STAGES[s.stage++][1](s, now);
      if (age >= T.end) { s.p = null; continue; }
      if (!draw) continue;
      const y = bubbleY(s.p);
      // Two stories never sit on each other: the newer one moves up.
      const clash = stories.some((o) => o !== s && o.p && o.t0 < s.t0
        && Math.abs(o.p.px - s.p.px) < (o.width + s.width) / 2 + 12 && Math.abs(bubbleY(o.p) - y) < 48);
      s.lift += ((clash ? -50 : 0) - s.lift) * Math.min(1, dt * 8);
      moveBubble(s, s.p.px, y + s.lift);
      drawStory(s, age, now);
    }
    for (const m of murmurs) {
      updateMurmur(m, now);
      if (!m.p || !draw) continue;
      moveBubble(m, m.p.px, bubbleY(m.p));
      // Background complaints step aside when they drift under another bubble or the filing label.
      const covered = [...stories, ...murmurs.slice(0, murmurs.indexOf(m))].some((b) => b.p && b.width
        && Math.abs(b.x - m.x) < (b.width + m.width) / 2 + 6 && Math.abs(b.y - m.y) < 42)
        || (m.y - 34 < filingBottom && Math.abs(m.x - W / 2) < m.width / 2 + 150);
      m.el.style.opacity = covered ? '0' : '1';
    }
    if (filing) {
      const n = Math.ceil(Math.min(1, (now - filing.t0) / 0.6) * filing.text.length);
      if (n !== filing.shown) { filing.shown = n; filedText.textContent = filing.text.slice(0, n); }
    }
  };

  let raf = 0;
  let now = 0;
  let visible;
  if (frozen) { // reduced motion: hold one frame with a complaint in the air
    const held = () => stories.some((s) => s.p && now - s.t0 > 2.6 && now - s.t0 < 2.7);
    const busy = () => stories.filter((s) => s.p).length >= Math.min(2, stories.length);
    for (let i = 0; i < 1500 && !(i > 420 && busy() && held()); i++) {
      now = i / 60;
      tick(now, 1 / 60, false);
    }
    tick(now, 0, true);
  } else {
    const ease = [0.2, 0.7, 0.2, 1];
    animate(root.querySelectorAll('.cch-word'), { opacity: [0, 1], y: [28, 0] }, { duration: 0.8, ease, delay: stagger(0.07) });
    animate(root.querySelectorAll('.cch-rise'), { opacity: [0, 1], y: [16, 0] }, { duration: 0.7, ease, delay: stagger(0.1, { startDelay: 0.2 }) });
    animate(tile, { scale: [0, 1] }, { type: 'spring', stiffness: 300, damping: 16, delay: 0.5 });
    animate(crowd, { opacity: [0, 1] }, { duration: 0.9 });

    let last = 0;
    const loop = (ms) => {
      const dt = clamp((ms - last) / 1000, 0, 0.25);
      last = ms;
      now += dt;
      tick(now, dt, true);
      raf = requestAnimationFrame(loop);
    };
    // Nothing to animate while the hero is scrolled out of view.
    visible = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      if (!entry.isIntersecting) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    });
    visible.observe(root);
    window.addEventListener('pointermove', onPointer);
  }

  // The copy is watched too: the beacon moves when the web fonts arrive.
  const resize = new ResizeObserver(() => { measure(); if (frozen) tick(now, 0, true); });
  resize.observe(root);
  resize.observe($('.cch-copy'));

  return () => {
    cancelAnimationFrame(raf);
    visible?.disconnect();
    resize.disconnect();
    window.removeEventListener('pointermove', onPointer);
    [...stories, ...murmurs].forEach((b) => b.el.remove());
    crowd.replaceChildren();
  };
}

const words = (text) => text.split(' ').map((word, i) => (
  <span key={word}>{i > 0 && ' '}<span className="cch-word">{word}</span></span>
));

export default function ComplaintCrowdHero() {
  const ref = useRef(null);
  useLayoutEffect(() => startScene(ref.current), []);

  return (
    <section ref={ref} className="cch">
      <div className="cch-copy">
        <span className="cch-kicker cch-rise">Campus grievance portal</span>
        <h1>
          <span className="cch-mark cch-mark-1">{words('Raise it.')}</span>{' '}
          <span className="cch-mark cch-mark-2">{words('Track it.')}</span>{' '}
          <em className="cch-mark cch-mark-3">{words('Get it resolved.')}</em>
        </h1>
        <p className="cch-lead cch-rise">
          One place to report problems on campus, from a broken fan to harassment, and see exactly
          what is being done about them.
        </p>
        <div className="cch-actions cch-rise">
          <Link className="btn btn-primary btn-lg" to="/register">Submit a grievance</Link>
          <Link className="btn btn-outline-secondary btn-lg" to="/track">Track with an ID</Link>
        </div>
        <p className="cch-login cch-rise">Already have an account? <Link to="/login">Log in</Link></p>
      </div>
      <div className="cch-beacon" aria-hidden="true">
        <div className="cch-tile"><Icon name="logo" size={30} /></div>
      </div>
      <div className="cch-filing" aria-hidden="true">
        <div className="cch-filed"><span className="cch-filed-label">AI · Filed under</span><span className="cch-filed-text" /></div>
      </div>
      <div className="cch-crowd" aria-hidden="true" />
      <canvas className="cch-fx" aria-hidden="true" />
    </section>
  );
}
