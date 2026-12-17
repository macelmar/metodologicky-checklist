/* Průvodce po krocích.
   Režim s průvodcem ukazuje list po částech (kroky níže) s krátkým vysvětlením a tlačítky Zpět a Další; klasický režim
   ukáže celý list. Volí se v úvodním upozornění nebo přepínačem Režim v liště; bez volby se zapne sám, když je list prázdný. Volba se
   pamatuje v prohlížeči (klíč pruvodce). Tisk se nemění: tisková podoba je zvlášť (tisk.js).
   Kroky začínají prvním blokem listu, který splní podmínku `zacatek`; když prvek v nové verzi listu chybí, krok se
   spojí s předchozím a nic se nerozbije. Bloky = přímé potomky sekcí .cast (řádky, pole, checklist, karta DAGu…). */
'use strict';
window.Pruvodce = (function () {
  const { h } = CL;
  const obsahuje = (id) => (b) => b.matches(`[data-kotva="${id}"]`) || !!b.querySelector(`[data-kotva="${id}"]`);
  const nadpis = (re) => (b) => b.tagName === 'H2' && re.test(b.textContent) && !b.closest('.checklist');
  const podnadpis = (re) => (b) => b.tagName === 'H3' && re.test(b.textContent) && !b.closest('.checklist');
  const checklist = (b) => b.classList.contains('checklist');
  const harmonogram = (b) => b.classList.contains('harmonogram-cast');
  const dag = (b) => b.classList.contains('dag-karta') && !b.classList.contains('mapa-karta');
  const ODESLANI = 'Harmonogram je nepovinný: rozvrhne fáze práce do termínu odevzdání. Nakonec klikněte nahoře na ' +
    '„Zkopírovat odkaz“ a odkaz pošlete vedoucím. Uložte si ho i pro sebe: list je jen v odkazu a v tomto prohlížeči.';

  const KROKY = {
    q: [
      { zacatek: () => true, nazev: 'Kdo a co',
        text: 'Jméno, typ práce, vedoucí a pracovní název. Když ještě téma jisté nemáte, vyplňte list k tématu, které zvažujete.' },
      { zacatek: nadpis(/^1/), nazev: 'Otázka a hypotézy',
        text: 'Označte, v jaké fázi práce jste a jaký typ otázky máte. Pak napište hlavní výzkumnou otázku, hypotézy ' +
          'a research gap. Hypotéza má směr (víc, nebo méně) a důvod opřený o teorii nebo dřívější studie.' },
      { zacatek: dag, nazev: 'DAG',
        text: 'Zakreslete, co podle vás co ovlivňuje: prediktor, závislou proměnnou a proměnné, které mohou ovlivňovat ' +
          'obě, i ty, které měřit nebudete. Stránka pak určí, co kontrolovat. DAG můžete nakreslit i rukou na vytištěný list.' },
      { zacatek: checklist, nazev: 'Co si rozmyslet: otázka a DAG',
        text: 'Projděte body a zaškrtněte, co máte vyřešené. Nezaškrtnuté body jsou podklad pro konzultaci s vedoucími.' },
      { zacatek: nadpis(/^2/), nazev: 'Design a měření',
        text: 'Vyberte design. Ke každé proměnné napište, co přesně jí myslíte (konstrukt) a čím ji změříte (nástroj).' },
      { zacatek: obsahuje('uszn2'), nazev: 'Vzorek a analýza',
        text: 'Kdo bude ve vzorku, kolik lidí a proč právě tolik. Počet spočítá kalkulačka síly testu. Nakonec analýza ' +
          'a proměnné, které podle DAGu kontrolujete.' },
      { zacatek: obsahuje('pg6lv'), nazev: 'Co budete tvrdit',
        text: 'Předem si napište, co budete tvrdit, když hypotéza vyjde a když nevyjde, co může závěry ohrozit a co ' +
          'chcete probrat s vedoucími.' },
      { zacatek: checklist, nazev: 'Co si rozmyslet: design, vzorek a analýza',
        text: 'Zaškrtněte, co máte vyřešené. Nezaškrtnuté body proberte s vedoucími.' },
      { zacatek: harmonogram, nazev: 'Harmonogram a odeslání', text: ODESLANI },
    ],
    k: [
      { zacatek: () => true, nazev: 'Kdo a co',
        text: 'Jméno, typ práce, vedoucí a pracovní název. Když ještě téma jisté nemáte, vyplňte list k tématu, které zvažujete.' },
      { zacatek: nadpis(/^1/), nazev: 'Fenomén a otázky',
        text: 'Označte, v jaké fázi práce jste. Popište fenomén, který zkoumáte, a napište hlavní otázku (Jak…? Co…?), ' +
          'research gap a nejvýš tři dílčí otázky.' },
      { zacatek: podnadpis(/reflexivit/i), nazev: 'Kritická reflexivita',
        text: 'Napište, jaký máte k tématu vztah a co čekáte, že najdete. Pomůže vám to nehledat v rozhovorech jen ' +
          'potvrzení vlastních očekávání.' },
      { zacatek: checklist, nazev: 'Co si rozmyslet',
        text: 'Projděte body a zaškrtněte, co máte vyřešené. Nezaškrtnuté body jsou podklad pro konzultaci s vedoucími.' },
      { zacatek: nadpis(/^2/), nazev: 'Participanti',
        text: 'Koho oslovíte, kolik lidí a podle čeho poznáte, že jich je dost.' },
      { zacatek: obsahuje('kf7vl'), nazev: 'Data a záznam',
        text: 'Jaká data budete sbírat a jak je zaznamenáte. Scénář rozhovoru připravíte tlačítkem u řádku Data.' },
      { zacatek: obsahuje('nwoxw'), nazev: 'Design a analýza',
        text: 'Vyberte design a napište, proč právě tento, podle kterého zavedeného postupu budete analyzovat ' +
          'a jak zajistíte kvalitu.' },
      { zacatek: obsahuje('pg6lv'), nazev: 'Co vidíte v datech',
        text: 'Tato pole vyplníte během analýzy: hlavní témata, výpovědi, které do nich nesedí, kam se závěry dají ' +
          'přenést a co chcete probrat s vedoucími.' },
      { zacatek: harmonogram, nazev: 'Harmonogram a odeslání', text: ODESLANI },
    ],
  };

  // pořadí kroků v průvodci, když se liší od pořadí na listu: v kvalitativní verzi je Co si rozmyslet na listu
  // na 1. straně, ale ptá se i na participanty, sběr dat a analýzu, proto přijde až po nich (před Co vidíte v datech)
  const PORADI = { k: [0, 1, 2, 4, 5, 6, 3, 7, 8] };

  let zapnuto = null;                 // průvodce; null = zatím nerozhodnuto (rozhodne se po načtení listu)
  const krok = { q: 0, k: 0 };
  let panel = null, dole = null;

  // ---------- bloky a kroky ----------
  function bloky(v) {
    const wrap = document.querySelector(`#formular .verze[data-verze="${v}"]`);
    if (!wrap) return [];
    const out = [];
    for (const ch of wrap.children) {
      // sekce listu se dělí na řádky a pole; karta Harmonogram (také section.cast) je jeden blok
      if (ch.matches('section.cast') && !ch.classList.contains('harmonogram-cast')) out.push(...ch.children); else out.push(ch);
    }
    return out;
  }

  function rozdel(v) {
    const kroky = KROKY[v];
    const skupiny = kroky.map(() => []);
    let i = 0;
    for (const b of bloky(v)) {
      // další krok začíná prvním blokem, který splní jeho podmínku (kroky lze přeskočit, když prvek chybí)
      for (let j = i + 1; j < kroky.length; j++) if (kroky[j].zacatek(b)) { i = j; break; }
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
    // sekce, ve kterých nic nezůstalo, se schovají celé (jinak by zůstal prázdný rámeček)
    document.querySelectorAll(`#formular .verze[data-verze="${v}"] section.cast:not(.harmonogram-cast)`).forEach((s) => {
      const nic = [...s.children].every((ch) => ch.classList.contains('pruvodce-skryto'));
      s.classList.toggle('pruvodce-skryto', nic);
    });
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
