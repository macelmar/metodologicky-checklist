/* Webový formulář protokolu výzkumu (od verze 29): oddíly z list_data.js (obsah_protokolu.py) v pořadí, jak výzkum
   probíhá. Oddíl = karta s nadpisem, bloky (pole, řádky s políčky a vstupy, měření, DAG, vysvětlivky) a pod nimi body
   „Co si rozmyslet“. Každý vyplnitelný prvek je „kotva“ pro komentáře, zvýraznění změn a tlačítka nástrojů. */
'use strict';
window.Formular = (function () {
  const { D, h } = CL;
  const mapa = () => Object.fromEntries(CL.VERZE.map((v) => [v, new Map()]));
  const kotvy = mapa();      // id → obal prvku (komentáře, zvýraznění)
  const ovladace = mapa();   // id → textarea / input / checkbox / karta DAGu
  const popisy = mapa();     // id → krátký popis prvku pro komentáře

  function kotva(v, id, el, popis) {
    el.classList.add('kotva');
    el.dataset.kotva = id;
    kotvy[v].set(id, el);
    popisy[v].set(id, popis);
  }

  function sestav() {
    const root = document.getElementById('formular');
    for (const v of CL.VERZE) {
      const wrap = h('div', { class: 'verze', 'data-verze': v }, root);
      for (const o of D.listy[v].oddily) oddil(wrap, o, v);
    }
  }

  function oddil(wrap, o, v) {
    const s = h('section', { class: 'cast' + (o.po ? ' po-sberu' : ''), 'data-oddil': o.id, 'aria-label': o.nadpis }, wrap);
    const hl = h('div', { class: 'cast-hlava' }, s);
    h('h2', { text: o.nadpis }, hl);
    if (o.po) h('span', { class: 'stitek-po', text: 'vyplníte během sběru a po něm' }, hl);
    for (const b of o.bloky) {
      if (b.b === 'pole') s.appendChild(poleBlok(b, v));
      else if (b.b === 'radek') radek(s, b, v);
      else if (b.b === 'mrizka') mrizka(s, b, v);
      else if (b.b === 'dag') s.appendChild(dagKarta(b, v));
      else if (b.b === 'legenda') legenda(s, b);
    }
    if (o.body.length) body(s, o, v);
  }

  // ---------- pole, řádky, měření ----------
  function textarea(b, v, attrs = {}) {
    const ta = h('textarea', { id: `w${v}-${b.id}`, rows: Math.max(2, Math.min(b.n || 2, 6)), spellcheck: 'true',
      placeholder: b.znacky ? b.znacky.join('\n') : null, ...attrs });
    ta.addEventListener('input', () => { roztahni(ta); CL.nastavText(v, b.id, ta.value); });
    ovladace[v].set(b.id, ta);
    return ta;
  }

  function poleBlok(b, v) {
    const blok = h('div', { class: 'pole-blok' });
    const obal = h('div', { class: 'pole' + (b.po ? ' pole-po' : '') }, blok);
    const lab = h('label', { for: `w${v}-${b.id}`, class: 'stitek' }, obal);
    h('span', { class: 'b', text: b.text }, lab);
    if (b.napoveda) h('span', { class: 'i', text: b.napoveda }, lab);
    obal.appendChild(textarea(b, v));
    kotva(v, b.id, obal, b.text);
    return blok;
  }

  function radek(s, b, v) {
    const r = h('div', { class: 'radek' }, s);
    if (b.popisek) h('span', { class: 'radek-stitek', text: b.popisek }, r);
    for (const x of b.prvky) {
      if (x.b === 'check') {
        const lab = h('label', { class: 'volba' }, r);
        const c = h('input', { type: 'checkbox', id: `w${v}-${x.id}` }, lab);
        h('span', { text: x.text }, lab);
        c.addEventListener('change', () => CL.nastavCheck(v, x.id, c.checked));
        ovladace[v].set(x.id, c);
        kotva(v, x.id, lab, (b.popisek ? b.popisek.replace(/:$/, '') + ': ' : '') + x.text);
      } else if (x.b === 'vstup') {
        const obal = h('span', { class: 'vstup', style: { flex: `${x.sirka || 1} 1 ${Math.round((x.sirka || 1) * 150)}px` } }, r);
        h('label', { for: `w${v}-${x.id}`, class: 'vstup-popisek', text: x.text }, obal);
        const inp = h('input', { type: 'text', id: `w${v}-${x.id}`, spellcheck: 'true' }, obal);
        inp.addEventListener('input', () => CL.nastavText(v, x.id, inp.value));
        ovladace[v].set(x.id, inp);
        kotva(v, x.id, obal, (b.popisek ? b.popisek.replace(/:$/, '') + ': ' : '') + x.text);
      } else if (x.b === 'text') {
        h('span', { class: 'radek-text', text: x.t }, r);
      }
    }
    if (b.napoveda) h('span', { class: 'radek-napoveda', text: b.napoveda }, r);
  }

  function mrizka(s, b, v) {
    const m = h('div', { class: 'mereni' }, s);
    h('div', { class: 'mereni-prazdne' }, m);
    for (const sl of b.sloupce) {
      const [nazev, ...zbytek] = sl.split(': ');
      const hd = h('div', { class: 'mereni-hlava' }, m);
      h('span', { class: 'b', text: nazev }, hd);
      if (zbytek.length) h('span', { class: 'i', text: zbytek.join(': ') }, hd);
    }
    for (const r of b.radky) {
      h('div', { class: 'mereni-popis', text: r.popisek }, m);
      r.pole.forEach((p, i) => {
        const blok = h('div', { class: 'pole-blok' }, m);
        const obal = h('div', { class: 'pole' }, blok);
        obal.appendChild(textarea(p, v, { 'aria-label': `${r.popisek}: ${b.sloupce[i].split(':')[0].toLowerCase()}` }));
        kotva(v, p.id, obal, `${r.popisek}: ${b.sloupce[i].split(':')[0].toLowerCase()}`);
      });
    }
  }

  function legenda(s, b) {
    const box = h('div', { class: 'legenda' }, s);
    for (const r of b.radky) {
      const p = h('p', {}, box);
      for (const [t, tucne] of r) h('span', { class: tucne ? 'b' : null, text: t.replace(/\s{2,}/g, '   ') }, p);
    }
  }

  function body(s, o, v) {
    const box = h('div', { class: 'checklist' }, s);
    h('h3', { text: o.bodyNadpis }, box);
    for (const x of o.body) {
      const lab = h('label', { class: 'bod' }, box);
      const c = h('input', { type: 'checkbox', id: `w${v}-${x.id}` }, lab);
      h('span', { text: x.t }, lab);
      c.addEventListener('change', () => CL.nastavCheck(v, x.id, c.checked));
      ovladace[v].set(x.id, c);
      kotva(v, x.id, lab, x.t);
    }
  }

  function roztahni(ta) {
    if (!ta.offsetParent) return;                 // skrytá verze: velikost se dopočítá při přepnutí
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 2 + 'px';
  }

  // ---------- DAG ----------
  function dagKarta(b, v) {
    const karta = h('div', { class: 'dag-karta' });
    h('div', { class: 'dag-nadpis', text: 'DAG' }, karta);
    const plocha = h('div', { class: 'dag-plocha' }, karta);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'dag-svg');
    svg.setAttribute('role', 'img');
    plocha.appendChild(svg);
    h('p', { class: 'dag-prazdny', text: 'DAG zatím není nakreslený. Můžete ho nakreslit v editoru DAGitty, ' +
      'nebo na vytištěný list rukou.' }, plocha);
    h('div', { class: 'dag-analyza' }, karta);
    const tl = h('div', { class: 'dag-tlacitka' }, karta);
    const tb = CL.tlacitkoNastroje('Nakreslit DAG v editoru DAGitty', 'dag', tl);
    tb.addEventListener('click', () => CL.emit('dag-editor', v));
    plocha.addEventListener('click', () => CL.emit('dag-editor', v));
    const det = h('details', { class: 'dag-kod-web' }, karta);
    h('summary', { text: 'Kód pro dagitty.net' }, det);
    h('pre', {}, det);
    ovladace[v].set(b.id, karta);
    kotva(v, b.id, karta, 'DAG');
    return karta;
  }

  const dagPrvek = (v) => [...CL.prvky[v].values()].find((x) => x.k === 'dag');

  function vykresliDag(v) {
    const e = dagPrvek(v);
    if (!e) return;
    const karta = ovladace[v].get(e.id);
    const kod = CL.stav[v].g;
    const svg = karta.querySelector('.dag-svg');
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    karta.classList.toggle('ma-kod', !!kod);
    CL.popisek(karta.querySelector('.dag-tlacitka .nastroj'), kod ? 'Upravit v editoru DAGitty' : 'Nakreslit DAG v editoru DAGitty');
    karta.querySelector('pre').textContent = kod || '';
    if (!kod) return;
    const res = Dag.parse(kod);
    if (res.chyba) return;
    Dag.render(svg, res.graf, 620, 300);
    svg.setAttribute('aria-label', `DAG: ${res.graf.hrany.map((x) => `${x.a} ${x.op} ${x.b}`).join(', ')}`);
  }

  function dagAnalyza(v, info) {
    const e = dagPrvek(v);
    if (!e) return;
    const el = ovladace[v].get(e.id).querySelector('.dag-analyza');
    el.innerHTML = '';
    if (!info) return;
    if (info.web) h('p', { text: info.web }, el);
    for (const w of info.varovani || []) h('p', { class: 'varovani', text: w }, el);
  }

  // ---------- plnění ze stavu ----------
  function nastavVse(v) {
    for (const [id, el] of ovladace[v]) {
      const e = CL.prvky[v].get(id);
      if (!e) continue;
      if (e.k === 'field' || e.k === 'input') { el.value = CL.stav[v].t[id] || ''; if (e.k === 'field') roztahni(el); }
      else if (e.k === 'check') el.checked = CL.stav[v].c.has(id);
    }
    vykresliDag(v);
  }

  function zmeny(v, mapaZmen) {
    for (const el of kotvy[v].values()) { el.classList.remove('zmeneno'); el.removeAttribute('data-predtim'); }
    for (const [id, stara] of mapaZmen) {
      const el = kotvy[v].get(id);
      if (!el) continue;
      el.classList.add('zmeneno');
      const e = CL.prvky[v].get(id);
      el.dataset.predtim = e.k === 'check' ? (stara ? 'dřív zaškrtnuto' : 'dřív nezaškrtnuto') :
        e.k === 'dag' ? 'DAG se změnil' : (stara ? 'dřív: ' + (stara.length > 160 ? stara.slice(0, 160) + '…' : stara) : 'dřív prázdné');
    }
  }

  CL.modul({
    init() {
      sestav();
      CL.on('nacteno', nastavVse);
      CL.on('verze', (v) => {
        document.querySelectorAll('#formular .verze').forEach((w) => w.classList.toggle('aktivni', w.dataset.verze === v));
        nastavVse(v);
      });
      CL.on('zmena', (v, typ, id) => {
        if (typ === 't') {
          const el = ovladace[v].get(id);
          const val = CL.stav[v].t[id] || '';
          if (el && el.value !== val) { el.value = val; if (el.tagName === 'TEXTAREA') roztahni(el); }
        } else if (typ === 'c') {
          const el = ovladace[v].get(id);
          if (el) el.checked = CL.stav[v].c.has(id);
        } else if (typ === 'g') vykresliDag(v);
      });
      CL.on('zmeny', zmeny);
      CL.on('dag-analyza', dagAnalyza);
      window.addEventListener('resize', () => document.querySelectorAll('#formular .verze.aktivni textarea').forEach(roztahni));
    },
  });

  return {
    kotva: (v, id) => kotvy[v].get(id),
    kotvy: (v) => kotvy[v],
    ovladac: (v, id) => ovladace[v].get(id),
    popis: (v, id) => popisy[v].get(id) || '',
    oddil: (v, id) => document.querySelector(`#formular .verze[data-verze="${v}"] section.cast[data-oddil="${id}"]`),
    roztahni,
  };
})();
