/* Metodologický checklist: vykreslení listu z list_data.js, vyplňování, odkaz se stavem, tisk.
   Stav je jen v odkazu (část za #) a v localStorage tohoto prohlížeče; nic se nikam neposílá. */
'use strict';
(function () {
  const D = window.LIST_DATA;
  const NAZEV = { q: 'Kvantitativní výzkum', k: 'Kvalitativní výzkum' };
  const LS = 'pruvodce-checklist:';
  const PT = 72;                                  // bodů na palec
  const FS0 = 10, FS_MIN = 6;                     // písmo ve vyplněných polích (pt)
  const DAG_KOD_W = 1.85;                         // šířka sloupce s kódem v ploše na DAG (in)

  const stav = { q: prazdny(), k: prazdny() };
  const pole = { q: new Map(), k: new Map() };    // id → {e, el}
  let aktivni = 'q';
  let ulozCasovac = null;
  let posledniHash = '';

  function prazdny() { return { t: {}, c: new Set(), g: '', cizi: { t: {}, c: [] } }; }

  // ---------- pomocné ----------
  function h(tag, attrs, parent) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'style') Object.assign(el.style, v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v);
    }
    if (parent) parent.appendChild(el);
    return el;
  }
  const inch = (v) => v + 'in';
  function geo(el, e) { Object.assign(el.style, { left: inch(e.x), top: inch(e.y), width: inch(e.w), height: inch(e.h) }); }

  function zprava(text, chyba) {
    const z = document.getElementById('zprava');
    z.textContent = text;
    z.classList.toggle('chyba', !!chyba);
    clearTimeout(zprava.t);
    if (text && !chyba) zprava.t = setTimeout(() => { z.textContent = ''; }, 6000);
  }

  // ---------- vykreslení listu ----------
  function vykresli() {
    const root = document.getElementById('listy');
    for (const v of ['q', 'k']) {
      const wrap = h('div', { class: 'verze', 'data-verze': v }, root);
      D.stranky.filter((p) => p.verze === v).forEach((p, i, all) => wrap.appendChild(stranka(p, v, i + 1, all.length)));
    }
  }

  function stranka(p, v, cislo, pocet) {
    const page = h('section', { class: 'page', 'aria-label': `${NAZEV[v]}, strana ${cislo} ze ${pocet}` });
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'page-svg');
    s.setAttribute('viewBox', `0 0 ${D.stranka.w} ${D.stranka.h}`);
    s.setAttribute('aria-hidden', 'true');
    page.appendChild(s);
    const svgEl = (tag, attrs) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, val);
      s.appendChild(el);
      return el;
    };
    for (const e of p.prvky) {
      if (e.k === 'box') {
        const b = h('div', { class: 'box', 'aria-hidden': 'true' }, page);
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
        const ta = h('textarea', { class: 'field', id: `${v}-${e.id}`, 'aria-label': e.label, spellcheck: 'true' }, page);
        const gap = e.gap;
        // linky jako na papíře (vektorově); když se písmo zmenší, nahradí je linky v poli (CSS, třída zmenseno)
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.dataset.pole = `${v}-${e.id}`;
        for (let k = 0; k < e.n; k++) {
          const yy = e.y + k * gap;
          const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          for (const [a, b] of Object.entries({ x1: e.x, y1: yy, x2: e.x + e.w, y2: yy, stroke: e.c || '#B5BFC7',
            'stroke-width': (e.sw || 0.75) / PT })) ln.setAttribute(a, b);
          g.appendChild(ln);
        }
        s.appendChild(g);
        ta.linky = g;
        Object.assign(ta.style, { left: inch(e.x), top: inch(e.y - 0.8 * gap), width: inch(e.w), height: inch(e.n * gap) });
        ta.dataset.gap = gap * PT;
        ta.addEventListener('input', () => { zmenaTextu(v, e.id, ta.value); prizpusob(ta); znacky(v, e.id); });
        pole[v].set(e.id, { e, el: ta });
      } else if (e.k === 'input') {
        const inp = h('input', { type: 'text', class: 'line', id: `${v}-${e.id}`, 'aria-label': e.label, spellcheck: 'true' }, page);
        Object.assign(inp.style, { left: inch(e.x), top: inch(e.y - 0.17), width: inch(e.w), height: inch(0.18) });
        inp.addEventListener('input', () => { zmenaTextu(v, e.id, inp.value); prizpusob(inp); });
        pole[v].set(e.id, { e, el: inp });
      } else if (e.k === 'check') {
        const c = h('input', { type: 'checkbox', class: 'check', id: `${v}-${e.id}`, 'aria-label': e.label }, page);
        geo(c, e);
        c.addEventListener('change', () => {
          if (c.checked) stav[v].c.add(e.id); else stav[v].c.delete(e.id);
          ulozPozdeji(v);
        });
        pole[v].set(e.id, { e, el: c });
      } else if (e.k === 'dag') {
        page.appendChild(dagPlocha(e, v));
      }
    }
    return page;
  }

  function text(e, v) {
    const el = h(e.labelFor ? 'label' : 'div', { class: 'text' });
    if (e.labelFor) el.htmlFor = `${v}-${e.labelFor}`;
    geo(el, e);
    const [l, t, r, b] = e.ins;
    Object.assign(el.style, { padding: `${inch(t)} ${inch(r)} ${inch(b)} ${inch(l)}`,
      justifyContent: { t: 'flex-start', ctr: 'center', b: 'flex-end' }[e.anchor] || 'flex-start' });
    for (const p of e.paras) {
      const pd = h('div', { class: 'para' }, el);
      pd.style.textAlign = { l: 'left', ctr: 'center', r: 'right', just: 'justify' }[p.al] || 'left';
      // výška řádku podle největšího písma v odstavci (jako v PowerPointu), jinak by ji určovalo výchozí písmo stránky
      pd.style.fontSize = (p.runs.length ? Math.max(...p.runs.map((r) => r.sz)) : 9) + 'pt';
      if (!p.runs.length) pd.innerHTML = '&nbsp;';
      for (const r of p.runs) {
        const sp = h('span', { text: r.t }, pd);
        Object.assign(sp.style, { fontSize: r.sz + 'pt', color: r.c, fontWeight: r.b ? 'bold' : 'normal',
          fontStyle: r.i ? 'italic' : 'normal' });
      }
    }
    if (e.tagOf) { el.classList.add('znacka'); el.dataset.pole = `${v}-${e.tagOf}`; el.setAttribute('aria-hidden', 'true'); }
    return el;
  }

  // ---------- přizpůsobení písma, aby se text vešel jako na papíře ----------
  function prizpusob(el) {
    if (el.tagName === 'TEXTAREA') {
      const gap = +el.dataset.gap;
      const cand = [];
      for (let lh = gap; lh >= 1.25 * FS0 - 1e-6; lh -= 1) cand.push([FS0, lh]);
      for (let fs = FS0 - 0.5; fs >= FS_MIN - 1e-6; fs -= 0.5) cand.push([fs, 1.25 * fs]);
      const set = ([fs, lh]) => { el.style.setProperty('--fs', fs + 'pt'); el.style.setProperty('--lh', lh + 'pt'); };
      const fits = () => el.scrollHeight <= el.clientHeight + 1;
      if (!el.value) { set(cand[0]); el.classList.remove('preteka'); zmenseno(el, false); return; }
      let lo = 0, hi = cand.length - 1, best = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        set(cand[mid]);
        if (fits()) { best = mid; hi = mid - 1; } else lo = mid + 1;
      }
      set(cand[best < 0 ? cand.length - 1 : best]);
      el.classList.toggle('preteka', best < 0);
      zmenseno(el, best !== 0);
    } else {
      let fs = FS0;
      el.style.fontSize = fs + 'pt';
      while (el.value && el.scrollWidth > el.clientWidth + 1 && fs > FS_MIN) {
        fs -= 0.5;
        el.style.fontSize = fs + 'pt';
      }
      el.classList.toggle('preteka', !!el.value && el.scrollWidth > el.clientWidth + 1);
    }
  }

  function zmenseno(el, ano) {
    el.classList.toggle('zmenseno', ano);
    if (el.linky) el.linky.style.display = ano ? 'none' : '';
  }

  function znacky(v, id) {
    const filled = !!(stav[v].t[id] || '').trim();
    document.querySelectorAll(`.znacka[data-pole="${v}-${id}"]`).forEach((z) => { z.hidden = filled; });
  }

  // ---------- DAG: plocha na listu a editor DAGitty v dialogu ----------
  function dagPlocha(e, v) {
    const box = h('div', { class: 'dag' });
    geo(box, e);
    const graf = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    graf.setAttribute('class', 'dag-graf');
    graf.setAttribute('role', 'img');
    box.appendChild(graf);
    const kod = h('div', { class: 'dag-kod' }, box);
    h('div', { class: 'dag-kod-nadpis', text: 'Kód pro dagitty.net' }, kod);
    h('pre', {}, kod);
    h('button', { type: 'button', class: 'dag-vlozit no-print', text: 'Nakreslit DAG v editoru DAGitty' }, box);
    h('button', { type: 'button', class: 'dag-upravit no-print', text: 'Upravit v DAGitty' }, box);
    box.addEventListener('click', () => otevriEditor(v));   // klik kamkoli do plochy otevře editor
    pole[v].set(e.id, { e, el: box });
    return box;
  }

  function dagId(v) { return [...pole[v].values()].find((x) => x.e.k === 'dag'); }

  function vykresliDag(v) {
    const d = dagId(v);
    if (!d) return;
    const box = d.el, kod = stav[v].g;
    box.classList.toggle('ma-kod', !!kod);
    const graf = box.querySelector('.dag-graf'), pre = box.querySelector('pre');
    while (graf.firstChild) graf.removeChild(graf.firstChild);
    pre.textContent = '';
    if (!kod) return;
    pre.textContent = kod.trim().split('\n').map((x) => x.trim()).join('\n');
    const res = Dag.parse(kod);
    if (res.chyba) { graf.setAttribute('aria-label', 'Graf se nepodařilo vykreslit: ' + res.chyba); return; }
    graf.style.width = inch(d.e.w - DAG_KOD_W);
    Dag.render(graf, res.graf, (d.e.w - DAG_KOD_W) * PT, d.e.h * PT);
    graf.setAttribute('aria-label', `DAG: ${res.graf.hrany.map((x) => `${x.a} ${x.op} ${x.b}`).join(', ')}`);
    prizpusobKod(pre);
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

  const PRAZDNY_MODEL = 'dag {\nbb="0,0,1,1"\n}';
  let editorVerze = 'q';
  let editorNacten = null;

  function hlaseniEditoru(text, chyba) {
    const out = document.getElementById('dag-hlaseni');
    out.textContent = text || '';
    out.classList.toggle('chyba', !!chyba);
  }

  function nactiEditor() {
    // editor se načte až při prvním otevření, kdy už má dialog svou velikost
    if (editorNacten) return editorNacten;
    const ifr = document.getElementById('dag-editor');
    editorNacten = new Promise((resolve, reject) => {
      ifr.addEventListener('load', () => {
        const w = ifr.contentWindow;
        if (!w || !w.DAGittyControl) { reject(new Error('editor se nenačetl')); return; }
        // položky menu, které by posílaly model na dagitty.net, se skryjí; manuál je na dagitty.net
        w.document.querySelectorAll('#menu a').forEach((a) => {
          const oc = a.getAttribute('onclick') || '';
          if (/loadOnlineForm|saveOnlineForm|updateOnlineForm|deleteOnlineForm|exportPDF/.test(oc)) a.closest('li').remove();
          if (a.getAttribute('href') === 'manual-3.x.pdf') a.href = 'https://www.dagitty.net/manual-3.x.pdf';
        });
        resolve(w);
      }, { once: true });
      ifr.src = 'dagitty/dags.html';
    });
    return editorNacten;
  }

  async function otevriEditor(v) {
    editorVerze = v;
    const dlg = document.getElementById('dag-dialog');
    hlaseniEditoru('');
    dlg.showModal();
    let w;
    try { w = await nactiEditor(); } catch (_) {
      hlaseniEditoru('Editor DAGitty se nepodařilo načíst.', true);
      editorNacten = null;
      return;
    }
    w.document.getElementById('adj_matrix').value = stav[v].g || PRAZDNY_MODEL;
    try { w.loadDAGFromTextData(); } catch (_) {
      hlaseniEditoru('Uložený kód se do editoru nepodařilo načíst. Zkontrolujte ho v poli Model code.', true);
    }
    w.dispatchEvent(new Event('resize'));
  }

  function kodZEditoru() {
    const w = document.getElementById('dag-editor').contentWindow;
    const d = w.document;
    // kód upravený v poli Model code bez kliknutí na Update DAG se nejdřív načte do grafu
    if (d.getElementById('model_refresh').style.display !== 'none' &&
        d.getElementById('adj_matrix').value !== w.Model.dag_model_text_data) {
      w.loadDAGFromTextData();
    }
    const g = w.Model.dag;
    return g && g.getVertices().length ? g.toString() : '';
  }

  function nastavDialog() {
    const dlg = document.getElementById('dag-dialog');
    document.getElementById('dag-pouzit').addEventListener('click', () => {
      let kod;
      try { kod = kodZEditoru(); } catch (err) {
        // parser DAGitty bere bez uvozovek jen písmena bez diakritiky, číslice, _ a tečku
        hlaseniEditoru('Kód v poli Model code obsahuje chybu. Názvy s diakritikou nebo s mezerou musí být v uvozovkách, ' +
          'například "Věk". Hlášení editoru: ' + (err && err.message ? err.message : err), true);
        return;
      }
      stav[editorVerze].g = kod;
      vykresliDag(editorVerze);
      ulozPozdeji(editorVerze);
      dlg.close();
      const res = kod ? Dag.parse(kod) : null;
      if (res && res.chyba) zprava('Kód je uložený, ale graf se nepodařilo vykreslit: ' + res.chyba, true);
      else if (res && res.graf.varovani.length) zprava(res.graf.varovani.join(' '), true);
    });
    document.getElementById('dag-odebrat').addEventListener('click', () => {
      stav[editorVerze].g = '';
      vykresliDag(editorVerze);
      ulozPozdeji(editorVerze);
      dlg.close();
    });
    document.getElementById('dag-zrusit').addEventListener('click', () => dlg.close());
  }

  // ---------- stav ----------
  function zmenaTextu(v, id, val) {
    if (val) stav[v].t[id] = val; else delete stav[v].t[id];
    ulozPozdeji(v);
  }

  function nastavDoListu(v) {
    for (const [id, { e, el }] of pole[v]) {
      if (e.k === 'field' || e.k === 'input') {
        el.value = stav[v].t[id] || '';
        prizpusob(el);
        if (e.k === 'field') znacky(v, id);
      } else if (e.k === 'check') {
        el.checked = stav[v].c.has(id);
      }
    }
    vykresliDag(v);
  }

  function prepniVerzi(v, aktualizovatOdkaz) {
    aktivni = v;
    document.querySelectorAll('.verze').forEach((w) => w.classList.toggle('aktivni', w.dataset.verze === v));
    document.querySelectorAll('input[name="verze"]').forEach((r) => { r.checked = r.value === v; });
    document.title = `${D.nazev} – ${NAZEV[v].toLowerCase()}`;
    nastavDoListu(v);                                 // měření písma až na viditelné stránce
    try { localStorage.setItem(LS + 'posledni', v); } catch (_) { /* bez localStorage */ }
    if (aktualizovatOdkaz) ulozHned(v, false);
  }

  function jePrazdny(v) {
    const s = stav[v];
    return !Object.keys(s.t).length && !s.c.size && !s.g && !Object.keys(s.cizi.t).length && !s.cizi.c.length;
  }

  // ---------- odkaz: JSON → deflate-raw → base64url ----------
  const b64url = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64url = (s) => {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  };
  async function proud(bytes, stream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }

  async function zakoduj(v) {
    const s = stav[v];
    const o = { l: D.verze, d: v };
    const t = { ...s.cizi.t, ...s.t };
    if (Object.keys(t).length) o.t = t;
    const c = [...s.c, ...s.cizi.c];
    if (c.length) o.c = c.join('');
    if (s.g) o.g = s.g;
    const bytes = new TextEncoder().encode(JSON.stringify(o));
    if (typeof CompressionStream === 'function') return '1' + b64url(await proud(bytes, new CompressionStream('deflate-raw')));
    return '0' + b64url(bytes);
  }

  async function dekoduj(hash) {
    const fmt = hash[0], data = unb64url(hash.slice(1));
    let bytes;
    if (fmt === '1') bytes = await proud(data, new DecompressionStream('deflate-raw'));
    else if (fmt === '0') bytes = data;
    else throw new Error('neznámý formát');
    const o = JSON.parse(new TextDecoder().decode(bytes));
    if (o.d !== 'q' && o.d !== 'k') throw new Error('chybí verze listu');
    return o;
  }

  function prevezmi(o) {
    const v = o.d, s = prazdny();
    const ids = pole[v];
    for (const [id, val] of Object.entries(o.t || {})) {
      if (ids.has(id) && ['field', 'input'].includes(ids.get(id).e.k)) s.t[id] = val; else s.cizi.t[id] = val;
    }
    const c = o.c || '';
    for (let i = 0; i + 5 <= c.length; i += 5) {
      const id = c.slice(i, i + 5);
      if (ids.has(id) && ids.get(id).e.k === 'check') s.c.add(id); else s.cizi.c.push(id);
    }
    s.g = o.g || '';
    stav[v] = s;
    const nezarazeno = Object.keys(s.cizi.t).length + s.cizi.c.length;
    if (o.l !== D.verze && nezarazeno) {               // jen když se něco nepodařilo umístit
      zprava(`Odkaz vznikl z verze ${o.l} listu, stránka ukazuje verzi ${D.verze}. Počet vyplněných položek, ` +
        `které v nové verzi nemají své místo: ${nezarazeno}. V odkazu zůstávají.`, true);
    }
    return v;
  }

  function ulozPozdeji(v) {
    clearTimeout(ulozCasovac);
    ulozCasovac = setTimeout(() => ulozHned(v, true), 300);
  }

  async function ulozHned(v, doProhlizece) {
    clearTimeout(ulozCasovac);
    ulozCasovac = null;
    const prazdne = jePrazdny(v);
    const kod = prazdne ? '' : await zakoduj(v);
    posledniHash = kod;
    history.replaceState(null, '', location.pathname + location.search + (kod ? '#' + kod : ''));
    if (doProhlizece) {
      try {
        if (prazdne) localStorage.removeItem(LS + v); else localStorage.setItem(LS + v, kod);
      } catch (_) { /* bez localStorage */ }
    }
    return kod;
  }

  async function nactiZOdkazu() {
    const hash = location.hash.slice(1);
    if (!hash || hash === posledniHash) return false;
    try {
      const v = prevezmi(await dekoduj(hash));
      posledniHash = hash;
      prepniVerzi(v, false);
      return true;
    } catch (_) {
      zprava('Odkaz se nepodařilo přečíst. Možná není zkopírovaný celý.', true);
      return false;
    }
  }

  async function nactiZProhlizece() {
    for (const v of ['q', 'k']) {
      let kod = null;
      try { kod = localStorage.getItem(LS + v); } catch (_) { /* bez localStorage */ }
      if (!kod) continue;
      try { prevezmi(await dekoduj(kod)); } catch (_) { /* poškozený koncept přeskočit */ }
    }
  }

  // ---------- ovládání ----------
  async function zkopirujOdkaz() {
    if (ulozCasovac) await ulozHned(aktivni, true);
    if (jePrazdny(aktivni)) { zprava('List je prázdný, odkaz by nic neobsahoval.', true); return; }
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      zprava('Odkaz je zkopírovaný.');
    } catch (_) {
      zprava('Odkaz se nepodařilo zkopírovat. Zkopírujte ho z adresního řádku.', true);
    }
  }

  function vymaz() {
    if (jePrazdny(aktivni)) return;
    if (!confirm(`Vymazat všechno, co je vyplněné v listu ${NAZEV[aktivni].toLowerCase()}?`)) return;
    stav[aktivni] = prazdny();
    nastavDoListu(aktivni);
    ulozHned(aktivni, true);
    zprava('List je prázdný.');
  }

  function meritko() {
    const w = document.documentElement.clientWidth - 24;
    const z = Math.min(1, w / (D.stranka.w * 96));
    document.documentElement.style.setProperty('--z', z.toFixed(4));
  }

  async function start() {
    vykresli();
    nastavDialog();
    document.getElementById('nazev-listu').textContent = D.nazev;
    document.getElementById('verze-listu').textContent = `verze listu ${D.verze}`;
    document.querySelectorAll('input[name="verze"]').forEach((r) => r.addEventListener('change', () => prepniVerzi(r.value, true)));
    document.getElementById('odkaz').addEventListener('click', zkopirujOdkaz);
    document.getElementById('tisk').addEventListener('click', () => window.print());
    document.getElementById('vymazat').addEventListener('click', vymaz);
    window.addEventListener('resize', meritko);
    window.addEventListener('hashchange', nactiZOdkazu);
    window.addEventListener('beforeprint', () => {
      document.documentElement.classList.add('tisk');
      pole[aktivni].forEach(({ e, el }) => { if (e.k === 'field' || e.k === 'input') prizpusob(el); });
    });
    window.addEventListener('afterprint', () => document.documentElement.classList.remove('tisk'));
    meritko();
    await nactiZProhlizece();
    let posledni = 'q';
    try { posledni = localStorage.getItem(LS + 'posledni') || 'q'; } catch (_) { /* bez localStorage */ }
    // ?verze=kvali nebo ?verze=kvanti otevře rovnou danou verzi (odkaz třeba z Moodlu)
    const param = { kvali: 'k', kvanti: 'q' }[new URLSearchParams(location.search).get('verze')];
    if (!(await nactiZOdkazu())) prepniVerzi(param || (posledni === 'k' ? 'k' : 'q'), !location.hash);
    // pro kontrolu z konzole (round-trip testy)
    window.checklist = { stav, zakoduj, dekoduj, prevezmi, nastavDoListu, prepniVerzi, ulozHned, pole, get aktivni() { return aktivni; } };
  }

  document.addEventListener('DOMContentLoaded', start);
})();
