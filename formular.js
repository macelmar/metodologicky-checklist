/* Webový formulář: stejné texty a pořadí jako list (list_data.js), ale rozložené jako webová stránka.
   Prvky jedné strany listu se podle polohy skládají do řádků; nadpisy oddílů, pole s popiskem, řádky
   s políčky, checklist a karta DAGu. Každý vyplnitelný prvek je „kotva“ pro komentáře a zvýraznění změn. */
'use strict';
window.Formular = (function () {
  const { D, h } = CL;
  const kotvy = { q: new Map(), k: new Map() };   // id → obal prvku (komentáře, zvýraznění)
  const ovladace = { q: new Map(), k: new Map() };// id → textarea / input / checkbox / karta DAGu
  const popisy = { q: new Map(), k: new Map() };  // id → krátký popis prvku pro komentáře
  const SKIP = new Set(['Nadpis', 'Verze', 'Strana', 'Patička']);
  const PASMO = 0.09;                             // prvky, jejichž středy jsou blíž než 0,09 in, jsou na jednom řádku

  const textRuns = (t) => t.paras.flatMap((p) => p.runs);
  const plain = (runs) => runs.map((r) => r.t).join('').replace(/\s+/g, ' ').trim();

  function runsEl(runs, tag = 'span', attrs = {}) {
    const el = h(tag, attrs);
    for (const r of runs) {
      const t = r.t.replace(/\s{2,}/g, ' ');
      if (!t) continue;
      h('span', { class: r.b ? 'b' : r.i ? 'i' : null, text: t }, el);
    }
    return el;
  }

  function sestav() {
    const root = document.getElementById('formular');
    for (const v of ['q', 'k']) {
      const wrap = h('div', { class: 'verze', 'data-verze': v }, root);
      D.stranky.filter((p) => p.verze === v).forEach((p, i) => stranka(wrap, p, v, i));
    }
  }

  function stranka(wrap, p, v, index) {
    const texty = p.prvky.filter((e) => e.k === 'text');
    const podleJmena = new Map(texty.map((t) => [t.name, t]));
    const pouzite = new Set();
    const polozky = [];
    const checklist = { skupiny: new Map(), polozky: [] };

    for (const e of p.prvky) {
      if (e.k === 'check') {
        const t = podleJmena.get(e.labelName);
        if (t) pouzite.add(t.name);
        const runs = t ? textRuns(t) : [{ t: e.label }];
        if (e.labelName.startsWith('Checklist – ')) checklist.polozky.push({ e, runs, x: e.x, y: e.y });
        else polozky.push({ typ: 'check', e, runs, yc: e.y + e.h / 2, x: e.x });
      } else if (e.k === 'field') {
        const base = e.key.replace(/ – (linka|konstrukt|nástroj)$/, '');
        let stitek = podleJmena.get(base + ' – štítek');
        if (!stitek) {                              // pole bez vlastního štítku (Měření): záhlaví sloupce nad ním
          stitek = texty.filter((t) => Math.abs(t.x - e.x) < 0.06 && t.y < e.y && !t.labelFor && !t.tagOf)
            .sort((a, b) => b.y - a.y)[0];
        }
        if (stitek) pouzite.add(stitek.name);
        const znacky = texty.filter((t) => t.tagOf === e.id);
        znacky.forEach((t) => pouzite.add(t.name));
        polozky.push({ typ: 'field', e, stitek, znacky: znacky.map((t) => plain(textRuns(t))),
          yc: stitek && !stitek.name.endsWith('štítek') ? e.y - 0.15 : (stitek ? stitek.y + 0.12 : e.y - 0.15), x: e.x });
      } else if (e.k === 'input') {
        polozky.push({ typ: 'input', e, yc: e.y - 0.09, x: e.x });
      } else if (e.k === 'dag') {
        const stitek = podleJmena.get('DAG – štítek');   // štítek „DAG“ nad plochou je nadpisem karty
        if (stitek) pouzite.add(stitek.name);
        polozky.push({ typ: 'dag', e, nadpis: stitek ? plain(textRuns(stitek)) : 'DAG', yc: e.y, x: e.x });
      }
    }
    for (const t of texty) {
      if (pouzite.has(t.name) || SKIP.has(t.name) || t.tagOf || t.labelFor) continue;
      const m = t.name.match(/^Checklist – (.+)$/);
      if (t.name.startsWith('Oddíl – ')) polozky.push({ typ: 'h2', t, yc: t.y + 0.12, x: t.x });
      else if (t.name === 'Checklist – nadpis') polozky.push({ typ: 'checklist', t, yc: t.y + 0.12, x: t.x });
      else if (m && !/ – \d+$/.test(t.name) && m[1] !== 'podklad') checklist.skupiny.set(m[1], { t, nazev: plain(textRuns(t)), body: [] });
      else if (/ – nadpis$/.test(t.name)) polozky.push({ typ: 'h3', t, yc: t.y + 0.12, x: t.x });
      else if (/vysvětlivky$/.test(t.name)) polozky.push({ typ: 'legenda', t, yc: t.y + 0.05, x: t.x });
      else polozky.push({ typ: 'text', t, yc: t.y + 0.12, x: t.x });
    }
    for (const b of checklist.polozky) {
      const m = b.e.labelName.match(/^Checklist – (.+) – \d+$/);
      const sk = m && checklist.skupiny.get(m[1]);
      if (sk) sk.body.push(b);
    }

    // pásma: řádky podle svislé polohy, v řádku zleva doprava
    polozky.sort((a, b) => a.yc - b.yc || a.x - b.x);
    const pasma = [];
    for (const it of polozky) {
      const last = pasma[pasma.length - 1];
      if (last && it.yc - last.y0 < PASMO) last.items.push(it); else pasma.push({ y0: it.yc, items: [it] });
    }
    for (const ps of pasma) ps.items.sort((a, b) => a.x - b.x);

    const sekce = h('section', { class: 'cast' }, wrap);
    for (const ps of pasma) vykresliPasmo(sekce, ps.items, v, index, checklist);
  }

  function vykresliPasmo(sekce, items, v, index, checklist) {
    const h2 = items.find((i) => i.typ === 'h2');
    if (h2) {
      h('h2', { text: plain(textRuns(h2.t)) }, sekce);
      const zbytek = items.filter((i) => i !== h2);
      if (zbytek.length) radek(sekce, zbytek, v);
      return;
    }
    const cl = items.find((i) => i.typ === 'checklist');
    if (cl) { vykresliChecklist(sekce, cl, v, index, checklist); return; }
    for (const i of items.filter((x) => x.typ === 'h3')) h('h3', { text: plain(textRuns(i.t)) }, sekce);
    for (const i of items.filter((x) => x.typ === 'legenda')) {
      const box = h('div', { class: 'legenda' }, sekce);
      for (const p of i.t.paras) box.appendChild(runsEl(p.runs, 'p'));
    }
    const dag = items.find((i) => i.typ === 'dag');
    if (dag) sekce.appendChild(dagKarta(dag.e, v, dag.nadpis));
    const fields = items.filter((i) => i.typ === 'field');
    const ostatni = items.filter((i) => ['text', 'check', 'input'].includes(i.typ));
    if (fields.length) {
      // popisek řádku stojí na listu vlevo od polí (Měření: Závislá proměnná); ostatní prvky pásma (Typ: …) jdou před pole
      const x0 = Math.min(...fields.map((f) => f.e.x));
      const popisRadku = ostatni.filter((i) => i.typ === 'text' && i.t.x + i.t.w <= x0 + 0.05);
      const pred = ostatni.filter((i) => !popisRadku.includes(i));
      if (pred.length) radek(sekce, pred, v);
      const blok = h('div', { class: 'pole-blok' }, sekce);
      if (popisRadku.length) blok.appendChild(runsEl(popisRadku.flatMap((i) => textRuns(i.t)), 'div', { class: 'pole-radek-popis' }));
      const mrizka = h('div', { class: `pole-mrizka sloupce-${Math.min(fields.length, 2)}` }, blok);
      const prefix = popisRadku.length ? plain(popisRadku.flatMap((i) => textRuns(i.t))) + ': ' : '';
      for (const f of fields) mrizka.appendChild(pole(f, v, prefix));
    } else if (ostatni.length) {
      radek(sekce, ostatni, v);
    }
  }

  function kotva(v, id, el, popis) {
    el.classList.add('kotva');
    el.dataset.kotva = id;
    kotvy[v].set(id, el);
    popisy[v].set(id, popis);
  }

  function pole(f, v, prefix) {
    const e = f.e;
    const obal = h('div', { class: 'pole' });
    const id = `w${v}-${e.id}`;
    const runs = f.stitek ? textRuns(f.stitek) : [{ t: e.label, b: true }];
    const label = runsEl(runs, 'label', { for: id, class: 'stitek' });
    obal.appendChild(label);
    const ta = h('textarea', { id, rows: Math.max(2, Math.min(e.n, 6)), spellcheck: 'true',
      placeholder: f.znacky.length ? f.znacky.join('\n') : null }, obal);
    ta.addEventListener('input', () => { roztahni(ta); CL.nastavText(v, e.id, ta.value); });
    h('p', { class: 'pozn-tisk', hidden: true }, obal);
    ovladace[v].set(e.id, ta);
    kotva(v, e.id, obal, prefix + plain(runs.filter((r) => r.b).length ? runs.filter((r) => r.b) : runs));
    return obal;
  }

  function roztahni(ta) {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 2 + 'px';
  }

  function radek(sekce, items, v) {
    const r = h('div', { class: 'radek' }, sekce);
    let posledniText = '';
    for (const it of items) {
      if (it.typ === 'text') {
        const runs = textRuns(it.t);
        const tucne = runs.every((x) => x.b || !x.t.trim());
        const kurziva = runs.every((x) => x.i || !x.t.trim());
        r.appendChild(runsEl(runs, 'span', { class: tucne ? 'radek-stitek' : kurziva ? 'radek-napoveda' : 'radek-text' }));
        posledniText = plain(runs);
      } else if (it.typ === 'check') {
        const id = `w${v}-${it.e.id}`;
        const lab = h('label', { class: 'volba' }, r);
        const c = h('input', { type: 'checkbox', id }, lab);
        lab.appendChild(runsEl(it.runs));
        c.addEventListener('change', () => CL.nastavCheck(v, it.e.id, c.checked));
        ovladace[v].set(it.e.id, c);
        kotva(v, it.e.id, lab, plain(it.runs));
      } else if (it.typ === 'input') {
        const obal = h('span', { class: 'vstup', style: { flex: `${it.e.w} 1 ${Math.round(Math.min(it.e.w, 3) * 60)}px` } }, r);
        const inp = h('input', { type: 'text', id: `w${v}-${it.e.id}`, 'aria-label': it.e.label, spellcheck: 'true' }, obal);
        inp.addEventListener('input', () => CL.nastavText(v, it.e.id, inp.value));
        ovladace[v].set(it.e.id, inp);
        kotva(v, it.e.id, obal, it.e.label && !/ \(2\. řádek\)$/.test(it.e.label) ? it.e.label : (posledniText || it.e.label));
      }
    }
    return r;
  }

  function vykresliChecklist(sekce, cl, v, index, checklist) {
    const runs = textRuns(cl.t);
    const nadpis = runs.filter((r) => r.b);
    const napoveda = runs.filter((r) => !r.b && r.t.trim());
    const box = h('div', { class: 'checklist' }, sekce);
    h('h2', { text: plain(nadpis) }, box);
    // „pokračování z 1. strany“ patří jen na papír
    if (napoveda.length && index === 0) box.appendChild(runsEl(napoveda, 'p', { class: 'checklist-napoveda' }));
    const mrizka = h('div', { class: 'checklist-mrizka' }, box);
    const skupiny = [...checklist.skupiny.values()].sort((a, b) => (a.t.x - b.t.x) || (a.t.y - b.t.y));
    for (const sk of skupiny) {
      const g = h('div', { class: 'checklist-skupina' }, mrizka);
      h('h3', { text: sk.nazev }, g);
      for (const b of sk.body) {
        const lab = h('label', { class: 'bod' }, g);
        const c = h('input', { type: 'checkbox', id: `w${v}-${b.e.id}` }, lab);
        lab.appendChild(runsEl(b.runs));
        c.addEventListener('change', () => CL.nastavCheck(v, b.e.id, c.checked));
        ovladace[v].set(b.e.id, c);
        kotva(v, b.e.id, lab, plain(b.runs));
      }
    }
  }

  // ---------- DAG ----------
  function dagKarta(e, v, nadpis) {
    const karta = h('div', { class: 'dag-karta' });
    h('div', { class: 'dag-nadpis', text: nadpis }, karta);
    const plocha = h('div', { class: 'dag-plocha' }, karta);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'dag-svg');
    svg.setAttribute('role', 'img');
    plocha.appendChild(svg);
    h('p', { class: 'dag-prazdny', text: 'DAG zatím není nakreslený. Můžete ho nakreslit v editoru DAGitty, ' +
      'nebo na vytištěný list rukou.' }, plocha);
    h('div', { class: 'dag-analyza' }, karta);
    const tl = h('div', { class: 'dag-tlacitka' }, karta);
    const b = h('button', { type: 'button', class: 'hlavni', text: 'Nakreslit DAG v editoru DAGitty' }, tl);
    b.addEventListener('click', () => CL.emit('dag-editor', v));
    plocha.addEventListener('click', () => CL.emit('dag-editor', v));
    const det = h('details', { class: 'dag-kod-web' }, karta);
    h('summary', { text: 'Kód pro dagitty.net' }, det);
    h('pre', {}, det);
    ovladace[v].set(e.id, karta);
    kotva(v, e.id, karta, 'DAG');
    return karta;
  }

  function vykresliDag(v) {
    const e = [...CL.prvky[v].values()].find((x) => x.k === 'dag');
    if (!e) return;
    const karta = ovladace[v].get(e.id);
    const kod = CL.stav[v].g;
    const svg = karta.querySelector('.dag-svg');
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    karta.classList.toggle('ma-kod', !!kod);
    karta.querySelector('.dag-tlacitka .hlavni').textContent = kod ? 'Upravit v editoru DAGitty' : 'Nakreslit DAG v editoru DAGitty';
    karta.querySelector('pre').textContent = kod || '';
    if (!kod) return;
    const res = Dag.parse(kod);
    if (res.chyba) return;
    Dag.render(svg, res.graf, 620, 300);
    svg.setAttribute('aria-label', `DAG: ${res.graf.hrany.map((x) => `${x.a} ${x.op} ${x.b}`).join(', ')}`);
  }

  function dagAnalyza(v, info) {
    const e = [...CL.prvky[v].values()].find((x) => x.k === 'dag');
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

  function preteka(v, id, stupen) {
    const obal = kotvy[v].get(id);
    if (!obal) return;
    const e = CL.prvky[v].get(id);
    if (e.k === 'field') {
      const p = obal.querySelector('.pozn-tisk');
      p.hidden = !stupen;
      p.textContent = stupen === 2 ? 'Na tištěný list se celý text nevejde, část se nevytiskne.' :
        'Na tištěném listu bude kvůli délce menší písmo.';
      p.classList.toggle('chyba', stupen === 2);
    } else {
      obal.classList.toggle('preteka', stupen === 2);
      obal.title = stupen === 2 ? 'Na tištěný list se celý text nevejde.' : '';
    }
  }

  function zmeny(v, mapa) {
    for (const el of kotvy[v].values()) { el.classList.remove('zmeneno'); el.removeAttribute('data-predtim'); }
    for (const [id, stara] of mapa) {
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
      CL.on('preteka', preteka);
      CL.on('zmeny', zmeny);
      CL.on('dag-analyza', dagAnalyza);
    },
  });

  return {
    kotva: (v, id) => kotvy[v].get(id),
    kotvy: (v) => kotvy[v],
    ovladac: (v, id) => ovladace[v].get(id),
    popis: (v, id) => popisy[v].get(id) || '',
  };
})();
