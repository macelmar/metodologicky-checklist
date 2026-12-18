/* Harmonogram (Ganttův diagram, obě verze) a odhad časové náročnosti všech fází práce (kvalitativní verze).
   Stav: CL.stav[v].gt = { o: 'RRRR-MM-DD' termín odevzdání, u: [{ n, s: 'RRRR-MM-DD', w: týdny }] }
         CL.stav.k.od  = { ucast, delka, priprava, prepis, analyza, tydne, h: {fáze: hodiny}, c: {fáze: týdny čekání} }
   Data se počítají v UTC, aby letní čas neposouval dny. */
'use strict';
window.Harmonogram = (function () {
  const { h } = CL;
  const N = window.Nastroje;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const NAVY = '#003657', SLATE = '#4A5A66', RED = '#D22D40';
  const DEN = 86400000;
  const MESICE = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];

  const naDen = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const zDne = (t) => new Date(t).toISOString().slice(0, 10);
  const dnes = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const pondeli = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DEN;
  const datumCz = (t) => { const d = new Date(t); return `${d.getUTCDate()}. ${d.getUTCMonth() + 1}. ${d.getUTCFullYear()}`; };
  const platny = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

  // typické fáze; délky jsou jen výchozí návrh, student je upraví
  const FAZE = {
    q: ['Rešerše a teoretická část', 'Plán výzkumu, výběr nástrojů, předregistrace', 'Etická komise', 'Pilotní sběr dat',
      'Sběr dat', 'Čištění a analýza dat', 'Psaní výsledků a diskuse', 'Připomínky vedoucích a úpravy'],
    k: ['Rešerše a teoretická část', 'Scénář a pilotní rozhovor', 'Etická komise', 'Nábor participantů', 'Rozhovory',
      'Přepis', 'Analýza', 'Psaní výsledků a diskuse', 'Připomínky vedoucích a úpravy'],
    p: ['Otázka přehledu a pilotní hledání', 'Rešerše v databázích', 'Výběr podle abstraktů', 'Čtení plných textů',
      'Hodnocení kvality a extrakce údajů', 'Syntéza a psaní', 'Připomínky vedoucích a úpravy'],
  };

  // =====================================================================================================
  // Ganttův diagram
  // =====================================================================================================
  function vykresliGantt(svg, data, W, sDnes) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const ukoly = (data.u || []).filter((u) => platny(u.s));
    if (!ukoly.length) { svg.setAttribute('viewBox', `0 0 ${W} 10`); return 0; }
    const el = (tag, attrs, parent = svg) => {
      const e = document.createElementNS(SVGNS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      parent.appendChild(e);
      return e;
    };
    const zac = ukoly.map((u) => naDen(u.s));
    const kon = ukoly.map((u) => naDen(u.s) + Math.max(0, +u.w || 0) * 7 * DEN);
    const odevzdani = platny(data.o) ? naDen(data.o) : null;
    let t0 = Math.min(...zac), t1 = Math.max(...kon, odevzdani || 0);
    t0 = Date.UTC(new Date(t0).getUTCFullYear(), new Date(t0).getUTCMonth(), 1);
    t1 = Date.UTC(new Date(t1).getUTCFullYear(), new Date(t1).getUTCMonth() + 1, 1);
    const LW = Math.min(230, W * 0.32), RH = 24, HH = 48;
    const k = (W - LW - 8) / ((t1 - t0) / DEN);
    const x = (t) => LW + (t - t0) / DEN * k;
    const H = HH + ukoly.length * RH + 18;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    // měsíce
    for (let m = new Date(t0); m.getTime() < t1; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
      const xm = x(m.getTime());
      const dalsi = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1);
      el('line', { x1: xm, y1: HH - 6, x2: xm, y2: H - 14, stroke: '#E1E6EA', 'stroke-width': 1 });
      const sirka = x(dalsi) - xm;
      if (sirka > 22) {
        const t = el('text', { x: xm + sirka / 2, y: HH - 12, 'font-size': 11, 'text-anchor': 'middle', fill: SLATE });
        t.textContent = MESICE[m.getUTCMonth()];
      }
      // rok v řádku nad měsíci: u prvního měsíce a u každého ledna
      const doLedna = x(Date.UTC(m.getUTCFullYear() + 1, 0, 1)) - xm;
      if (m.getUTCMonth() === 0 || (m.getTime() === t0 && doLedna > 34)) {
        const r = el('text', { x: xm + 3, y: HH - 30, 'font-size': 11, 'font-weight': 700, fill: NAVY });
        r.textContent = m.getUTCFullYear();
      }
    }
    ukoly.forEach((u, i) => {
      const y = HH + i * RH;
      if (i % 2 === 0) el('rect', { x: 0, y, width: W, height: RH, fill: '#F6F8FA' });
      const t = el('text', { x: 6, y: y + RH / 2 + 4, 'font-size': 12, fill: NAVY });
      t.textContent = u.n.length > 34 ? u.n.slice(0, 33) + '…' : u.n;
      const s = naDen(u.s), e = s + Math.max(0, +u.w || 0) * 7 * DEN;
      if (!(+u.w)) {                                   // milník
        const cx = x(s), cy = y + RH / 2;
        el('path', { d: `M${cx},${cy - 7} L${cx + 7},${cy} L${cx},${cy + 7} L${cx - 7},${cy} z`, fill: RED });
      } else {
        el('rect', { x: x(s), y: y + 5, width: Math.max(3, x(e) - x(s)), height: RH - 10, rx: 3, fill: NAVY });
      }
    });
    if (odevzdani) {
      el('line', { x1: x(odevzdani), y1: HH - 4, x2: x(odevzdani), y2: H - 12, stroke: RED, 'stroke-width': 1.6 });
      const kraj = x(odevzdani) > W - 90 ? 'end' : x(odevzdani) < LW + 90 ? 'start' : 'middle';   // popisek se nesmí oříznout
      const t = el('text', { x: x(odevzdani), y: H - 2, 'font-size': 11, 'text-anchor': kraj, fill: RED });
      t.textContent = `odevzdání ${datumCz(odevzdani)}`;
    }
    if (sDnes) {
      const d = dnes();
      if (d >= t0 && d <= t1) {
        el('line', { x1: x(d), y1: HH - 4, x2: x(d), y2: H - 12, stroke: '#2F6B22', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' });
        const t = el('text', { x: x(d) + 3, y: HH - 1, 'font-size': 10, fill: '#2F6B22' });
        t.textContent = 'dnes';
      }
    }
    return H;
  }

  function harmonogram(v, predvyplnene) {
    const data = JSON.parse(JSON.stringify(predvyplnene || CL.stav[v].gt || { o: '', u: [] }));
    const box = h('div');
    h('p', { class: 'poznamka', text: 'Každá fáze má začátek a délku v týdnech. Délka 0 znamená milník (například odevzdání kapitoly). ' +
      'Fáze se mohou překrývat. Harmonogram se uloží do odkazu a vytiskne v přílohách.' }, box);
    const m = h('div', { class: 'mrizka-2' }, box);
    const dOd = h('div', {}, m);
    h('label', { for: 'gt-o', text: 'Termín odevzdání práce' }, dOd);
    const odevzdani = h('input', { type: 'date', id: 'gt-o' }, dOd);
    odevzdani.value = data.o || '';
    const dZac = h('div', {}, m);
    h('label', { for: 'gt-z', text: 'Začít od (pro řazení za sebou)' }, dZac);
    const zacatek = h('input', { type: 'date', id: 'gt-z' }, dZac);
    zacatek.value = zDne(pondeli(dnes()));
    const tab = h('table', { class: 'tabulka' }, box);
    const hl = h('tr', {}, h('thead', {}, tab));
    for (const t of ['Fáze', 'Začátek', 'Týdnů', '']) h('th', { text: t }, hl);
    const tb = h('tbody', {}, tab);
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'gantt-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Náhled harmonogramu');
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const pridat = h('button', { type: 'button', text: 'Přidat fázi' }, tl);
    const typicke = h('button', { type: 'button', text: 'Vložit typické fáze' }, tl);
    const zaSebou = h('button', { type: 'button', text: 'Seřadit za sebou od data' }, tl);
    const zpetne = h('button', { type: 'button', text: 'Naplánovat zpětně k odevzdání' }, tl);
    const zOdhadu = v === 'k' ? h('button', { type: 'button', text: 'Převzít délky z odhadu časové náročnosti' }, tl) : null;
    box.appendChild(svg);
    const souhrn = h('p', { class: 'poznamka', role: 'status' }, box);
    const tl2 = h('div', { class: 'dialog-tlacitka' }, box);
    const ulozit = h('button', { type: 'button', class: 'hlavni', text: 'Uložit harmonogram' }, tl2);
    const pryc = h('button', { type: 'button', text: 'Odebrat harmonogram' }, tl2);

    function nahled() {
      data.o = odevzdani.value;
      vykresliGantt(svg, data, 760, true);
      const platne = data.u.filter((u) => platny(u.s));
      if (!platne.length) { souhrn.textContent = ''; return; }
      const konec = Math.max(...platne.map((u) => naDen(u.s) + (+u.w || 0) * 7 * DEN));
      let t = `Poslední fáze končí ${datumCz(konec)}.`;
      if (platny(data.o)) {
        const rozdil = Math.round((naDen(data.o) - konec) / DEN);
        t += rozdil >= 0 ? ` Do odevzdání zbývá rezerva ${tvar(rozdil, 'den', 'dny', 'dní')}.` :
          ` To je ${tvar(-rozdil, 'den', 'dny', 'dní')} po termínu odevzdání.`;
      }
      souhrn.textContent = t;
    }
    function radky() {
      tb.innerHTML = '';
      data.u.forEach((u, i) => {
        const r = h('tr', {}, tb);
        const n = h('input', { type: 'text', 'aria-label': `Fáze ${i + 1}` }, h('td', {}, r));
        n.value = u.n;
        const s = h('input', { type: 'date', 'aria-label': `Začátek fáze ${i + 1}` }, h('td', {}, r));
        s.value = u.s || '';
        const w = h('input', { type: 'number', min: '0', step: '1', style: { width: '5em' }, 'aria-label': `Délka fáze ${i + 1} v týdnech` }, h('td', {}, r));
        w.value = u.w;
        const a = h('td', {}, r);
        const nahoru = h('button', { type: 'button', class: 'male', 'aria-label': 'Posunout nahoru', text: '↑' }, a);
        const smaz = h('button', { type: 'button', class: 'male', 'aria-label': 'Odebrat fázi', text: '×' }, a);
        n.addEventListener('input', () => { u.n = n.value; nahled(); });
        s.addEventListener('input', () => { u.s = s.value; nahled(); });
        w.addEventListener('input', () => { u.w = Math.max(0, parseInt(w.value, 10) || 0); nahled(); });
        nahoru.addEventListener('click', () => { if (i > 0) { data.u.splice(i - 1, 0, data.u.splice(i, 1)[0]); radky(); } });
        smaz.addEventListener('click', () => { data.u.splice(i, 1); radky(); });
      });
      nahled();
    }
    const zaSebouOd = (t) => { for (const u of data.u) { u.s = zDne(t); t += (+u.w || 0) * 7 * DEN; } };
    pridat.addEventListener('click', () => { data.u.push({ n: '', s: zacatek.value, w: 2 }); radky(); tb.lastChild.querySelector('input').focus(); });
    typicke.addEventListener('click', () => {
      if (data.u.length && !confirm('Nahradit současné fáze typickými fázemi?')) return;
      data.u = FAZE[v].map((n) => ({ n, s: '', w: 2 }));
      zaSebouOd(naDen(zacatek.value || zDne(dnes())));
      radky();
    });
    zaSebou.addEventListener('click', () => { if (platny(zacatek.value)) { zaSebouOd(naDen(zacatek.value)); radky(); } });
    zpetne.addEventListener('click', () => {
      if (!platny(odevzdani.value)) { CL.zprava('Nejdřív zadejte termín odevzdání.', true); return; }
      const celkem = data.u.reduce((s, u) => s + (+u.w || 0), 0);
      zaSebouOd(naDen(odevzdani.value) - celkem * 7 * DEN);
      radky();
    });
    if (zOdhadu) {
      zOdhadu.addEventListener('click', () => {
        const f = fazeZOdhadu();
        if (!f) { CL.zprava('Nejdřív vyplňte odhad časové náročnosti včetně hodin týdně.', true); return; }
        if (data.u.length && !confirm('Nahradit současné fáze fázemi z odhadu?')) return;
        data.u = f;
        zaSebouOd(naDen(zacatek.value || zDne(dnes())));
        radky();
      });
    }
    odevzdani.addEventListener('input', nahled);
    ulozit.addEventListener('click', () => {
      data.o = odevzdani.value;
      data.u = data.u.filter((u) => u.n.trim() || platny(u.s));
      CL.nastavData(v, 'gt', data.u.length || data.o ? data : null);
      N.zavri();
    });
    pryc.addEventListener('click', () => { CL.nastavData(v, 'gt', null); N.zavri(); });
    radky();
    N.otevri('Harmonogram', box);
  }

  // =====================================================================================================
  // Odhad časové náročnosti (kvalitativní verze)
  // =====================================================================================================
  const FAZE_ODHAD = [
    { id: 'resers', n: 'Rešerše a teoretická část', hod: true },
    { id: 'scenar', n: 'Scénář a pilotní rozhovor', hod: true },
    { id: 'etika', n: 'Etická komise', cek: true },
    { id: 'nabor', n: 'Nábor participantů', hod: true, cek: true },
    { id: 'sber', n: 'Rozhovory', vypocet: 'sber' },
    { id: 'prepis', n: 'Přepis', vypocet: 'prepis' },
    { id: 'analyza', n: 'Analýza', vypocet: 'analyza' },
    { id: 'psani', n: 'Psaní výsledků a diskuse', hod: true },
    { id: 'pripominky', n: 'Připomínky vedoucích a úpravy', hod: true, cek: true },
  ];
  const rozsah = (s) => {
    const m = String(s || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?/);
    if (!m) return null;
    const a = parseFloat(m[1]), b = m[2] ? parseFloat(m[2]) : a;
    return [Math.min(a, b), Math.max(a, b)];
  };
  const fmt = ([a, b]) => (Math.round(a) === Math.round(b) ? `${Math.round(a)}` : `${Math.round(a)}–${Math.round(b)}`);
  // číslo (nebo rozsah „a–b“) se správným tvarem slova podle posledního čísla: 1 týden, 3 týdny, 5 týdnů
  const tvar = (cislo, jeden, dva, pet) => {
    const n = +String(cislo).split('–').pop();
    return `${cislo} ${n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pet}`;
  };
  const TYDNY = ['týden', 'týdny', 'týdnů'], HODINY = ['hodina', 'hodiny', 'hodin'], PRI = ['hodině', 'hodinách', 'hodinách'];

  function spocitej(o) {
    const n = rozsah(o.ucast), d = rozsah(o.delka), pr = rozsah(o.priprava) || [0, 0], f = rozsah(o.prepis), an = rozsah(o.analyza);
    const radky = [];
    for (const fz of FAZE_ODHAD) {
      let hod = null;
      if (fz.vypocet === 'sber' && n && d) hod = [n[0] * (d[0] / 60 + pr[0]), n[1] * (d[1] / 60 + pr[1])];
      else if (fz.vypocet === 'prepis' && n && d && f) hod = [n[0] * d[0] / 60 * f[0], n[1] * d[1] / 60 * f[1]];
      else if (fz.vypocet === 'analyza' && n && an) hod = [n[0] * an[0], n[1] * an[1]];
      else if (fz.hod) hod = rozsah((o.h || {})[fz.id]);
      const cek = fz.cek ? rozsah((o.c || {})[fz.id]) : null;
      radky.push({ ...fz, hodiny: hod, cekani: cek });
    }
    const soucet = (i) => radky.reduce((s, r) => s + (r.hodiny ? r.hodiny[i] : 0), 0);
    const cekani = (i) => radky.reduce((s, r) => s + (r.cekani ? r.cekani[i] : 0), 0);
    const tydne = rozsah(o.tydne);
    return { radky, hodiny: [soucet(0), soucet(1)], cekani: [cekani(0), cekani(1)], tydne };
  }

  function fazeZOdhadu() {
    const o = CL.stav.k.od;
    if (!o) return null;
    const r = spocitej(o);
    if (!r.tydne || !r.tydne[0]) return null;
    return r.radky.filter((x) => x.hodiny || x.cekani).map((x) => ({
      n: x.n, s: '', w: Math.max(1, Math.ceil(Math.max(x.hodiny ? x.hodiny[1] / r.tydne[0] : 0, x.cekani ? x.cekani[1] : 0))),
    }));
  }

  function odhad(v) {
    const vstup = (label) => N.hodnota(v, N.vstupPodle(v, label));
    const o = JSON.parse(JSON.stringify(CL.stav[v].od || {
      ucast: vstup('počet (odhad)'), delka: vstup('délka rozhovoru (min)'), priprava: '', prepis: '8–10', analyza: '', tydne: '', h: {}, c: {},
    }));
    o.h = o.h || {}; o.c = o.c || {};
    const box = h('div');
    h('p', { class: 'poznamka', text: 'Odhad počítá hodiny práce a týdny čekání pro všechny fáze. Rozhovory, přepis a analýzu dopočítá ' +
      'z počtu participantů a délky rozhovoru, ostatní fáze vyplňte podle sebe. Můžete psát rozsah, například 20–30.' }, box);
    const m = h('div', { class: 'mrizka-2' }, box);
    const pole = (key, label, pozn) => {
      const d = h('div', {}, m);
      h('label', { for: 'od-' + key, text: label }, d);
      const i = h('input', { type: 'text', id: 'od-' + key, inputmode: 'decimal' }, d);
      i.value = o[key] || '';
      if (pozn) h('div', { class: 'poznamka', text: pozn }, d);
      i.addEventListener('input', () => { o[key] = i.value; prepocti(); });
    };
    pole('ucast', 'Počet participantů');
    pole('delka', 'Délka rozhovoru (min)');
    pole('priprava', 'Hodin na domluvu, cestu a poznámky k jednomu rozhovoru');
    pole('prepis', 'Hodin přepisu na hodinu nahrávky',
      'Hodina rozhovoru zabere 8–10 hodin přepisu, u podrobného přepisu až 20 (Coolican, 2024, s. 340). S programem na přepis si změřte vlastní čas v pilotu.');
    pole('analyza', 'Hodin analýzy na jeden přepis');
    pole('tydne', 'Kolik hodin týdně můžete práci věnovat');
    const tab = h('table', { class: 'tabulka' }, box);
    const hl = h('tr', {}, h('thead', {}, tab));
    for (const t of ['Fáze', 'Práce (hodiny)', 'Čekání (týdny)']) h('th', { text: t }, hl);
    const tb = h('tbody', {}, tab);
    const bunky = {};
    for (const fz of FAZE_ODHAD) {
      const r = h('tr', {}, tb);
      h('td', { text: fz.n }, r);
      const th = h('td', {}, r);
      if (fz.hod) {
        const i = h('input', { type: 'text', inputmode: 'decimal', style: { width: '7em' }, 'aria-label': `${fz.n}: hodiny` }, th);
        i.value = o.h[fz.id] || '';
        i.addEventListener('input', () => { o.h[fz.id] = i.value; prepocti(); });
      }
      bunky[fz.id] = h('span', { class: 'poznamka' }, th);
      const tc = h('td', {}, r);
      if (fz.cek) {
        const i = h('input', { type: 'text', inputmode: 'decimal', style: { width: '6em' }, 'aria-label': `${fz.n}: týdny čekání` }, tc);
        i.value = o.c[fz.id] || '';
        i.addEventListener('input', () => { o.c[fz.id] = i.value; prepocti(); });
      }
    }
    const vysl = h('div', { class: 'vysledek', role: 'status' }, box);
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const ulozit = h('button', { type: 'button', class: 'hlavni', text: 'Uložit odhad' }, tl);
    const doGanttu = h('button', { type: 'button', text: 'Vytvořit z odhadu harmonogram' }, tl);
    const pryc = h('button', { type: 'button', text: 'Odebrat odhad' }, tl);
    h('p', { class: 'poznamka', text: 'Coolican, H. (2024). Research methods and statistics in psychology (8th ed.). Routledge.' }, box);

    function prepocti() {
      const r = spocitej(o);
      for (const x of r.radky) {
        if (x.vypocet) bunky[x.id].textContent = x.hodiny ? `${fmt(x.hodiny)} h` : 'doplňte údaje nahoře';
        else bunky[x.id].textContent = '';
      }
      vysl.innerHTML = '';
      h('div', { class: 'velke', text: `${tvar(fmt(r.hodiny), ...HODINY)} práce` }, vysl);
      if (r.tydne && r.tydne[0]) {
        const pr = [r.hodiny[0] / r.tydne[1], r.hodiny[1] / r.tydne[0]];
        h('div', { text: `Při ${tvar(fmt(r.tydne), ...PRI)} týdně je to ${tvar(fmt(pr), ...TYDNY)} práce` +
          (r.cekani[1] ? `, k tomu ${tvar(fmt(r.cekani), ...TYDNY)} čekání (komise, nábor, připomínky). ` +
            `Celkem ${tvar(fmt([pr[0] + r.cekani[0], pr[1] + r.cekani[1]]), ...TYDNY)}.` : '.') }, vysl);
      } else {
        h('div', { text: 'Doplňte, kolik hodin týdně můžete práci věnovat, a odhad se převede na týdny.' }, vysl);
      }
    }
    prepocti();
    ulozit.addEventListener('click', () => { CL.nastavData(v, 'od', o); N.zavri(); CL.zprava('Odhad je uložený a vytiskne se v přílohách.'); });
    pryc.addEventListener('click', () => { CL.nastavData(v, 'od', null); N.zavri(); });
    doGanttu.addEventListener('click', () => {
      CL.nastavData(v, 'od', o);
      const f = fazeZOdhadu();
      if (!f) { CL.zprava('Doplňte, kolik hodin týdně můžete práci věnovat.', true); return; }
      const gt = JSON.parse(JSON.stringify(CL.stav[v].gt || { o: '', u: [] }));
      if (gt.u.length && !confirm('Harmonogram už má fáze. Nahradit je fázemi z odhadu?')) return;
      let t = pondeli(dnes());
      gt.u = f.map((x) => { const u = { ...x, s: zDne(t) }; t += x.w * 7 * DEN; return u; });
      harmonogram(v, gt);
    });
    N.otevri('Odhad časové náročnosti', box);
  }

  // =====================================================================================================
  // sekce ve formuláři a přílohy
  // =====================================================================================================
  function sekce(v) {
    const wrap = document.querySelector(`#formular .verze[data-verze="${v}"]`);
    if (!wrap) return;
    const s = h('section', { class: 'cast harmonogram-cast', 'data-verze': v }, wrap);
    h('h2', { text: 'Harmonogram' }, s);
    if (v === 'k') {
      const p = h('p', { class: 'odhad-souhrn' }, s);
      p.textContent = '';
    }
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'gantt-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Harmonogram');
    s.appendChild(svg);
    h('p', { class: 'dag-prazdny gantt-prazdny', text: 'Harmonogram zatím není. Rozvrhněte si fáze práce do termínu odevzdání. Vytiskne se v přílohách.' }, s);
    const tl = h('div', { class: 'dag-tlacitka' }, s);
    const b = CL.tlacitkoNastroje('Vytvořit harmonogram', 'kalendar', tl, 'gantt-tlacitko');
    b.addEventListener('click', () => harmonogram(v));
    if (v === 'k') {
      const o = CL.tlacitkoNastroje('Odhad časové náročnosti', 'hodiny', tl);
      o.addEventListener('click', () => odhad(v));
    }
  }

  function obnov(v) {
    const s = document.querySelector(`#formular .harmonogram-cast[data-verze="${v}"]`);
    if (!s) return;
    const gt = CL.stav[v].gt;
    const svg = s.querySelector('svg');
    const ma = !!(gt && gt.u && gt.u.some((u) => platny(u.s)));
    svg.style.display = ma ? 'block' : 'none';
    s.querySelector('.gantt-prazdny').hidden = ma;
    CL.popisek(s.querySelector('.dag-tlacitka .gantt-tlacitko'), ma ? 'Upravit harmonogram' : 'Vytvořit harmonogram');
    if (ma) vykresliGantt(svg, gt, 820, true);
    const od = s.querySelector('.odhad-souhrn');
    if (od) {
      const o = CL.stav[v].od;
      if (!o) { od.textContent = ''; return; }
      const r = spocitej(o);
      od.textContent = `Odhad časové náročnosti: ${tvar(fmt(r.hodiny), ...HODINY)} práce` +
        (r.tydne && r.tydne[0] ? `, při ${tvar(fmt(r.tydne), ...PRI)} týdně ` +
          `${tvar(fmt([r.hodiny[0] / r.tydne[1], r.hodiny[1] / r.tydne[0]]), ...TYDNY)}` : '') +
        (r.cekani[1] ? ` a ${tvar(fmt(r.cekani), ...TYDNY)} čekání.` : '.');
    }
  }

  function prilohaGantt(v) {
    const gt = CL.stav[v].gt;
    if (!gt || !gt.u || !gt.u.some((u) => platny(u.s))) return null;
    const s = h('section');
    h('h2', { text: 'Harmonogram' }, s);
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'gantt-svg');
    s.appendChild(svg);
    vykresliGantt(svg, gt, 700, false);
    const t = h('table', {}, s);
    const hr = h('tr', {}, h('thead', {}, t));
    for (const x of ['Fáze', 'Od', 'Do', 'Týdnů']) h('th', { text: x }, hr);
    const tb = h('tbody', {}, t);
    for (const u of gt.u.filter((x) => platny(x.s))) {
      const r = h('tr', {}, tb);
      const z = naDen(u.s);
      for (const val of [u.n, datumCz(z), datumCz(z + (+u.w || 0) * 7 * DEN), String(u.w)]) h('td', { text: val }, r);
    }
    if (platny(gt.o)) h('p', { class: 'meta', text: `Termín odevzdání: ${datumCz(naDen(gt.o))}` }, s);
    return s;
  }

  function prilohaOdhad(v) {
    const o = CL.stav[v].od;
    if (!o) return null;
    const r = spocitej(o);
    const s = h('section');
    h('h2', { text: 'Odhad časové náročnosti' }, s);
    const t = h('table', {}, s);
    const hr = h('tr', {}, h('thead', {}, t));
    for (const x of ['Fáze', 'Práce (hodiny)', 'Čekání (týdny)']) h('th', { text: x }, hr);
    const tb = h('tbody', {}, t);
    for (const x of r.radky) {
      const rr = h('tr', {}, tb);
      for (const val of [x.n, x.hodiny ? fmt(x.hodiny) : '', x.cekani ? fmt(x.cekani) : '']) h('td', { text: val }, rr);
    }
    const parametry = [o.ucast && `participanti: ${o.ucast}`, o.delka && `délka rozhovoru: ${o.delka} min`,
      o.priprava && `domluva a cesta: ${o.priprava} h na rozhovor`, o.prepis && `přepis: ${o.prepis} h na hodinu nahrávky`,
      o.analyza && `analýza: ${o.analyza} h na přepis`, o.tydne && `${o.tydne} h týdně`].filter(Boolean).join('; ');
    h('p', { text: `Celkem ${tvar(fmt(r.hodiny), ...HODINY)} práce${r.cekani[1] ? ` a ${tvar(fmt(r.cekani), ...TYDNY)} čekání` : ''}. Vstupy: ${parametry}.` }, s);
    h('p', { class: 'meta', text: 'Doba přepisu podle Coolicana (2024, s. 340).' }, s);
    return s;
  }

  N.registruj({ verze: '*', text: 'Harmonogram', akce: (v) => harmonogram(v) });
  N.registruj({ verze: 'k', text: 'Odhad časové náročnosti', akce: odhad,
    kotva: (v) => (N.vstupPodle(v, 'délka rozhovoru (min)') || {}).id });

  CL.modul({
    init() {
      CL.VERZE.forEach(sekce);
      CL.on('nacteno', obnov);
      CL.on('verze', obnov);
      CL.on('zmena', (v, typ) => { if (typ === 'gt' || typ === 'od') obnov(v); });
      Tisk.priloha(prilohaOdhad);
      Tisk.priloha(prilohaGantt);
    },
  });

  return { harmonogram, odhad, vykresliGantt, spocitej };
})();
