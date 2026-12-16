/* Tisková podoba listu: dvě strany A4 na verzi ve stejné geometrii jako VO_handout_A4.pptx (list_data.js),
   za nimi přílohy (komentáře, nástroje). Na obrazovce je mimo zorné pole, ale rozložená, aby šlo měřit,
   jestli se text na papír vejde; „Náhled tisku“ ji ukáže. Plní se ze stavu v CL, sama nic neukládá. */
'use strict';
window.Tisk = (function () {
  const { D, h } = CL;
  const PT = 72;
  const FS0 = 10, FS_MIN = 6;
  const DAG_KOD_W = 1.85;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const pole = { q: new Map(), k: new Map() };
  const prilohyFn = [];
  const inch = (v) => v + 'in';
  const geo = (el, e) => Object.assign(el.style, { left: inch(e.x), top: inch(e.y), width: inch(e.w), height: inch(e.h) });

  function sestav() {
    const root = document.getElementById('tisk');
    for (const v of ['q', 'k']) {
      const wrap = h('div', { class: 'verze', 'data-verze': v }, root);
      D.stranky.filter((p) => p.verze === v).forEach((p) => wrap.appendChild(stranka(p, v)));
      h('div', { class: 'prilohy', hidden: true }, wrap);
    }
  }

  function stranka(p, v) {
    const page = h('section', { class: 'page' });
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', 'page-svg');
    s.setAttribute('viewBox', `0 0 ${D.stranka.w} ${D.stranka.h}`);
    page.appendChild(s);
    const svgEl = (tag, attrs, parent = s) => {
      const el = document.createElementNS(SVGNS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, val);
      parent.appendChild(el);
      return el;
    };
    for (const e of p.prvky) {
      if (e.k === 'box') {
        const b = h('div', { class: 'box' }, page);
        geo(b, e);
        b.style.background = e.fill || 'transparent';
        if (e.stroke) b.style.border = `${e.sw}pt solid ${e.stroke}`;
        b.style.borderRadius = inch(e.r);
      } else if (e.k === 'line') {
        svgEl('line', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: e.c || '#000', 'stroke-width': (e.sw || 0.75) / PT });
      } else if (e.k === 'path') {
        for (const pts of e.paths) {
          svgEl('polyline', { points: pts.map((q) => q.join(',')).join(' '), fill: 'none', stroke: e.c || '#000',
            'stroke-width': (e.sw || 1) / PT, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        }
      } else if (e.k === 'text') {
        page.appendChild(text(e, v));
      } else if (e.k === 'field') {
        const ta = h('textarea', { class: 'field', readonly: true, tabindex: '-1' }, page);
        // linky jako na papíře (vektorově); když se písmo zmenší, nahradí je linky v poli (CSS, třída zmenseno)
        const g = svgEl('g', {});
        for (let k = 0; k < e.n; k++) {
          const yy = e.y + k * e.gap;
          svgEl('line', { x1: e.x, y1: yy, x2: e.x + e.w, y2: yy, stroke: e.c || '#B5BFC7', 'stroke-width': (e.sw || 0.75) / PT }, g);
        }
        ta.linky = g;
        Object.assign(ta.style, { left: inch(e.x), top: inch(e.y - 0.8 * e.gap), width: inch(e.w), height: inch(e.n * e.gap) });
        ta.dataset.gap = e.gap * PT;
        pole[v].set(e.id, { e, el: ta });
      } else if (e.k === 'input') {
        const inp = h('input', { type: 'text', class: 'line', readonly: true, tabindex: '-1' }, page);
        Object.assign(inp.style, { left: inch(e.x), top: inch(e.y - 0.17), width: inch(e.w), height: inch(0.18) });
        pole[v].set(e.id, { e, el: inp });
      } else if (e.k === 'check') {
        const c = h('input', { type: 'checkbox', class: 'check', tabindex: '-1' }, page);
        geo(c, e);
        pole[v].set(e.id, { e, el: c });
      } else if (e.k === 'dag') {
        const box = h('div', { class: 'dag' }, page);
        geo(box, e);
        const graf = document.createElementNS(SVGNS, 'svg');
        graf.setAttribute('class', 'dag-graf');
        box.appendChild(graf);
        const kod = h('div', { class: 'dag-kod' }, box);
        h('div', { class: 'dag-kontrola' }, kod);
        h('div', { class: 'dag-kod-nadpis', text: 'Kód pro dagitty.net' }, kod);
        h('pre', {}, kod);
        pole[v].set(e.id, { e, el: box });
      }
    }
    return page;
  }

  function text(e, v) {
    const el = h('div', { class: 'text' });
    geo(el, e);
    const [l, t, r, b] = e.ins;
    Object.assign(el.style, { padding: `${inch(t)} ${inch(r)} ${inch(b)} ${inch(l)}`,
      justifyContent: { t: 'flex-start', ctr: 'center', b: 'flex-end' }[e.anchor] || 'flex-start' });
    for (const p of e.paras) {
      const pd = h('div', { class: 'para' }, el);
      pd.style.textAlign = { l: 'left', ctr: 'center', r: 'right', just: 'justify' }[p.al] || 'left';
      // výška řádku podle největšího písma v odstavci (jako v PowerPointu), jinak by ji určovalo výchozí písmo stránky
      pd.style.fontSize = (p.runs.length ? Math.max(...p.runs.map((x) => x.sz)) : 9) + 'pt';
      if (!p.runs.length) pd.innerHTML = '&nbsp;';
      for (const x of p.runs) {
        const sp = h('span', { text: x.t }, pd);
        Object.assign(sp.style, { fontSize: x.sz + 'pt', color: x.c, fontWeight: x.b ? 'bold' : 'normal',
          fontStyle: x.i ? 'italic' : 'normal' });
      }
    }
    if (e.tagOf) { el.classList.add('znacka'); el.dataset.pole = `${v}-${e.tagOf}`; }
    return el;
  }

  // ---------- písmo se zmenší, aby se text vešel jako na papíře ----------
  function prizpusob(el) {
    if (el.tagName === 'TEXTAREA') {
      const gap = +el.dataset.gap;
      const cand = [];
      for (let lh = gap; lh >= 1.25 * FS0 - 1e-6; lh -= 1) cand.push([FS0, lh]);
      for (let fs = FS0 - 0.5; fs >= FS_MIN - 1e-6; fs -= 0.5) cand.push([fs, 1.25 * fs]);
      const set = ([fs, lh]) => { el.style.setProperty('--fs', fs + 'pt'); el.style.setProperty('--lh', lh + 'pt'); };
      const fits = () => el.scrollHeight <= el.clientHeight + 1;
      if (!el.value) { set(cand[0]); el.classList.remove('preteka'); zmenseno(el, false); return 0; }
      let lo = 0, hi = cand.length - 1, best = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        set(cand[mid]);
        if (fits()) { best = mid; hi = mid - 1; } else lo = mid + 1;
      }
      set(cand[best < 0 ? cand.length - 1 : best]);
      el.classList.toggle('preteka', best < 0);
      zmenseno(el, best !== 0);
      return best < 0 ? 2 : best > 0 ? 1 : 0;
    }
    let fs = FS0;
    el.style.fontSize = fs + 'pt';
    while (el.value && el.scrollWidth > el.clientWidth + 1 && fs > FS_MIN) {
      fs -= 0.5;
      el.style.fontSize = fs + 'pt';
    }
    const over = !!el.value && el.scrollWidth > el.clientWidth + 1;
    el.classList.toggle('preteka', over);
    return over ? 2 : fs < FS0 ? 1 : 0;
  }

  function zmenseno(el, ano) {
    el.classList.toggle('zmenseno', ano);
    if (el.linky) el.linky.style.display = ano ? 'none' : '';
  }

  // ---------- plnění ze stavu ----------
  function nastavPole(v, id) {
    const x = pole[v].get(id);
    if (!x) return;
    const val = CL.stav[v].t[id] || '';
    if (x.el.value !== val) x.el.value = val;
    const stupen = prizpusob(x.el);                  // 0 vejde se, 1 menší písmo, 2 nevejde se
    if (x.e.k === 'field') {
      document.querySelectorAll(`#tisk .znacka[data-pole="${v}-${id}"]`).forEach((z) => { z.hidden = !!val.trim(); });
    }
    CL.emit('preteka', v, id, stupen);
  }

  function nastavVse(v) {
    for (const [id, x] of pole[v]) {
      if (x.e.k === 'field' || x.e.k === 'input') nastavPole(v, id);
      else if (x.e.k === 'check') x.el.checked = CL.stav[v].c.has(id);
    }
    vykresliDag(v);
  }

  function vykresliDag(v) {
    const d = [...pole[v].values()].find((x) => x.e.k === 'dag');
    if (!d) return;
    const box = d.el, kod = CL.stav[v].g;
    box.classList.toggle('ma-kod', !!kod);
    const graf = box.querySelector('.dag-graf'), pre = box.querySelector('pre');
    while (graf.firstChild) graf.removeChild(graf.firstChild);
    pre.textContent = '';
    if (!kod) return;
    pre.textContent = kod.trim().split('\n').map((x) => x.trim()).join('\n');
    const res = Dag.parse(kod);
    if (!res.chyba) {
      graf.style.width = inch(d.e.w - DAG_KOD_W);
      Dag.render(graf, res.graf, (d.e.w - DAG_KOD_W) * PT, d.e.h * PT);
    }
    prizpusobKod(pre);
  }

  function dagAnalyza(v, info) {
    const d = [...pole[v].values()].find((x) => x.e.k === 'dag');
    if (!d) return;
    const el = d.el.querySelector('.dag-kontrola');
    el.innerHTML = '';
    if (info && info.tisk) {
      h('div', { class: 'dag-kod-nadpis', text: 'Kontrolovat (podle DAGitty)' }, el);
      h('div', { text: info.tisk }, el);
      for (const w of info.varovani || []) h('div', { class: 'varovani', text: w }, el);
    }
    prizpusobKod(d.el.querySelector('pre'));
  }

  function prizpusobKod(pre) {
    let fs = 6;
    pre.style.fontSize = fs + 'pt';
    const parent = pre.parentElement;
    while (parent.scrollHeight > parent.clientHeight + 1 && fs > 3.5) {
      fs -= 0.25;
      pre.style.fontSize = fs + 'pt';
    }
  }

  // ---------- přílohy ----------
  function obnovPrilohy(v) {
    const sekce = document.querySelector(`#tisk .verze[data-verze="${v}"] .prilohy`);
    sekce.innerHTML = '';
    const casti = prilohyFn.map((fn) => fn(v)).filter(Boolean);
    sekce.hidden = !casti.length;
    if (!casti.length) return;
    h('h1', { text: `${D.nazev}: přílohy` }, sekce);
    for (const c of casti) sekce.appendChild(c);
  }

  function nahled(ano) {
    document.documentElement.classList.toggle('nahled', ano);
    document.getElementById('nahled').setAttribute('aria-pressed', ano ? 'true' : 'false');
    document.getElementById('nahled').textContent = ano ? 'Zpět k vyplňování' : 'Náhled tisku';
    if (ano) { nastavVse(CL.aktivni); obnovPrilohy(CL.aktivni); meritko(); window.scrollTo(0, 0); }
  }

  function meritko() {
    const w = document.documentElement.clientWidth - 24;
    document.documentElement.style.setProperty('--z', Math.min(1, w / (D.stranka.w * 96)).toFixed(4));
  }

  CL.modul({
    init() {
      sestav();
      document.getElementById('nahled').addEventListener('click', () =>
        nahled(!document.documentElement.classList.contains('nahled')));
      window.addEventListener('resize', meritko);
      meritko();
      CL.on('nacteno', (v) => nastavVse(v));
      CL.on('verze', (v) => {
        document.querySelectorAll('#tisk .verze').forEach((w) => w.classList.toggle('aktivni', w.dataset.verze === v));
        nastavVse(v);
        if (document.documentElement.classList.contains('nahled')) obnovPrilohy(v);
      });
      CL.on('zmena', (v, typ, id) => {
        if (typ === 't') nastavPole(v, id);
        else if (typ === 'c') { const x = pole[v].get(id); if (x) x.el.checked = CL.stav[v].c.has(id); }
        else if (typ === 'g') vykresliDag(v);
        if (document.documentElement.classList.contains('nahled')) obnovPrilohy(v);
      });
      CL.on('dag-analyza', dagAnalyza);
      CL.on('tisk-pred', (v) => {
        document.documentElement.classList.add('tisk');
        nastavVse(v);
        obnovPrilohy(v);
      });
      CL.on('tisk-po', () => document.documentElement.classList.remove('tisk'));
    },
  });

  return { priloha: (fn) => prilohyFn.push(fn), obnovPrilohy, nahled };
})();
