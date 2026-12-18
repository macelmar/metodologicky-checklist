/* Metodologický checklist: jádro stránky. Stav listu, odkaz se stavem, ukládání v prohlížeči a do souboru,
   sloučení odkazů, „co je nového“, úvodní upozornění. Webový formulář (formular.js), tisková podoba (tisk.js),
   komentáře (komentare.js) a nástroje (nastroje.js) se připojují přes CL.modul() a události CL.on().
   Stav je jen v odkazu (část za #), v localStorage tohoto prohlížeče a v souboru, který si člověk uloží.
   Odkaz nese jednu verzi listu; odkaz na obě verze má druhou verzi v klíči o (například ukázka vyplněného listu). */
'use strict';
window.CL = (function () {
  const D = window.LIST_DATA;
  const VERZE = Object.keys(D.listy);             // q kvantitativní, k kvalitativní, p přehledová
  const NAZEV = Object.fromEntries(VERZE.map((v) => [v, D.listy[v].nazev]));
  const PARAM = { kvanti: 'q', kvali: 'k', prehled: 'p' };
  const LS = 'pruvodce-checklist:';
  // data nástrojů: síla testu, scénář, předregistrace, měřicí nástroje, tematická mapa, odhad délky, harmonogram,
  // simulace síly testu z DAGu
  const DATA_KLICE = ['p', 's', 'r', 'm', 'tm', 'od', 'gt', 'sp'];

  const stav = Object.fromEntries(VERZE.map((v) => [v, prazdny()]));
  const prvky = Object.fromEntries(VERZE.map((v) => [v, new Map()]));   // id → prvek (pole, vstup, políčko, DAG, bod)
  const moduly = [];
  const posluchaci = {};
  let aktivni = 'q';
  let ulozCasovac = null;
  let posledniHash = '';
  let neulozeno = false;                          // změny od posledního zkopírování odkazu nebo uložení souboru
  let videnoKlic = null, videnoPred = null;       // snímek „naposledy viděno“ pro zvýraznění změn
  let obe = false;                                // odkaz v adresním řádku nese obě verze listu
  const chraneno = new Set();                     // verze, jejichž koncept v prohlížeči patří k jinému listu než otevřený odkaz
  const ostatni = (v) => VERZE.filter((x) => x !== v);

  function prazdny() {
    return { i: '', z: 0, t: {}, c: new Set(), g: '', k: [], p: null, s: null, r: null, m: null, tm: null, od: null, gt: null,
      cizi: { t: {}, c: [] } };
  }
  const noveId = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

  // prvky s id podle oddílů; k: field (víceřádkové pole), input (řádek), check (políčko i bod checklistu), dag
  const DRUH = { pole: 'field', vstup: 'input', check: 'check', dag: 'dag', bod: 'check' };
  for (const v of VERZE) {
    for (const o of D.listy[v].oddily) {
      const pridej = (b, extra = {}) => prvky[v].set(b.id, { ...b, ...extra, k: DRUH[b.b] || DRUH[extra.b], oddil: o.id });
      for (const b of o.bloky) {
        if (b.b === 'pole' || b.b === 'dag') pridej(b);
        else if (b.b === 'radek') b.prvky.filter((x) => x.id).forEach((x) => pridej(x));
        else if (b.b === 'mrizka') b.radky.forEach((r) => r.pole.forEach((x) => pridej(x)));
      }
      for (const x of o.body) pridej({ ...x, b: 'bod', text: x.t, label: x.t, key: 'bod:' + x.t });
    }
  }

  // ---------- pomocné ----------
  function h(tag, attrs, parent) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'style') Object.assign(el.style, v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    if (parent) parent.appendChild(el);
    return el;
  }

  // ---------- ikony nástrojů (čárové, 24 × 24, barvu berou z textu) a tlačítko nástroje ----------
  const IKONY = {
    dag: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="18.5" r="2.5"/>' +
      '<path d="M7.5 6h9M6.3 8.3l4.4 8M17.7 8.3l-4.4 8"/>',
    krivka: '<path d="M3.5 3.5v17h17"/><path d="M6.5 17c3.5 0 4.5-10 8-10.5 2-.3 3.5-.3 5.5-.5"/><path d="M6.5 9.5h13" stroke-dasharray="2 2.5"/>',
    kalkulacka: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="8" y="5.5" width="8" height="3.5" rx=".5"/>' +
      '<path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/>',
    meritko: '<rect x="2.5" y="7.5" width="19" height="9" rx="1.5"/><path d="M6.5 7.5v3M10.5 7.5v4.5M14.5 7.5v3M18.5 7.5v4.5"/>',
    dokument: '<path d="M14 2.5H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-12z"/><path d="M14 2.5v5h5"/><path d="M9 14.5l2 2 4-4"/>',
    bublina: '<path d="M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9l-5 4v-4H4A1.5 1.5 0 0 1 2.5 15V6A1.5 1.5 0 0 1 4 4.5z"/>' +
      '<path d="M7 9h10M7 12h6"/>',
    mapa: '<circle cx="12" cy="12" r="3"/><circle cx="4.5" cy="5" r="2"/><circle cx="19.5" cy="5" r="2"/><circle cx="4.5" cy="19" r="2"/>' +
      '<circle cx="19.5" cy="19" r="2"/><path d="M6 6.5l3.8 3.4M18 6.5l-3.8 3.4M6 17.5l3.8-3.4M18 17.5l-3.8-3.4"/>',
    hodiny: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    kalendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2.5v3M16 2.5v3"/><path d="M6.5 13h6M10 17h7.5"/>',
    nastroje: '<path d="M14.5 6.5a4 4 0 0 0 5 5l-8.5 8.5a2.1 2.1 0 0 1-3-3l8.5-8.5"/><path d="M14.5 6.5l2-2.5 3.5 3.5-2.5 2"/>' +
      '<path d="M4 4l4 4M4 4l1.5-1.5M8 8l1.5 1.5"/>',
  };
  function ikona(nazev) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'ikona');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    s.innerHTML = IKONY[nazev] || '';
    return s;
  }
  /** Tlačítko, které otevírá nástroj: oranžové, s ikonou; text je v .popisek (mění se přes popisek()). */
  function tlacitkoNastroje(text, nazevIkony, rodic, trida = '') {
    const b = h('button', { type: 'button', class: ('nastroj ' + trida).trim() }, rodic);
    b.appendChild(ikona(nazevIkony));
    h('span', { class: 'popisek', text }, b);
    return b;
  }
  const popisek = (b, text) => { b.querySelector('.popisek').textContent = text; };

  function zprava(text, chyba) {
    const z = document.getElementById('zprava');
    z.textContent = text;
    z.classList.toggle('chyba', !!chyba);
    clearTimeout(zprava.t);
    if (text && !chyba) zprava.t = setTimeout(() => { z.textContent = ''; }, 6000);
  }

  /** Pruh pod lištou s textem a tlačítky; vrátí funkci, která ho zavře. */
  function pruh(text, tlacitka) {
    const box = document.getElementById('pruh');
    box.innerHTML = '';
    box.hidden = false;
    h('p', { text }, box);
    const t = h('div', { class: 'pruh-tlacitka' }, box);
    const zavri = () => { box.hidden = true; box.innerHTML = ''; };
    for (const b of tlacitka) {
      const el = h('button', { type: 'button', class: b.hlavni ? 'hlavni' : null, text: b.text }, t);
      el.addEventListener('click', () => { zavri(); if (b.akce) b.akce(); });
    }
    return zavri;
  }

  const on = (udalost, fn) => { (posluchaci[udalost] = posluchaci[udalost] || []).push(fn); };
  const emit = (udalost, ...args) => { for (const fn of posluchaci[udalost] || []) fn(...args); };

  const datum = (min) => {
    const d = new Date(min * 60000);
    return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
  };
  const tedMin = () => Math.round(Date.now() / 60000);
  const datumCas = (min) => {
    const d = new Date(min * 60000);
    return `${datum(min)} v ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  /** Čas poslední změny aktivní verze v horní liště. */
  function ukazCas() {
    const el = document.getElementById('posledni-zmena');
    const z = stav[aktivni] && stav[aktivni].z;
    el.hidden = !z;
    el.textContent = z ? 'Poslední změna ' + datumCas(z) : '';
  }

  // ---------- změny stavu ----------
  function zmenil(v, typ, id, uzivatel = true) {
    if (uzivatel) {
      if (!stav[v].i) stav[v].i = noveId();
      stav[v].z = tedMin();
      if (v === aktivni) ukazCas();
      neulozeno = true;
      document.getElementById('odkaz').classList.add('ceka');
    }
    emit('zmena', v, typ, id);
    ulozPozdeji(v);
  }

  function nastavText(v, id, val) {
    if ((stav[v].t[id] || '') === val) return;
    if (val) stav[v].t[id] = val; else delete stav[v].t[id];
    zmenil(v, 't', id);
  }
  function nastavCheck(v, id, ano) {
    if (stav[v].c.has(id) === ano) return;
    if (ano) stav[v].c.add(id); else stav[v].c.delete(id);
    zmenil(v, 'c', id);
  }
  function nastavDag(v, kod) {
    if (stav[v].g === kod) return;
    stav[v].g = kod;
    zmenil(v, 'g', 'dag');
  }
  function nastavData(v, klic, hodnota) {
    stav[v][klic] = hodnota;
    zmenil(v, klic, klic);
  }

  function jePrazdny(v) {
    const s = stav[v];
    return !Object.keys(s.t).length && !s.c.size && !s.g && !s.k.length && !DATA_KLICE.some((k) => s[k]) &&
      !Object.keys(s.cizi.t).length && !s.cizi.c.length;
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

  /** Stav jedné verze jako prostý objekt (klíče co nejkratší kvůli délce odkazu). */
  function doObjektu(v, s = stav[v]) {
    const o = { l: D.verze, d: v };
    if (s.i) o.i = s.i;
    if (s.z) o.z = s.z;
    const t = { ...s.cizi.t, ...s.t };
    if (Object.keys(t).length) o.t = t;
    const c = [...s.c, ...s.cizi.c].sort();
    if (c.length) o.c = c.join('');
    if (s.g) o.g = s.g;
    if (s.k.length) o.k = s.k;
    for (const k of DATA_KLICE) if (s[k]) o[k] = s[k];
    return o;
  }

  function zObjektu(o) {
    const v = o.d, s = prazdny();
    const ids = prvky[v];
    s.i = o.i || '';
    s.z = Number(o.z) || 0;
    const t = { ...(o.t || {}) };
    // pole, která byla na listu v28 na dvou řádcích: druhý řádek se připojí k prvnímu
    for (const [stare, nove] of Object.entries((D.pripojit || {})[v] || {})) {
      if (!t[stare]) continue;
      t[nove] = [t[nove], t[stare]].filter(Boolean).join('\n');
      delete t[stare];
    }
    for (const [id, val] of Object.entries(t)) {
      if (ids.has(id) && ['field', 'input'].includes(ids.get(id).k)) s.t[id] = val; else s.cizi.t[id] = val;
    }
    const c = o.c || '';
    for (let i = 0; i + 5 <= c.length; i += 5) {
      const id = c.slice(i, i + 5);
      if (ids.has(id) && ids.get(id).k === 'check') s.c.add(id); else s.cizi.c.push(id);
    }
    s.g = o.g || '';
    s.k = Array.isArray(o.k) ? o.k : [];
    for (const k of DATA_KLICE) s[k] = o[k] || null;
    return s;
  }

  /** Zakóduje verzi v; s druha = true přidá do odkazu i druhou verzi (klíč o). */
  async function zakoduj(v, s, druha) {
    const o = doObjektu(v, s);
    if (druha) {
      const dalsi = ostatni(v).filter((x) => !jePrazdny(x)).map((x) => doObjektu(x));
      if (dalsi.length) o.o = dalsi.length === 1 ? dalsi[0] : dalsi;
    }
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
    if (!VERZE.includes(o.d)) throw new Error('chybí verze listu');
    // další verze v klíči o: jedna (objekt) nebo víc (pole); normalizuje se na pole
    o.o = (Array.isArray(o.o) ? o.o : o.o ? [o.o] : []).filter((x) => x && VERZE.includes(x.d) && x.d !== o.d);
    if (!o.o.length) delete o.o;
    return o;
  }
  /** Z odkazu (i z odkazu na víc verzí) vybere část pro verzi v; když ji nemá, vrátí první verzi. */
  const castPro = (o, v) => (o.d !== v && o.o && o.o.find((x) => x.d === v)) || o;

  function nastavStav(v, s, oznamitVerzi = true) {
    stav[v] = s;
    if (v === aktivni) ukazCas();
    const nezarazeno = Object.keys(s.cizi.t).length + s.cizi.c.length;
    if (oznamitVerzi && nezarazeno) {
      zprava(`Odkaz vznikl ze starší verze listu. Počet vyplněných položek, které v nové verzi nemají své místo: ` +
        `${nezarazeno}. V odkazu zůstávají.`, true);
    }
    emit('nacteno', v);
  }

  // ---------- ukládání: odkaz v adresním řádku, localStorage, snímek „viděno“ ----------
  function ulozPozdeji(v) {
    clearTimeout(ulozCasovac);
    ulozCasovac = setTimeout(() => ulozHned(v, true), 300);
  }

  async function ulozHned(v, doProhlizece) {
    clearTimeout(ulozCasovac);
    ulozCasovac = null;
    const prazdne = jePrazdny(v);
    const kod = prazdne ? '' : await zakoduj(v);
    // do odkazu jde i druhá verze, pokud byl otevřený odkaz na obě verze (nebo zkopírovaný) a druhá verze není prázdná
    const kodOdkazu = kod && obe && ostatni(v).some((x) => !jePrazdny(x)) ? await zakoduj(v, undefined, true) : kod;
    posledniHash = kodOdkazu;
    history.replaceState(null, '', location.pathname + location.search + (kodOdkazu ? '#' + kodOdkazu : ''));
    // koncept jiného listu v tomto prohlížeči se nepřepisuje; změny otevřeného odkazu zůstávají jen v odkazu
    if (doProhlizece && !chraneno.has(v) && potvrzeno()) {
      try {
        if (prazdne) localStorage.removeItem(LS + v); else localStorage.setItem(LS + v, kod);
        if (stav[v].i && kod) {
          localStorage.setItem(LS + 'videno:' + stav[v].i, JSON.stringify({ t: tedMin(), s: kod }));
          videnoKlic = null;                        // vlastní uložení je novější než stav při otevření odkazu
        }
      } catch (_) { /* bez localStorage */ }
    }
    return kodOdkazu;
  }

  // Do prohlížeče se ukládá až po potvrzení oznámení v úvodním okně (klíč POTVRZENI). Ukládání je nezbytné pro funkci,
  // kterou uživatel používá (rozpracovaný list), proto se nedá odmítnout, jen vzít na vědomí. Nová verze oznámení = nový klíč.
  const POTVRZENI = 'uvod-v2';
  let potvrzenoTed = false;                         // platí i v prohlížeči bez úložiště, jinak by se okno otevíralo dokola
  const potvrzeno = () => { if (potvrzenoTed) return true; try { return !!localStorage.getItem(LS + POTVRZENI); } catch (_) { return false; } };
  const potvrdUvod = () => { potvrzenoTed = true; try { localStorage.setItem(LS + POTVRZENI, '1'); } catch (_) { /* bez localStorage */ } };
  const lsGet = (k) => { try { return localStorage.getItem(LS + k); } catch (_) { return null; } };
  const lsSet = (k, val) => { if (!potvrzeno()) return; try { localStorage.setItem(LS + k, val); } catch (_) { /* bez localStorage */ } };

  /** Smaže z tohoto prohlížeče vše, co si stránka uložila; list v adresním řádku zůstane. */
  function smazData() {
    if (!confirm('Smazat z tohoto prohlížeče všechno, co si stránka uložila: rozpracované listy obou verzí, jméno pro komentáře ' +
      'a volby? Listy v uložených odkazech a souborech zůstanou.')) return;
    try { Object.keys(localStorage).filter((k) => k.startsWith(LS)).forEach((k) => localStorage.removeItem(k)); } catch (_) { /* */ }
    neulozeno = false;
    location.reload();
  }

  // ---------- rozdíly mezi dvěma stavy (co je nového) ----------
  function rozdil(v, pred, ted) {
    const zmeny = new Map();                      // id → stará hodnota (text, true/false, kód DAGu)
    const ids = new Set([...Object.keys(pred.t), ...Object.keys(ted.t)]);
    for (const id of ids) if ((pred.t[id] || '') !== (ted.t[id] || '')) zmeny.set(id, pred.t[id] || '');
    for (const id of new Set([...pred.c, ...ted.c])) if (pred.c.has(id) !== ted.c.has(id)) zmeny.set(id, pred.c.has(id));
    const dagId = [...prvky[v].values()].find((e) => e.k === 'dag');
    if ((pred.g || '') !== (ted.g || '') && dagId) zmeny.set(dagId.id, pred.g || '');
    const stare = new Set(pred.k.map((x) => x.i));
    const odpovediPred = new Set(pred.k.flatMap((x) => (x.o || []).map((o) => o.i)));
    const noveKomentare = ted.k.filter((x) => !stare.has(x.i)).length +
      ted.k.flatMap((x) => x.o || []).filter((o) => !odpovediPred.has(o.i)).length;
    const nastroje = DATA_KLICE.filter((k) => JSON.stringify(pred[k]) !== JSON.stringify(ted[k]));
    return { zmeny, noveKomentare, nastroje };
  }

  function popisRozdilu(r) {
    const casti = [];
    const pole = [...r.zmeny.values()].filter((x) => typeof x === 'string').length;
    const body = [...r.zmeny.values()].filter((x) => typeof x === 'boolean').length;
    const tvar = (n, jeden, dva, pet) => `${n} ${n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pet}`;
    if (pole) casti.push(tvar(pole, 'pole', 'pole', 'polí'));
    if (body) casti.push(tvar(body, 'zaškrtnutí', 'zaškrtnutí', 'zaškrtnutí'));
    const k = r.noveKomentare;
    if (k) casti.push(tvar(k, 'nový komentář nebo odpověď', 'nové komentáře nebo odpovědi', 'nových komentářů nebo odpovědí'));
    if (r.nastroje.length) casti.push(tvar(r.nastroje.length, 'příloha', 'přílohy', 'příloh'));
    return casti.join(', ');
  }

  function ukazZmeny(v, r, text) {
    emit('zmeny', v, r.zmeny);
    if (!r.zmeny.size && !r.noveKomentare && !r.nastroje.length) return;
    pruh(`${text} ${popisRozdilu(r)}. Změněná místa jsou v listu zvýrazněná.`, [
      { text: 'Skrýt zvýraznění', hlavni: true, akce: () => { emit('zmeny', v, new Map()); oznacVideno(); } },
    ]);
  }

  function oznacVideno() {
    if (!videnoKlic) return;
    lsSet('videno:' + videnoKlic.i, JSON.stringify({ t: tedMin(), s: videnoKlic.kod }));
    videnoKlic = null;
  }

  // ---------- slučování ----------
  function slucKomentare(a, b) {
    const mapa = new Map();
    for (const x of [...a, ...b]) {
      const dosud = mapa.get(x.i);
      if (!dosud) { mapa.set(x.i, JSON.parse(JSON.stringify(x))); continue; }
      const novejsi = (x.u || x.t) > (dosud.u || dosud.t) ? x : dosud;
      const odpovedi = new Map();
      for (const o of [...(dosud.o || []), ...(x.o || [])]) odpovedi.set(o.i, o);
      mapa.set(x.i, { ...JSON.parse(JSON.stringify(novejsi)), o: [...odpovedi.values()].sort((p, q) => p.t - q.t) });
    }
    return [...mapa.values()].sort((p, q) => p.t - q.t);
  }

  /** Obsah listu k porovnání, bez času poslední změny. */
  function obsah(v, s) {
    const o = doObjektu(v, s);
    delete o.z;
    return JSON.stringify(o);
  }

  /** Nabídne sloučení, když otevřený odkaz nebo soubor patří ke stejnému listu jako koncept v prohlížeči. */
  async function nabidniSlouceni(v, zOdkazu, puvod, coNoveho = '') {
    let koncept = null;
    const kod = lsGet(v);
    if (kod) { try { koncept = zObjektu(await dekoduj(kod)); } catch (_) { koncept = null; } }
    if (!koncept || !koncept.i || koncept.i !== zOdkazu.i) return false;
    if (obsah(v, koncept) === obsah(v, zOdkazu)) return false;
    const ja = mojeIdentita();
    const vedouci = ja && ja.r === 'v';
    const slouc = (zaklad) => {
      const s = zObjektu(doObjektu(v, zaklad));
      s.k = slucKomentare(koncept.k, zOdkazu.k);
      s.z = tedMin();
      nastavStav(v, s, false);
      ulozHned(v, true);
      zprava('Sloučeno: komentáře z obou verzí jsou v listu.');
    };
    // kdy se která verze naposledy změnila; novější se označí v textu i na tlačítku
    const kz = koncept.z || 0, oz = zOdkazu.z || 0;
    const novejsi = kz && oz && kz !== oz ? (oz > kz ? 'o' : 'k') : '';
    const cas = (z, ktera) => (z ? datumCas(z) : 'není známá') + (novejsi === ktera ? ' (novější)' : '');
    const kde = puvod === 'odkazu' ? 'v odkazu' : 'v souboru';
    const tlacitka = [
      { text: (puvod === 'odkazu' ? 'Text z ' : 'Text ze ') + puvod + (novejsi === 'o' ? ' (novější)' : '') + ' + všechny komentáře', hlavni: vedouci,
        akce: () => slouc(zOdkazu) },
      { text: 'Můj text' + (novejsi === 'k' ? ' (novější)' : '') + ' + všechny komentáře', hlavni: !vedouci,
        akce: () => slouc(koncept) },
      { text: 'Ponechat jen ' + (puvod === 'odkazu' ? 'odkaz' : 'soubor'), akce: () => {} },
    ];
    pruh(`${coNoveho ? coNoveho + ' ' : ''}Tento ${puvod === 'odkazu' ? 'odkaz' : 'soubor'} patří k listu, který máte ` +
      'rozpracovaný v tomto prohlížeči, a obě verze se liší. ' +
      `Poslední změna ${kde}: ${cas(oz, 'o')}. Ve vašem rozpracovaném listu: ${cas(kz, 'k')}. ` +
      'Komentáře se sečtou. Vyberte, jaký text listu zůstane.', tlacitka);
    return true;
  }

  // ---------- načtení z odkazu, z prohlížeče, ze souboru ----------
  async function nactiZOdkazu() {
    const hash = location.hash.slice(1);
    if (!hash || hash === posledniHash) return false;
    let o;
    try { o = await dekoduj(hash); } catch (_) {
      zprava('Odkaz se nepodařilo přečíst. Možná není zkopírovaný celý.', true);
      return false;
    }
    const v = o.d, s = zObjektu(o);
    posledniHash = hash;
    const staryPruh = document.getElementById('pruh');      // oznámení k předchozímu odkazu už neplatí
    staryPruh.hidden = true;
    staryPruh.innerHTML = '';
    obe = !!o.o;
    for (const x of [o, ...(o.o || [])]) await chran(x.d, x.i || '');
    nastavStav(v, s);
    for (const x of o.o || []) nastavStav(x.d, zObjektu(x), false);
    prepniVerzi(v, false);
    // co je nového od poslední návštěvy tohoto listu v tomto prohlížeči; autor/ka listu vidí jen nové komentáře
    // (text v odkazu od vedoucích bývá starší než vlastní koncept), vedoucí i změněná pole
    let r = null, kdy = null;
    if (s.i) {
      const videno = lsGet('videno:' + s.i);
      videnoKlic = { i: s.i, kod: hash };
      if (videno) {
        try {
          const { t, s: kod } = JSON.parse(videno);
          if (kod !== hash) { videnoPred = zObjektu(await dekoduj(kod)); r = rozdil(v, videnoPred, s); kdy = t; }
        } catch (_) { /* poškozený snímek přeskočit */ }
      } else {
        oznacVideno();
      }
    }
    const ja = mojeIdentita();
    if (r && !(ja && ja.r === 'v')) { r.zmeny = new Map(); r.nastroje = []; }
    const jeNovinka = r && (r.zmeny.size || r.noveKomentare || r.nastroje.length);
    const text = jeNovinka ? `Od vaší poslední návštěvy (${datum(kdy)}) se změnilo: ${popisRozdilu(r)}.` : '';
    const nabidnuto = await nabidniSlouceni(v, s, 'odkazu', text);
    if (jeNovinka) {
      if (nabidnuto) emit('zmeny', v, r.zmeny);
      else ukazZmeny(v, r, `Od vaší poslední návštěvy (${datum(kdy)}) se v listu změnilo:`);
    }
    if (chraneno.size && document.getElementById('pruh').hidden) {
      const ktere = VERZE.filter((x) => chraneno.has(x)).map((x) => NAZEV[x].toLowerCase()).join(' a ');
      pruh(`Odkaz obsahuje jiný list, než máte rozpracovaný v tomto prohlížeči (${ktere}). Váš rozpracovaný list zůstává ` +
        'uložený v prohlížeči a tento odkaz ho nepřepíše. Co změníte v otevřeném listu, bude jen v odkazu v adresním řádku.', [
        { text: 'Rozumím', hlavni: true },
        { text: 'Otevřít můj rozpracovaný list', akce: () => location.assign(location.pathname + location.search) },
      ]);
    }
    return true;
  }

  /** Verzi v chrání, když je v prohlížeči neprázdný koncept jiného listu (jiné i) než ten, který se otevírá. */
  async function chran(v, i) {
    chraneno.delete(v);
    const kod = lsGet(v);
    if (!kod) return;
    try {
      const o = await dekoduj(kod);
      if (o.i && o.i !== i) chraneno.add(v);
    } catch (_) { /* poškozený koncept přeskočit */ }
  }

  async function nactiZProhlizece() {
    for (const v of VERZE) {
      const kod = lsGet(v);
      if (!kod) continue;
      try { nastavStav(v, zObjektu(await dekoduj(kod)), false); } catch (_) { /* poškozený koncept přeskočit */ }
    }
  }

  function ulozSoubor() {
    const v = aktivni;
    if (jePrazdny(v)) { zprava('List je prázdný, není co uložit.', true); return; }
    const data = { format: 'metodologicky-checklist', verzeListu: D.verze, ulozeno: new Date().toISOString(), list: doObjektu(v) };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob),
      download: `metodologicky-checklist-${{ q: 'kvanti', k: 'kvali', p: 'prehled' }[v]}-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    ulozeno();
    zprava('Soubor je uložený ve složce pro stažené soubory.');
  }

  async function nactiSoubor(file) {
    let o, ulozenoKdy;
    try {
      const data = JSON.parse(await file.text());
      o = data.list;
      ulozenoKdy = data.ulozeno;
      if (data.format !== 'metodologicky-checklist' || !o || !VERZE.includes(o.d)) throw new Error('formát');
    } catch (_) { zprava('Soubor se nepodařilo přečíst. Je to soubor uložený z této stránky?', true); return; }
    const v = o.d, s = zObjektu(o);
    if (!s.z && ulozenoKdy) s.z = Math.round(Date.parse(ulozenoKdy) / 60000) || 0;   // soubor ze starší verze stránky
    if (await nabidniSlouceni(v, s, 'souboru')) { prepniVerzi(v, false); return; }
    if (!jePrazdny(v) && obsah(v, stav[v]) !== obsah(v, s) &&
        !confirm(`Nahradit vyplněný list (${NAZEV[v].toLowerCase()}) obsahem souboru?`)) return;
    nastavStav(v, s);
    prepniVerzi(v, false);
    await ulozHned(v, true);
    zprava('List je načtený ze souboru.');
  }

  async function porovnatSOdkazem(text) {
    const hash = (text.split('#')[1] || '').trim();
    if (!hash) { zprava('V textu není odkaz na list (část za #).', true); return; }
    let s;
    try { s = zObjektu(castPro(await dekoduj(hash), aktivni)); } catch (_) { zprava('Odkaz se nepodařilo přečíst.', true); return; }
    const v = aktivni;
    if (s.i && stav[v].i && s.i !== stav[v].i) zprava('Pozor: vložený odkaz je k jinému listu.', true);
    const r = rozdil(v, s, stav[v]);
    if (!r.zmeny.size && !r.noveKomentare && !r.nastroje.length) { zprava('Proti vloženému odkazu se nic nezměnilo.'); return; }
    ukazZmeny(v, r, 'Proti vloženému odkazu se v listu změnilo:');
  }

  async function sloucitSOdkazem(text) {
    const hash = (text.split('#')[1] || '').trim();
    let s;
    try { s = zObjektu(castPro(await dekoduj(hash), aktivni)); } catch (_) { zprava('Odkaz se nepodařilo přečíst.', true); return; }
    const v = aktivni;
    if (s.i && stav[v].i && s.i !== stav[v].i && !confirm('Vložený odkaz je k jinému listu. Přesto z něj převzít komentáře?')) return;
    stav[v].k = slucKomentare(stav[v].k, s.k);
    emit('nacteno', v);
    zmenil(v, 'k', null);
    zprava(`Komentáře z vloženého odkazu jsou v listu (celkem ${stav[v].k.length}).`);
  }

  // ---------- identita pro komentáře (jen v tomto prohlížeči) ----------
  function mojeIdentita() {
    try { return JSON.parse(lsGet('ja') || 'null'); } catch (_) { return null; }
  }
  function nastavIdentitu(n, r) { lsSet('ja', JSON.stringify({ n, r })); }

  // ---------- ovládání ----------
  function ulozeno() {
    neulozeno = false;
    document.getElementById('odkaz').classList.remove('ceka');
  }

  async function zkopirujOdkaz() {
    if (ulozCasovac) await ulozHned(aktivni, true);
    if (jePrazdny(aktivni)) { zprava('List je prázdný, odkaz by nic neobsahoval.', true); return; }
    try {
      await navigator.clipboard.writeText(location.href);
      ulozeno();
      zprava('Odkaz je zkopírovaný. Uložte si ho, nebo ho pošlete vedoucím.');
    } catch (_) {
      zprava('Odkaz se nepodařilo zkopírovat. Zkopírujte ho z adresního řádku.', true);
    }
  }

  async function zkopirujObe() {
    if (ulozCasovac) await ulozHned(aktivni, true);
    if (VERZE.filter((x) => !jePrazdny(x)).length < 2) {
      zprava('Odkaz na víc verzí jde zkopírovat, až budou vyplněné aspoň dvě verze listu.', true);
      return;
    }
    obe = true;
    await ulozHned(aktivni, false);
    try {
      await navigator.clipboard.writeText(location.href);
      ulozeno();
      zprava('Odkaz na všechny vyplněné verze listu je zkopírovaný. Kdo ho otevře, přepne mezi verzemi nahoře.');
    } catch (_) {
      zprava('Odkaz se nepodařilo zkopírovat. Zkopírujte ho z adresního řádku.', true);
    }
  }

  function vymaz() {
    if (jePrazdny(aktivni)) return;
    if (!confirm(`Vymazat všechno, co je vyplněné v listu (${NAZEV[aktivni].toLowerCase()}), včetně komentářů?`)) return;
    stav[aktivni] = prazdny();
    ukazCas();
    emit('nacteno', aktivni);
    ulozHned(aktivni, true);
    ulozeno();
    zprava('List je prázdný.');
  }

  function prepniVerzi(v, aktualizovatOdkaz) {
    aktivni = v;
    ukazCas();
    document.documentElement.dataset.verze = v;
    document.querySelectorAll('input[name="verze"]').forEach((r) => { r.checked = r.value === v; });
    document.title = `${D.nazev} – ${NAZEV[v].toLowerCase()}`;
    lsSet('posledni', v);
    emit('verze', v);
    if (aktualizovatOdkaz) ulozHned(v, false);
  }

  function uvod(vzdy) {
    const dlg = document.getElementById('uvod');
    if (!vzdy && potvrzeno()) return;
    dlg.showModal();
    // otevřeno při načtení: fokus se po zavření nemá kam vrátit, další Tab by skočil na konec stránky → na začátek listu
    if (!vzdy) dlg.addEventListener('close', () => {
      const f = document.activeElement;
      if (!f || f === document.body || dlg.contains(f)) document.getElementById('formular').focus({ preventScroll: true });
    }, { once: true });
  }

  function menu() {
    // nástroje mají všude stejnou ikonu a barvu: nabídka v liště a záhlaví editoru DAGitty
    document.querySelector('.nabidka-nastroje > summary').prepend(ikona('nastroje'));
    document.getElementById('dag-titulek').prepend(ikona('dag'));
    // rozbalovací nabídky v liště: zavřít ostatní a po kliknutí na položku
    document.querySelectorAll('.nabidka').forEach((d) => {
      d.addEventListener('toggle', () => {
        if (d.open) document.querySelectorAll('.nabidka').forEach((o) => { if (o !== d) o.open = false; });
      });
      d.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { d.open = false; }));
    });
    document.addEventListener('click', (e) => {
      document.querySelectorAll('.nabidka[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; });
    });
    // Esc zavře otevřenou nabídku a vrátí fokus na její tlačítko
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const d = document.querySelector('.nabidka[open]');
      if (!d) return;
      d.open = false;
      d.querySelector('summary').focus();
    });
  }

  function vlozeniOdkazu(nadpis, popis, akce) {
    const dlg = document.getElementById('vlozit-odkaz');
    dlg.querySelector('h2').textContent = nadpis;
    dlg.querySelector('p').textContent = popis;
    const ta = dlg.querySelector('textarea');
    ta.value = '';
    dlg.showModal();
    dlg.querySelector('.ok').onclick = () => { dlg.close(); akce(ta.value); };
    dlg.querySelector('.zrusit').onclick = () => dlg.close();
  }

  /** Krátký odkaz ?ukazka: načte ukázku vyplněného listu (obě verze) ze souboru ukazka.txt a dá ji do odkazu za #.
      Odkaz s # má přednost, aby se úpravy ukázky po obnovení stránky neztratily. */
  async function ukazka() {
    const parametry = new URLSearchParams(location.search);
    if (!parametry.has('ukazka') || location.hash.length > 1) return;
    try {
      const r = await fetch('ukazka.txt', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      const kod = (await r.text()).trim();
      parametry.delete('ukazka');
      const zbytek = parametry.toString();
      history.replaceState(null, '', location.pathname + (zbytek ? '?' + zbytek : '') + '#' + kod);
    } catch (_) {
      zprava('Ukázku vyplněného listu se nepodařilo načíst.', true);
    }
  }

  async function start() {
    document.getElementById('nazev-listu').textContent = D.nazev;
    for (const m of moduly) if (m.init) m.init();
    document.querySelectorAll('input[name="verze"]').forEach((r) => r.addEventListener('change', () => prepniVerzi(r.value, true)));
    document.getElementById('odkaz').addEventListener('click', zkopirujOdkaz);
    document.getElementById('odkaz-obe').addEventListener('click', zkopirujObe);
    document.getElementById('vytisknout').addEventListener('click', () => window.print());
    document.getElementById('vymazat').addEventListener('click', vymaz);
    document.getElementById('jak').addEventListener('click', () => uvod(true));
    document.getElementById('uvod-ok').addEventListener('click', () => { potvrdUvod(); document.getElementById('uvod').close(); });
    // oznámení o ukládání je povinné: bez volby režimu se okno nezavře (Esc ani druhé Esc)
    document.getElementById('uvod').addEventListener('cancel', (e) => { if (!potvrzeno()) e.preventDefault(); });
    document.getElementById('uvod').addEventListener('close', () => {
      if (!potvrzeno()) setTimeout(() => document.getElementById('uvod').showModal(), 0);
    });
    document.getElementById('smazat-data').addEventListener('click', smazData);
    document.getElementById('ulozit-soubor').addEventListener('click', ulozSoubor);
    const vstup = document.getElementById('soubor-vstup');
    document.getElementById('nacist-soubor').addEventListener('click', () => vstup.click());
    vstup.addEventListener('change', () => { if (vstup.files[0]) nactiSoubor(vstup.files[0]); vstup.value = ''; });
    document.getElementById('porovnat').addEventListener('click', () => vlozeniOdkazu('Porovnat s jiným odkazem',
      'Vložte starší odkaz na tento list. Stránka zvýrazní, co se od té doby změnilo.', porovnatSOdkazem));
    document.getElementById('sloucit').addEventListener('click', () => vlozeniOdkazu('Převzít komentáře z jiného odkazu',
      'Vložte odkaz, ve kterém jsou komentáře (například od vedoucích). Text listu zůstane, komentáře se přidají.', sloucitSOdkazem));
    menu();
    window.addEventListener('hashchange', nactiZOdkazu);
    window.addEventListener('pagehide', oznacVideno);
    window.addEventListener('beforeunload', (e) => {
      if (neulozeno && !jePrazdny(aktivni)) { e.preventDefault(); e.returnValue = ''; }
    });
    window.addEventListener('beforeprint', () => emit('tisk-pred', aktivni));
    window.addEventListener('afterprint', () => emit('tisk-po', aktivni));
    await nactiZProhlizece();
    await ukazka();
    const posledni = lsGet('posledni') || 'q';
    const param = PARAM[new URLSearchParams(location.search).get('verze')];
    if (!(await nactiZOdkazu())) prepniVerzi(param || (VERZE.includes(posledni) ? posledni : 'q'), !location.hash);
    uvod(false);
  }

  document.addEventListener('DOMContentLoaded', start);

  return {
    D, VERZE, NAZEV, LS, stav, prvky, h, zprava, pruh, on, emit, datum, tedMin, noveId,
    modul: (m) => moduly.push(m),
    get aktivni() { return aktivni; },
    nastavText, nastavCheck, nastavDag, nastavData, zmenil, jePrazdny,
    zakoduj, dekoduj, doObjektu, zObjektu, nastavStav, ulozHned, prepniVerzi, rozdil, slucKomentare,
    mojeIdentita, nastavIdentitu, lsGet, lsSet, potvrdUvod, ikona, tlacitkoNastroje, popisek,
  };
})();
