/* Tematická mapa (kvalitativní verze). Student ji kreslí myší podobně jako DAG v editoru DAGitty:
   klik do prázdného místa přidá pojem, klik na pojem a potom na jiný je spojí, tažením se pojem přesune,
   dvojklik změní název. Pojmy i spojení mají barvu, spojení čáru, šipku nebo oboustrannou šipku a popis.
   Mapa se kreslí do karty pod polem „Co zatím vidím“ a do příloh k tisku.

   Stav: CL.stav.k.tm = { u: [pojem], v: [spojení] }, výchozí hodnoty se neukládají (kratší odkaz).
     pojem    { i: id, n: název, x, y: střed v px, c: barva (index do BARVY, výchozí 0), t: druh (0 téma, 1 ústřední, 2 podtéma) }
     spojení  { z, k: id pojmů, s: 0 čára / 1 šipka k pojmu k / 2 oboustranná, d: 1 = přerušovaná, c: barva (výchozí 6), p: popis } */
'use strict';
window.Mapa = (function () {
  const { h } = CL;
  const N = window.Nastroje;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const PISMO = 'Arial, "Liberation Sans", Helvetica, sans-serif';
  const BARVY = [
    { n: 'modrá', d: '#003657', s: '#E6EDF3' },
    { n: 'červená', d: '#C0283A', s: '#FBE8EA' },
    { n: 'zelená', d: '#2F6B22', s: '#E7F1E3' },
    { n: 'oranžová', d: '#A85400', s: '#FCEEDD' },
    { n: 'fialová', d: '#5E3A8C', s: '#EFE9F6' },
    { n: 'tyrkysová', d: '#006B73', s: '#DFF1F2' },
    { n: 'šedá', d: '#4A5A66', s: '#EEF1F3' },
  ];
  const BARVA_SPOJENI = 6;
  const DRUHY = [
    { n: 'téma', fs: 13.5, b: true, max: 170, px: 12, py: 8, rx: 8 },
    { n: 'ústřední pojem', fs: 15, b: true, max: 210, px: 16, py: 10, rx: 0 },
    { n: 'podtéma', fs: 12, b: false, max: 150, px: 10, py: 6, rx: 5 },
  ];
  const SIPKY = ['čára', 'šipka', 'obě strany'];
  const ZNACKA = ['—', '→', '↔'];
  const VYBER = '#E0A100';
  let ctx = null;

  // ---------- geometrie ----------
  function zalom(text, max, fs, tucne) {
    ctx = ctx || document.createElement('canvas').getContext('2d');
    ctx.font = `${tucne ? 'bold ' : ''}${fs}px ${PISMO}`;
    const radky = [];
    let r = '';
    for (const s of String(text).split(/\s+/).filter(Boolean)) {
      const zkus = r ? r + ' ' + s : s;
      if (ctx.measureText(zkus).width > max && r) { radky.push(r); r = s; } else r = zkus;
    }
    radky.push(r);
    return { radky, w: Math.max(...radky.map((x) => ctx.measureText(x).width)) };
  }

  function rozmer(p) {
    const D = DRUHY[p.t || 0];
    const z = zalom(p.n || '', D.max - 2 * D.px, D.fs, D.b);
    return { D, z, w: Math.max(z.w + 2 * D.px, 44), h: z.radky.length * D.fs * 1.2 + 2 * D.py };
  }

  /** Bod na okraji obdélníku pojmu (střed P, rozměr R) ve směru k bodu k. */
  function okraj(P, R, k) {
    const dx = k.x - P.x, dy = k.y - P.y;
    const t = Math.min(dx ? (R.w / 2 + 3) / Math.abs(dx) : Infinity, dy ? (R.h / 2 + 3) / Math.abs(dy) : Infinity);
    return { x: P.x + dx * t, y: P.y + dy * t };
  }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  }

  function popisky(parent, cx, cy, radky, fs, attrs) {
    const t = el('text', { x: cx, y: cy - radky.length * fs * 0.6 + fs * 0.95, 'font-size': fs, 'text-anchor': 'middle', ...attrs }, parent);
    radky.forEach((r, i) => { const s = el('tspan', { x: cx, dy: i ? fs * 1.2 : 0 }, t); s.textContent = r; });
    return t;
  }

  /** Nakreslí mapu do <svg>. o.editor přidá prvky pro klikání, o.vyber zvýrazní vybraný pojem {u} nebo spojení {e}.
      Vrátí obdélník, který mapa zabírá. */
  function kresli(svg, m, o = {}) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('font-family', PISMO);
    const P = new Map(m.u.map((p) => [p.i, p]));
    const R = new Map(m.u.map((p) => [p.i, rozmer(p)]));
    const box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
    const rozsir = (x1, y1, x2, y2) => {
      box.x1 = Math.min(box.x1, x1); box.y1 = Math.min(box.y1, y1); box.x2 = Math.max(box.x2, x2); box.y2 = Math.max(box.y2, y2);
    };
    const gS = el('g', {}, svg), gU = el('g', {}, svg), gP = el('g', {}, svg);
    const vyber = o.vyber || {};

    m.v.forEach((e, idx) => {
      const A = P.get(e.z), B = P.get(e.k);
      if (!A || !B || A === B) return;
      let S = okraj(A, R.get(A.i), B), E = okraj(B, R.get(B.i), A);
      const delka = Math.hypot(E.x - S.x, E.y - S.y);
      if (delka < 4) return;
      const ux = (E.x - S.x) / delka, uy = (E.y - S.y) / delka;
      const barva = BARVY[e.c == null ? BARVA_SPOJENI : e.c].d;
      const g = el('g', o.editor ? { 'data-hrana': idx, style: 'cursor:pointer' } : {}, gS);
      const hroty = [];
      const hrot = (tip, sx, sy) => {          // (sx, sy) = jednotkový směr k hrotu
        const bx = tip.x - sx * 10, by = tip.y - sy * 10;
        hroty.push(`${tip.x},${tip.y} ${bx - sy * 5},${by + sx * 5} ${bx + sy * 5},${by - sx * 5}`);
        return { x: tip.x - sx * 8, y: tip.y - sy * 8 };
      };
      const s = e.s || 0;
      const S2 = s === 2 ? hrot(S, -ux, -uy) : S;
      const E2 = s >= 1 ? hrot(E, ux, uy) : E;
      const d = `M${S2.x},${S2.y} L${E2.x},${E2.y}`;
      if (vyber.e === idx) el('path', { d: `M${S.x},${S.y} L${E.x},${E.y}`, stroke: VYBER, 'stroke-width': 9, 'stroke-opacity': 0.45, 'stroke-linecap': 'round' }, g);
      const cara = { d, stroke: barva, 'stroke-width': 1.7, fill: 'none' };
      if (e.d) cara['stroke-dasharray'] = '6 4';
      el('path', cara, g);
      for (const body of hroty) el('polygon', { points: body, fill: barva }, g);
      if (o.editor) el('path', { d: `M${S.x},${S.y} L${E.x},${E.y}`, stroke: '#000', 'stroke-opacity': 0, 'stroke-width': 14, 'pointer-events': 'stroke' }, g);
      if (e.p) {
        const z = zalom(e.p, 150, 11.5, false);
        const mx = (S.x + E.x) / 2, my = (S.y + E.y) / 2, vw = z.w + 10, vh = z.radky.length * 11.5 * 1.2 + 4;
        const gp = el('g', o.editor ? { 'data-hrana': idx, style: 'cursor:pointer' } : {}, gP);
        el('rect', { x: mx - vw / 2, y: my - vh / 2, width: vw, height: vh, rx: 3, fill: '#fff', 'fill-opacity': 0.94 }, gp);
        popisky(gp, mx, my, z.radky, 11.5, { fill: barva });
        rozsir(mx - vw / 2, my - vh / 2, mx + vw / 2, my + vh / 2);
      }
    });

    for (const p of m.u) {
      const r = R.get(p.i), t = p.t || 0, B = BARVY[p.c || 0];
      const x = p.x - r.w / 2, y = p.y - r.h / 2;
      const rx = t === 1 ? r.h / 2 : r.D.rx;
      const g = el('g', o.editor ? { 'data-uzel': p.i, style: 'cursor:move' } : {}, gU);
      if (vyber.u === p.i) {
        el('rect', { x: x - 5, y: y - 5, width: r.w + 10, height: r.h + 10, rx: rx + 4, fill: 'none', stroke: VYBER,
          'stroke-width': 2.5, 'stroke-dasharray': '6 3' }, g);
      }
      el('rect', { x, y, width: r.w, height: r.h, rx, fill: t === 1 ? B.d : t === 2 ? '#fff' : B.s, stroke: B.d,
        'stroke-width': t === 2 ? 1.2 : 1.6 }, g);
      popisky(g, p.x, p.y, r.z.radky, r.D.fs, { fill: t === 1 ? '#fff' : B.d, 'font-weight': r.D.b ? 'bold' : 'normal' });
      rozsir(x, y, x + r.w, y + r.h);
    }
    return box;
  }

  /** Mapa bez ovládání (karta ve formuláři, příloha): viewBox podle obsahu, nezvětšuje se nad skutečnou velikost. */
  function staticka(svg, m) {
    const b = kresli(svg, m);
    const w = b.x2 - b.x1 + 28, hh = b.y2 - b.y1 + 28;
    svg.setAttribute('viewBox', `${b.x1 - 14} ${b.y1 - 14} ${w} ${hh}`);
    svg.style.maxWidth = Math.ceil(w) + 'px';
    svg.setAttribute('aria-label', 'Tematická mapa: ' + m.u.map((p) => p.n).join(', '));
  }

  // ---------- stav ----------
  function nacti(v) {
    const tm = CL.stav[v].tm;
    return tm && Array.isArray(tm.u) ? JSON.parse(JSON.stringify({ u: tm.u, v: tm.v || [] })) : { u: [], v: [] };
  }

  function uloz(v, m) {
    const u = m.u.map((p) => {
      const o = { i: p.i, n: p.n, x: Math.round(p.x), y: Math.round(p.y) };
      if (p.c) o.c = p.c;
      if (p.t) o.t = p.t;
      return o;
    });
    const hr = m.v.map((e) => {
      const o = { z: e.z, k: e.k };
      if (e.s) o.s = e.s;
      if (e.d) o.d = 1;
      if (e.c != null && e.c !== BARVA_SPOJENI) o.c = e.c;
      if (e.p) o.p = e.p;
      return o;
    });
    CL.nastavData(v, 'tm', u.length ? { u, v: hr } : null);
  }

  /** Mapa jako text pro pole „Co zatím vidím“: témata s podtématy, pak ostatní spojení. */
  function osnova(m) {
    const P = new Map(m.u.map((p) => [p.i, p]));
    const druh = (id) => (P.get(id) || {}).t || 0;
    const radky = [];
    const pouzite = new Set();
    for (const p of m.u) if (p.t === 1) radky.push(`Ústřední pojem: ${p.n}`);
    for (const p of m.u) {
      if (p.t) continue;
      const pod = [];
      m.v.forEach((e, i) => {
        const jiny = e.z === p.i ? e.k : e.k === p.i ? e.z : null;
        if (jiny && druh(jiny) === 2) { pod.push(P.get(jiny).n); pouzite.add(i); }
      });
      radky.push(p.n + (pod.length ? `: ${pod.join(', ')}` : ''));
    }
    const volne = m.u.filter((p) => p.t === 2 && !m.v.some((e, i) => pouzite.has(i) && (e.z === p.i || e.k === p.i)));
    if (volne.length) radky.push('Další podtémata: ' + volne.map((p) => p.n).join(', '));
    m.v.forEach((e, i) => {
      const a = P.get(e.z), b = P.get(e.k);
      if (pouzite.has(i) || !a || !b) return;
      if ((a.t === 1 || b.t === 1) && !e.s && !e.p) return;     // čára od ústředního pojmu jen řadí téma pod něj
      radky.push(`${a.n} ${ZNACKA[e.s || 0]} ${b.n}${e.p ? ': ' + e.p : ''}`);
    });
    return radky.join('\n');
  }

  // ---------- editor ----------
  function upravit(v) {
    let m = nacti(v);
    let vyber = null;                 // {u: id} nebo {e: index spojení}
    let sipkaNovych = 0, barvaNovych = 0;
    let historie = [];
    let vstup = null;                 // otevřené pole pro název pojmu
    let tah = null;
    let posledniKlik = { id: null, cas: 0 };

    const box = h('div', { class: 'mapa-editor' });
    const lista = h('div', { class: 'mapa-lista' }, box);
    const platno = h('div', { class: 'mapa-platno', tabindex: '0', 'aria-label': 'Plocha tematické mapy' }, box);
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'mapa-edit-svg');
    platno.appendChild(svg);
    // nápověda pod plochou: když změní počet řádků, plocha pod myší se neposune
    const napoveda = h('p', { class: 'mapa-napoveda', role: 'status' }, box);
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const hotovo = h('button', { type: 'button', class: 'hlavni', text: 'Hotovo' }, tl);
    const doPole = h('button', { type: 'button', text: 'Vložit pojmy do pole „Co zatím vidím“' }, tl);
    const smazatVse = h('button', { type: 'button', text: 'Smazat celou mapu' }, tl);

    const najdi = (id) => m.u.find((p) => p.i === id);
    const noveId = () => {
      let n = 0;
      for (const p of m.u) n = Math.max(n, parseInt(p.i.slice(1), 36) || 0);
      return 'p' + (n + 1).toString(36);
    };
    const zapamatuj = () => { historie.push(JSON.stringify(m)); if (historie.length > 80) historie.shift(); };
    const ulozit = () => uloz(v, m);

    function prekresli() {
      svg.setAttribute('width', 0);                 // měřit plochu bez posuvníků od minulé velikosti
      svg.setAttribute('height', 0);
      const b = kresli(svg, m, { editor: true, vyber });
      // o 1 px menší než plocha: zaokrouhlená clientWidth jinak občas přeteče a ukáže posuvník
      const W = Math.max(platno.clientWidth - 1, (m.u.length ? b.x2 : 0) + 80);
      const H = Math.max(platno.clientHeight - 1, (m.u.length ? b.y2 : 0) + 80);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      if (!m.u.length) {
        el('text', { x: platno.clientWidth / 2, y: Math.min(H / 2, 160), 'text-anchor': 'middle', 'font-size': 16, fill: '#8197A6',
          'pointer-events': 'none' }, svg).textContent = 'Klikněte sem a napište název prvního pojmu';
      }
    }

    function popisNapovedy() {
      if (vyber && vyber.u) {
        const p = najdi(vyber.u);
        return `Vybraný pojem „${p.n}“: klikněte na jiný pojem a vznikne spojení. Dvojklik nebo Enter změní název, ` +
          'klávesa Delete pojem smaže, klik do prázdného místa výběr zruší.';
      }
      if (vyber && vyber.e != null) {
        const e = m.v[vyber.e];
        return `Vybrané spojení „${najdi(e.z).n} ${ZNACKA[e.s || 0]} ${najdi(e.k).n}“: nahoře zvolte čáru nebo šipku, barvu a popis.`;
      }
      if (!m.u.length) return 'Klikněte do plochy a napište název pojmu.';
      return 'Klik do prázdného místa přidá pojem. Klik na pojem a potom na jiný pojmy spojí. Pojem přesunete tažením, ' +
        'název změníte dvojklikem. Tažením prázdného místa posunete plochu.';
    }

    // nástrojová lišta se přestaví při každé změně výběru
    function skupina(nadpis) {
      const g = h('div', { class: 'mapa-skupina' }, lista);
      if (nadpis) h('span', { text: nadpis }, g);
      return g;
    }
    function tlacitko(g, text, zapnuto, akce, attrs = {}) {
      const b = h('button', { type: 'button', text, 'aria-pressed': zapnuto == null ? null : String(!!zapnuto), ...attrs }, g);
      // focus zůstane v poli pro název: jinak by jeho opuštění přestavělo lištu dřív, než klik doběhne
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        if (vstup) zavriVstup(true);
        else if (document.activeElement && document.activeElement.matches('.mapa-lista input')) document.activeElement.blur();
        akce();
        platno.focus({ preventScroll: true });
      });
      return b;
    }
    function textovePole(g, popis, hodnota, priZmene) {
      const inp = h('input', { type: 'text', value: hodnota || '', 'aria-label': popis }, g);
      let zmeneno = false;
      inp.addEventListener('input', () => {
        if (!zmeneno) { zapamatuj(); zmeneno = true; }
        priZmene(inp.value);
        prekresli();
      });
      inp.addEventListener('change', () => { zmeneno = false; ulozit(); napoveda.textContent = popisNapovedy(); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
      return inp;
    }

    function obnovListu() {
      lista.innerHTML = '';
      const zpet = tlacitko(skupina(), 'Zpět', null, () => vratit(), { title: 'Vrátit poslední změnu (Ctrl+Z)' });
      zpet.disabled = !historie.length;
      const p = vyber && vyber.u ? najdi(vyber.u) : null;
      const e = vyber && vyber.e != null ? m.v[vyber.e] : null;
      const gb = skupina('Barva');
      const aktualni = p ? p.c || 0 : e ? (e.c == null ? BARVA_SPOJENI : e.c) : barvaNovych;
      BARVY.forEach((B, i) => {
        const b = tlacitko(gb, '', i === aktualni, () => {
          if (p || e) { zapamatuj(); (p || e).c = i; ulozit(); } else barvaNovych = i;
          obnov();
        }, { class: 'mapa-barva', title: B.n, 'aria-label': `${p ? 'barva pojmu' : e ? 'barva spojení' : 'barva nových pojmů'}: ${B.n}` });
        b.style.background = B.d;
      });
      if (p) {
        const gd = skupina('Druh');
        DRUHY.forEach((D, i) => tlacitko(gd, D.n, (p.t || 0) === i, () => { zapamatuj(); p.t = i; ulozit(); obnov(); }));
        const gn = skupina('Název');
        textovePole(gn, 'Název pojmu', p.n, (x) => { p.n = x; });
        tlacitko(skupina(), 'Smazat pojem', null, smaz);
      } else {
        const gs = skupina(e ? 'Spojení' : 'Nová spojení');
        SIPKY.forEach((n, i) => tlacitko(gs, `${ZNACKA[i]} ${n}`, (e ? e.s || 0 : sipkaNovych) === i, () => {
          if (e) { zapamatuj(); e.s = i; ulozit(); }
          sipkaNovych = i;
          obnov();
        }));
        if (e) {
          tlacitko(gs, 'přerušovaná', !!e.d, () => { zapamatuj(); e.d = e.d ? 0 : 1; ulozit(); obnov(); });
          if (e.s === 1) tlacitko(gs, 'Otočit šipku', null, () => { zapamatuj(); [e.z, e.k] = [e.k, e.z]; ulozit(); obnov(); });
          const gp = skupina('Popis');
          textovePole(gp, 'Popis spojení', e.p, (x) => { e.p = x.trim(); });
          tlacitko(skupina(), 'Smazat spojení', null, smaz);
        }
      }
    }

    function obnov() {
      if (vyber && vyber.u && !najdi(vyber.u)) vyber = null;
      if (vyber && vyber.e != null && !m.v[vyber.e]) vyber = null;
      obnovListu();
      napoveda.textContent = popisNapovedy();
      prekresli();
    }

    function vratit() {
      if (vstup) zavriVstup(false);
      if (!historie.length) return;
      m = JSON.parse(historie.pop());
      vyber = null;
      ulozit();
      obnov();
    }

    function smaz() {
      if (!vyber) return;
      zapamatuj();
      if (vyber.u) {
        const id = vyber.u;
        m.u = m.u.filter((p) => p.i !== id);
        m.v = m.v.filter((e) => e.z !== id && e.k !== id);
      } else m.v.splice(vyber.e, 1);
      vyber = null;
      ulozit();
      obnov();
    }

    function spoj(a, b) {
      const i = m.v.findIndex((e) => (e.z === a && e.k === b) || (e.z === b && e.k === a));
      if (i >= 0) {
        vyber = { e: i };
        obnov();
        napoveda.textContent = 'Tyto pojmy už spojené jsou. Spojení je vybrané: můžete změnit šipku, barvu nebo popis.';
        return;
      }
      zapamatuj();
      m.v.push({ z: a, k: b, s: sipkaNovych });
      vyber = { e: m.v.length - 1 };
      ulozit();
      obnov();
    }

    function novyPojem(b) {
      zapamatuj();
      const p = { i: noveId(), n: '', x: Math.max(30, b.x), y: Math.max(20, b.y), c: barvaNovych };
      m.u.push(p);
      vyber = { u: p.i };
      obnov();
      otevriVstup(p.i, true);
    }

    // pole pro název přímo nad pojmem
    function otevriVstup(id, novy) {
      if (vstup) zavriVstup(true);
      const p = najdi(id);
      if (!p) return;
      if (!novy) zapamatuj();
      const inp = h('input', { type: 'text', class: 'mapa-vstup', value: p.n, 'aria-label': 'Název pojmu',
        placeholder: 'název pojmu' }, platno);
      inp.style.left = Math.max(0, p.x - 110) + 'px';
      inp.style.top = Math.max(0, p.y - 17) + 'px';
      vstup = { inp, id, novy, puvodni: p.n };
      inp.addEventListener('input', () => { p.n = inp.value; prekresli(); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); zavriVstup(true); platno.focus({ preventScroll: true }); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zavriVstup(false); platno.focus({ preventScroll: true }); }
      });
      inp.addEventListener('blur', () => zavriVstup(true));
      inp.focus();
      inp.select();
    }

    function zavriVstup(potvrdit) {
      if (!vstup) return;
      const { inp, id, novy, puvodni } = vstup;
      vstup = null;
      const nazev = inp.value.trim();
      inp.remove();
      const p = najdi(id);
      if (p) {
        if (potvrdit && nazev) {
          p.n = nazev;
          if (nazev !== puvodni || novy) ulozit(); else historie.pop();
        } else if (novy) {                       // nový pojem bez názvu zmizí
          m.u = m.u.filter((x) => x !== p);
          historie.pop();
          vyber = null;
        } else {
          p.n = puvodni;
          historie.pop();
        }
      }
      obnov();
    }

    // myš a dotyk
    const bod = (e) => {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX; pt.y = e.clientY;
      return pt.matrixTransform(svg.getScreenCTM().inverse());
    };
    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (vstup) zavriVstup(true);
      const b = bod(e);
      const gu = e.target.closest('[data-uzel]'), gh = e.target.closest('[data-hrana]');
      tah = { b, id: gu ? gu.dataset.uzel : null, hrana: gh ? +gh.dataset.hrana : null, pohnul: false,
        cx0: e.clientX, cy0: e.clientY, sl0: platno.scrollLeft, st0: platno.scrollTop };
      if (tah.id) { const p = najdi(tah.id); tah.x0 = p.x; tah.y0 = p.y; }
      svg.setPointerCapture(e.pointerId);
      platno.focus({ preventScroll: true });
      e.preventDefault();
    });
    let snimek = 0;
    svg.addEventListener('pointermove', (e) => {
      if (!tah) return;
      if (!tah.id) {                                 // tah mimo pojem posouvá plochu (na telefonu jediný způsob)
        const dx = e.clientX - tah.cx0, dy = e.clientY - tah.cy0;
        if (!tah.pohnul && Math.hypot(dx, dy) < 6) return;
        tah.pohnul = true;
        tah.posun = true;
        platno.scrollLeft = tah.sl0 - dx;
        platno.scrollTop = tah.st0 - dy;
        return;
      }
      const b = bod(e);
      const dx = b.x - tah.b.x, dy = b.y - tah.b.y;
      if (!tah.pohnul && Math.hypot(dx, dy) < 4) return;
      if (!tah.pohnul) { zapamatuj(); tah.pohnul = true; }
      const p = najdi(tah.id), r = rozmer(p);
      p.x = Math.max(r.w / 2 + 4, tah.x0 + dx);
      p.y = Math.max(r.h / 2 + 4, tah.y0 + dy);
      if (!snimek) snimek = requestAnimationFrame(() => { snimek = 0; prekresli(); });
    });
    svg.addEventListener('pointerup', () => {
      const t = tah;
      tah = null;
      if (!t || t.posun) return;
      if (t.pohnul) { ulozit(); obnov(); return; }
      klik(t);
    });
    svg.addEventListener('pointercancel', () => { if (tah && tah.pohnul && !tah.posun) { ulozit(); obnov(); } tah = null; });

    function klik(t) {
      const ted = Date.now();
      const dvojklik = t.id && posledniKlik.id === t.id && ted - posledniKlik.cas < 450;
      posledniKlik = { id: t.id, cas: dvojklik ? 0 : ted };
      if (t.id) {
        if (dvojklik) { vyber = { u: t.id }; obnov(); otevriVstup(t.id, false); return; }
        if (vyber && vyber.u && vyber.u !== t.id) { spoj(vyber.u, t.id); return; }
        vyber = vyber && vyber.u === t.id ? null : { u: t.id };
      } else if (t.hrana != null) {
        vyber = { e: t.hrana };
      } else if (vyber) {
        vyber = null;
      } else {
        novyPojem(t.b);
        return;
      }
      obnov();
    }

    box.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); vratit(); return; }
      if (!vyber) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); smaz(); }
      else if (e.key === 'Escape') { e.preventDefault(); vyber = null; obnov(); }
      else if (e.key === 'Enter' && vyber.u) { e.preventDefault(); otevriVstup(vyber.u, false); }
    });

    hotovo.addEventListener('click', () => N.zavri());
    smazatVse.addEventListener('click', () => {
      if (!m.u.length || !confirm('Smazat celou mapu? Vrátit ji půjde tlačítkem Zpět, dokud editor nezavřete.')) return;
      zapamatuj();
      m = { u: [], v: [] };
      vyber = null;
      ulozit();
      obnov();
    });
    doPole.addEventListener('click', () => {
      if (vstup) zavriVstup(true);
      const pole = N.polePodleKlice(v, /^Výklad 1\.1/);
      if (!pole || !m.u.length) return;
      if (N.hodnota(v, pole) && !confirm('Pole „Co zatím vidím“ už je vyplněné. Přepsat ho pojmy z mapy?')) return;
      CL.nastavText(v, pole.id, osnova(m));
      N.zavri();
      CL.zprava('Pojmy z mapy jsou v poli „Co zatím vidím“.');
    });

    const d = document.getElementById('nastroj-dialog');
    N.otevri('Tematická mapa', box);
    d.classList.remove('stredni');
    d.classList.add('velky', 'mapa-dialog');
    const priZmeneOkna = () => prekresli();
    window.addEventListener('resize', priZmeneOkna);
    d.addEventListener('close', () => {
      if (vstup) zavriVstup(true);
      d.classList.remove('velky', 'mapa-dialog');
      d.classList.add('stredni');
      window.removeEventListener('resize', priZmeneOkna);
    }, { once: true });
    obnov();
    platno.focus({ preventScroll: true });
  }

  // ---------- karta ve formuláři a příloha ----------
  function karta(v) {
    const pole = N.polePodleKlice(v, /^Výklad 1\.1/);
    const kotva = pole && Formular.kotva(v, pole.id);
    if (!kotva) return;
    const blok = kotva.closest('.pole-blok') || kotva;
    const k = h('div', { class: 'dag-karta mapa-karta', 'data-verze': v });
    h('div', { class: 'dag-nadpis', text: 'Tematická mapa' }, k);
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'mapa-svg');
    svg.setAttribute('role', 'img');
    svg.addEventListener('click', () => upravit(v));
    k.appendChild(svg);
    h('p', { class: 'dag-prazdny', text: 'Témata, podtémata a vztahy mezi nimi nakreslíte myší: klik přidá pojem, ' +
      'klik na dva pojmy je spojí. Pojmy i spojení můžete obarvit a spojením dát šipku. Mapa se vytiskne v přílohách.' }, k);
    const b = h('button', { type: 'button', class: 'male', text: 'Nakreslit tematickou mapu' }, h('div', { class: 'dag-tlacitka' }, k));
    b.addEventListener('click', () => upravit(v));
    blok.insertAdjacentElement('afterend', k);
  }

  function obnovKartu(v) {
    const k = document.querySelector(`#formular .mapa-karta[data-verze="${v}"]`);
    if (!k) return;
    const m = nacti(v);
    const svg = k.querySelector('svg');
    const ma = m.u.length > 0;
    k.classList.toggle('ma-kod', ma);
    k.querySelector('.dag-prazdny').hidden = ma;
    svg.style.display = ma ? 'block' : 'none';
    k.querySelector('button').textContent = ma ? 'Upravit tematickou mapu' : 'Nakreslit tematickou mapu';
    if (ma) staticka(svg, m);
  }

  function priloha(v) {
    const m = nacti(v);
    if (!m.u.length) return null;
    const s = h('section');
    h('h2', { text: 'Tematická mapa' }, s);
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'mapa-svg');
    s.appendChild(svg);
    staticka(svg, m);
    return s;
  }

  N.registruj({ verze: 'k', text: 'Tematická mapa', akce: upravit });

  CL.modul({
    init() {
      karta('k');
      CL.on('nacteno', (v) => { if (v === 'k') obnovKartu(v); });
      CL.on('verze', (v) => { if (v === 'k') obnovKartu(v); });
      CL.on('zmena', (v, typ) => { if (typ === 'tm') obnovKartu(v); });
      Tisk.priloha(priloha);
    },
  });

  return { kresli, upravit, osnova, BARVY };
})();
