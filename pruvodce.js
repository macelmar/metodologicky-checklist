/* Průvodce po krocích.
   Režim s průvodcem ukazuje list po oddílech (kroky níže) s krátkým vysvětlením a tlačítky Zpět a Další; klasický režim
   ukáže celý list. Volí se v úvodním upozornění nebo přepínačem Režim v liště; bez volby se zapne sám, když je list prázdný. Volba se
   pamatuje v prohlížeči (klíč pruvodce). Tisk se nemění: tisková podoba je zvlášť (tisk.js).
   Od verze 29 je krok jeden oddíl protokolu (section.cast s data-oddil) a poslední krok harmonogram. */
'use strict';
window.Pruvodce = (function () {
  const { h } = CL;
  const ODESLANI = 'Harmonogram je nepovinný: rozvrhne fáze práce do termínu odevzdání. Nakonec klikněte nahoře na ' +
    '„Zkopírovat odkaz“ a odkaz pošlete vedoucím. Uložte si ho i pro sebe: list je jen v odkazu a v tomto prohlížeči.';

  // kroky = oddíly protokolu (list_data.js) a na konci harmonogram; text kroku je u oddílu (pruvodce)
  const KROKY = Object.fromEntries(CL.VERZE.map((v) => [v, [
    ...CL.D.listy[v].oddily.map((o) => ({ oddil: o.id, nazev: o.nadpis.replace(/^\d+ · /, ''), text: o.pruvodce })),
    { oddil: '*harmonogram', nazev: 'Harmonogram a odeslání', text: ODESLANI },
  ]]));
  const PORADI = {};

  let zapnuto = null;                 // průvodce; null = zatím nerozhodnuto (rozhodne se po načtení listu)
  const krok = Object.fromEntries(CL.VERZE.map((v) => [v, 0]));
  let panel = null, dole = null;

  // ---------- bloky a kroky ----------
  /** Přímé potomky verze rozdělí do kroků: oddíl podle data-oddil, harmonogram na konec, ostatní k předchozímu. */
  function rozdel(v) {
    const kroky = KROKY[v];
    const skupiny = kroky.map(() => []);
    const wrap = document.querySelector(`#formular .verze[data-verze="${v}"]`);
    let i = 0;
    for (const b of wrap ? wrap.children : []) {
      const id = b.classList.contains('harmonogram-cast') ? '*harmonogram' : b.dataset.oddil;
      const j = id ? kroky.findIndex((k) => k.oddil === id) : -1;
      if (j >= 0) i = j;
      skupiny[i].push(b);
    }
    return skupiny;
  }

  function vykresli() {
    const v = CL.aktivni;
    const vsechny = document.querySelectorAll('#formular .pruvodce-skryto');
    vsechny.forEach((el) => el.classList.remove('pruvodce-skryto'));
    document.documentElement.dataset.pruvodce = zapnuto ? '1' : '0';
    document.querySelector(`input[name=rezim][value=${zapnuto ? 'pruvodce' : 'klasicky'}]`).checked = true;
    if (!zapnuto) { panel.hidden = true; dole.hidden = true; return; }
    const skupiny = rozdel(v);
    const pouzite = (PORADI[v] || skupiny.map((s, i) => i)).filter((i) => skupiny[i] && skupiny[i].length);
    if (!pouzite.includes(krok[v])) krok[v] = pouzite[0] || 0;
    skupiny.forEach((s, i) => { if (i !== krok[v]) s.forEach((b) => b.classList.add('pruvodce-skryto')); });
    const poradi = pouzite.indexOf(krok[v]);
    const k = KROKY[v][krok[v]];
    panel.hidden = false;
    dole.hidden = false;
    panel.innerHTML = '';
    const hlava = h('div', { class: 'pruvodce-hlava' }, panel);
    h('span', { class: 'pruvodce-cislo', text: `Krok ${poradi + 1} z ${pouzite.length}` }, hlava);
    const tecky = h('span', { class: 'pruvodce-tecky' }, hlava);
    pouzite.forEach((i, n) => {
      const b = h('button', { type: 'button', class: 'pruvodce-tecka' + (i === krok[v] ? ' aktivni' : ''),
        'aria-label': `Krok ${n + 1}: ${KROKY[v][i].nazev}`, title: KROKY[v][i].nazev }, tecky);
      b.addEventListener('click', () => jdi(i));
    });
    const vypnout = h('button', { type: 'button', class: 'odkazove pruvodce-vypnout', text: 'Přepnout do klasického režimu' }, hlava);
    vypnout.addEventListener('click', () => nastav(false));
    h('h2', { text: k.nazev }, panel);
    h('p', { text: k.text }, panel);
    navigace(panel, pouzite, poradi);
    dole.innerHTML = '';
    navigace(dole, pouzite, poradi);
  }

  function navigace(el, pouzite, poradi) {
    const nav = h('div', { class: 'pruvodce-nav' }, el);
    const zpet = h('button', { type: 'button', text: '← Zpět' }, nav);
    zpet.disabled = poradi <= 0;
    zpet.addEventListener('click', () => jdi(pouzite[poradi - 1]));
    if (poradi < pouzite.length - 1) {
      const dalsi = h('button', { type: 'button', class: 'hlavni', text: `Další: ${KROKY[CL.aktivni][pouzite[poradi + 1]].nazev} →` }, nav);
      dalsi.addEventListener('click', () => jdi(pouzite[poradi + 1]));
    } else {
      const hotovo = h('button', { type: 'button', class: 'hlavni', text: 'Hotovo: přepnout do klasického režimu' }, nav);
      hotovo.addEventListener('click', () => nastav(false));
    }
  }

  function jdi(i) {
    krok[CL.aktivni] = i;
    vykresli();
    // panel těsně pod lištou (na široké obrazovce je lišta přilepená nahoře a zakrývala by začátek panelu)
    const lista = document.querySelector('.lista');
    const prilepena = lista && getComputedStyle(lista).position === 'sticky' ? lista.offsetHeight : 0;
    window.scrollTo({ top: panel.getBoundingClientRect().top + window.scrollY - prilepena - 12, behavior: 'smooth' });
  }

  function nastav(ano) {
    zapnuto = ano;
    CL.lsSet('pruvodce', ano ? '1' : '0');
    vykresli();
    if (!ano) window.scrollTo({ top: 0 });
  }

  CL.modul({
    init() {
      const form = document.getElementById('formular');
      panel = h('div', { id: 'pruvodce', class: 'pruvodce', role: 'region', 'aria-label': 'Režim s průvodcem', hidden: true });
      form.prepend(panel);
      dole = h('div', { class: 'pruvodce pruvodce-dole', hidden: true }, form);
      document.querySelectorAll('input[name=rezim]').forEach((r) => r.addEventListener('change', () => nastav(r.value === 'pruvodce')));
      // volba v úvodním upozornění (zavření dialogu a „viděno“ u tlačítka uvod-ok obstará app.js)
      document.getElementById('uvod-ok').addEventListener('click', () => { CL.potvrdUvod(); nastav(true); });
      document.getElementById('uvod-cely').addEventListener('click', () => {
        CL.potvrdUvod();
        document.getElementById('uvod').close();
        nastav(false);
      });
      CL.on('verze', (v) => {
        if (zapnuto === null) {
          const pref = CL.lsGet('pruvodce');
          zapnuto = pref === null ? CL.jePrazdny(v) : pref === '1';
        }
        vykresli();
      });
      CL.on('nacteno', () => { if (zapnuto !== null) vykresli(); });
    },
  });

  return { nastav, get zapnuto() { return zapnuto; } };
})();
