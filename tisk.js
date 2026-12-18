/* Tisková podoba protokolu (od verze 29): oddíly za sebou na stránkách A4, kolik jich obsah potřebuje; oddíl se
   mezi stránky nedělí, pokud se na stránku vejde. Vyplněné pole se vytiskne jako text, prázdné jako linky na psaní,
   takže jde vytisknout i prázdný protokol. Za protokolem přílohy (komentáře, nástroje). Tisková podoba se skládá
   znovu ze stavu v CL při náhledu a před tiskem; sama nic neukládá. */
'use strict';
window.Tisk = (function () {
  const { D, h } = CL;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const prilohyFn = [];
  const dagInfo = {};                                 // verze → výsledek analýzy DAGu (pro řádek „Kontrolovat“)

  function sestav() {
    const root = document.getElementById('tisk');
    for (const v of CL.VERZE) {
      const wrap = h('div', { class: 'verze', 'data-verze': v }, root);
      h('div', { class: 'tisk-list' }, wrap);
      h('div', { class: 'prilohy', hidden: true }, wrap);
    }
  }

  const hodnota = (v, id) => (CL.stav[v].t[id] || '').trim();
  const zaskrtnuto = (v, id) => CL.stav[v].c.has(id);

  function linky(n, znacky, parent) {
    const box = h('div', { class: 't-linky' }, parent);
    for (let i = 0; i < n; i++) h('div', { class: 't-linka', text: (znacky && znacky[i]) || '' }, box);
    return box;
  }

  function obsahPole(v, b, parent) {
    const val = hodnota(v, b.id);
    if (val) h('div', { class: 't-text', text: val }, parent);
    else linky(Math.max(b.n || 2, 1), b.znacky, parent);
  }

  function policko(v, id, text, parent) {
    const s = h('span', { class: 't-volba' }, parent);
    h('span', { class: 't-check' + (zaskrtnuto(v, id) ? ' ano' : ''), 'aria-hidden': 'true' }, s);
    h('span', { text }, s);
    return s;
  }

  function oddil(v, o, parent) {
    const s = h('section', { class: 't-oddil' }, parent);
    const hl = h('h2', {}, s);
    h('span', { text: o.nadpis.toUpperCase() }, hl);
    if (o.po) h('span', { class: 't-po', text: 'vyplňuje se během sběru a po něm' }, hl);
    for (const b of o.bloky) {
      if (b.b === 'pole') {
        const p = h('div', { class: 't-pole' }, s);
        const st = h('div', { class: 't-stitek' }, p);
        h('span', { class: 'b', text: b.text }, st);
        if (b.napoveda) h('span', { class: 'i', text: '  ' + b.napoveda }, st);
        obsahPole(v, b, p);
      } else if (b.b === 'radek') {
        const r = h('div', { class: 't-radek' }, s);
        if (b.popisek) h('span', { class: 't-radek-stitek', text: b.popisek }, r);
        for (const x of b.prvky) {
          if (x.b === 'check') policko(v, x.id, x.text, r);
          else if (x.b === 'vstup') {
            const sp = h('span', { class: 't-vstup' }, r);
            h('span', { class: 'i', text: x.text }, sp);
            const val = hodnota(v, x.id);
            h('span', { class: 't-hodnota' + (val ? '' : ' prazdna'), text: val,
              style: { minWidth: `${Math.min(5.5, 0.9 * (x.sirka || 1))}in` } }, sp);
          } else if (x.b === 'text') h('span', { text: x.t }, r);
        }
      } else if (b.b === 'mrizka') {
        const t = h('table', { class: 't-mereni' }, s);
        const hr = h('tr', {}, t);
        h('th', {}, hr);
        for (const sl of b.sloupce) h('th', { text: sl }, hr);
        for (const r of b.radky) {
          const tr = h('tr', {}, t);
          h('th', { text: r.popisek }, tr);
          for (const p of r.pole) obsahPole(v, p, h('td', {}, tr));
        }
      } else if (b.b === 'dag') {
        dag(v, s);
      } else if (b.b === 'legenda') {
        const l = h('div', { class: 't-legenda' }, s);
        for (const r of b.radky) {
          const p = h('p', {}, l);
          for (const [tx, tucne] of r) h('span', { class: tucne ? 'b' : null, text: tx }, p);
        }
      }
    }
    if (o.body.length) {
      const box = h('div', { class: 't-body' }, s);
      h('h3', { text: o.bodyNadpis.toUpperCase() }, box);
      const sez = h('div', { class: 't-body-seznam' }, box);
      for (const x of o.body) policko(v, x.id, x.t, h('div', { class: 't-bod' }, sez));
    }
  }

  function dag(v, parent) {
    const box = h('div', { class: 't-dag' }, parent);
    const kod = CL.stav[v].g;
    const res = kod ? Dag.parse(kod) : null;
    if (!res || res.chyba) { box.classList.add('prazdny'); return; }
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 't-dag-graf');
    box.appendChild(svg);
    Dag.render(svg, res.graf, 6.6 * 72, 2.6 * 72);
    const info = dagInfo[v];
    const pod = h('div', { class: 't-dag-kod' }, box);
    if (info && info.tisk) {
      const k = h('p', {}, pod);
      h('span', { class: 'b', text: 'Kontrolovat (podle DAGitty): ' }, k);
      h('span', { text: info.tisk }, k);
      for (const w of info.varovani || []) h('p', { class: 'varovani', text: w }, pod);
    }
    h('p', { class: 'b', text: 'Kód pro dagitty.net' }, pod);
    h('pre', { text: kod.trim().split('\n').map((x) => x.trim()).join('\n') }, pod);
  }

  function vykresli(v) {
    const list = document.querySelector(`#tisk .verze[data-verze="${v}"] .tisk-list`);
    list.innerHTML = '';
    const hl = h('header', { class: 't-hlava' }, list);
    h('h1', { text: D.nazev }, hl);
    h('span', { class: 't-tag', text: D.listy[v].nazev.toUpperCase() }, hl);
    for (const o of D.listy[v].oddily) oddil(v, o, list);
    const pata = h('footer', { class: 't-pata' }, list);
    const d = new Date();
    pata.textContent = [D.autor && `Autor: ${D.autor}`, `Verze listu ${D.verze}`,
      `vytištěno ${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`].filter(Boolean).join(' · ');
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

  function obnov(v) { vykresli(v); obnovPrilohy(v); }

  function nahled(ano) {
    document.documentElement.classList.toggle('nahled', ano);
    document.getElementById('nahled').setAttribute('aria-pressed', ano ? 'true' : 'false');
    document.getElementById('nahled').textContent = ano ? 'Zpět k vyplňování' : 'Náhled tisku';
    if (ano) { obnov(CL.aktivni); window.scrollTo(0, 0); }
  }

  const vNahledu = () => document.documentElement.classList.contains('nahled');

  CL.modul({
    init() {
      sestav();
      document.getElementById('nahled').addEventListener('click', () => nahled(!vNahledu()));
      CL.on('verze', (v) => {
        document.querySelectorAll('#tisk .verze').forEach((w) => w.classList.toggle('aktivni', w.dataset.verze === v));
        if (vNahledu()) obnov(v);
      });
      CL.on('nacteno', (v) => { if (vNahledu() && v === CL.aktivni) obnov(v); });
      CL.on('zmena', (v) => { if (vNahledu() && v === CL.aktivni) obnov(v); });
      CL.on('dag-analyza', (v, info) => { dagInfo[v] = info; if (vNahledu() && v === CL.aktivni) vykresli(v); });
      CL.on('tisk-pred', (v) => { document.documentElement.classList.add('tisk'); obnov(v); });
      CL.on('tisk-po', () => document.documentElement.classList.remove('tisk'));
    },
  });

  return { priloha: (fn) => prilohyFn.push(fn), obnovPrilohy, nahled, vykresli };
})();
