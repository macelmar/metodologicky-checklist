/* Nástroje k listu: editor DAGitty, sady ke kontrole podle DAGu, kalkulačka síly testu, scénář rozhovoru,
   koncept předregistrace a měřicí nástroje. Výsledky se ukládají do stavu (odkaz) a tisknou v přílohách.
   Pole listu se hledají podle textu na listu (například „počet n =“); když text na listu zmizí, nástroj
   se k listu nepřipojí, ale nic se nerozbije. */
'use strict';
window.Nastroje = (function () {
  const { h } = CL;
  const cislo = (x, d = 2) => (Math.round(x * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',');
  const parse = (s) => parseFloat(String(s).replace(',', '.').trim());
  // „v každé ze 3 skupin“, „v každé z 5 skupin“: ze před číslovkou, která se vyslovuje se s-, z-, š-, č- nebo dv-, tř-
  const zeSkupin = (k) => {
    const n = Math.round(k), ze = [2, 3, 4, 6, 7, 12, 13, 14, 16, 17].includes(n % 100 < 20 ? n % 100 : Math.floor(n / 10) % 10);
    return `${ze ? 'ze' : 'z'} ${n} skupin`;
  };

  // ---------- hledání prvků listu podle textu ----------
  const najdi = (v, test) => [...CL.prvky[v].values()].find(test);
  const vstupPodle = (v, label) => najdi(v, (e) => e.k === 'input' && (e.label || '').trim() === label);
  const policko = (v, text) => najdi(v, (e) => e.k === 'check' && (e.label || '').trim() === text);
  const polePodleKlice = (v, re) => najdi(v, (e) => e.k === 'field' && re.test(e.key || ''));
  const hodnota = (v, e) => (e ? (CL.stav[v].t[e.id] || '').trim() : '');

  // ---------- dialog nástroje ----------
  const dlg = () => document.getElementById('nastroj-dialog');
  // ikona každého nástroje: na tlačítku v listu, v nabídce Nástroje i v záhlaví dialogu
  const IKONA = {
    'Kalkulačka síly testu': 'kalkulacka', 'Měřicí nástroje': 'meritko', 'Koncept předregistrace': 'dokument',
    'Scénář rozhovoru': 'bublina', 'Simulace síly testu z DAGu': 'krivka', 'Harmonogram': 'kalendar',
    'Odhad časové náročnosti': 'hodiny', 'Tematická mapa': 'mapa', 'DAG v editoru DAGitty': 'dag',
  };

  function otevri(titulek, obsah) {
    const t = document.getElementById('nastroj-titulek');
    t.textContent = titulek;
    if (IKONA[titulek]) t.prepend(CL.ikona(IKONA[titulek]));
    const box = document.getElementById('nastroj-obsah');
    box.innerHTML = '';
    box.appendChild(obsah);
    if (!dlg().open) dlg().showModal();
  }

  function pridejTlacitko(v, kotvaId, text, akce) {
    const k = kotvaId && Formular.kotva(v, kotvaId);
    if (!k) return;
    // u karty DAGu patří tlačítko k ostatním tlačítkům karty, jinak na konec řádku
    const radek = k.querySelector(':scope > .dag-tlacitka') || k.closest('.radek') || k.closest('.pole-blok') || k;
    const b = CL.tlacitkoNastroje(text, IKONA[text], radek, 'nastroj-tlacitko no-print');
    b.addEventListener('click', (e) => { e.preventDefault(); akce(); });
  }

  // =====================================================================================================
  // DAGitty: editor v dialogu a analýza modelu
  // =====================================================================================================
  const PRAZDNY_MODEL = 'dag {\nbb="0,0,1,1"\n}';
  let editorVerze = 'q', editorNacten = null, knihovna = null;

  function hlaseniEditoru(text, chyba) {
    const out = document.getElementById('dag-hlaseni');
    out.textContent = text || '';
    out.classList.toggle('chyba', !!chyba);
  }

  function nactiEditor() {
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
    const d = document.getElementById('dag-dialog');
    hlaseniEditoru('');
    d.showModal();
    let w;
    try { w = await nactiEditor(); } catch (_) {
      hlaseniEditoru('Editor DAGitty se nepodařilo načíst.', true);
      editorNacten = null;
      return;
    }
    w.document.getElementById('adj_matrix').value = CL.stav[v].g || PRAZDNY_MODEL;
    try { w.loadDAGFromTextData(); } catch (_) {
      hlaseniEditoru('Uložený kód se do editoru nepodařilo načíst. Zkontrolujte ho v poli Model code.', true);
    }
    w.dispatchEvent(new Event('resize'));
  }

  function kodZEditoru() {
    const w = document.getElementById('dag-editor').contentWindow;
    const doc = w.document;
    if (doc.getElementById('model_refresh').style.display !== 'none' &&
        doc.getElementById('adj_matrix').value !== w.Model.dag_model_text_data) {
      w.loadDAGFromTextData();
    }
    const g = w.Model.dag;
    return g && g.getVertices().length ? g.toString() : '';
  }

  function nastavEditorDialog() {
    const d = document.getElementById('dag-dialog');
    document.getElementById('dag-pouzit').addEventListener('click', () => {
      let kod;
      try { kod = kodZEditoru(); } catch (err) {
        // parser DAGitty bere bez uvozovek jen písmena bez diakritiky, číslice, _ a tečku
        hlaseniEditoru('Kód v poli Model code obsahuje chybu. Názvy s diakritikou nebo s mezerou musí být v uvozovkách, ' +
          'například "Věk". Hlášení editoru: ' + (err && err.message ? err.message : err), true);
        return;
      }
      CL.nastavDag(editorVerze, kod);
      d.close();
      const res = kod ? Dag.parse(kod) : null;
      if (res && res.chyba) CL.zprava('Kód je uložený, ale graf se nepodařilo vykreslit: ' + res.chyba, true);
    });
    document.getElementById('dag-odebrat').addEventListener('click', () => { CL.nastavDag(editorVerze, ''); d.close(); });
    document.getElementById('dag-zrusit').addEventListener('click', () => d.close());
  }

  function nactiKnihovnu() {
    if (window.GraphAnalyzer) return Promise.resolve();
    if (!knihovna) {
      knihovna = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'dagitty/js/dagitty.js';
        s.onload = res;
        s.onerror = rej;
        document.head.appendChild(s);
      });
    }
    return knihovna;
  }

  /** Sady ke kontrole a varování, spočítané knihovnou DAGitty (stejně jako panel Causal effect identification). */
  function analyzaDagu(kod) {
    const G = window.GraphParser, A = window.GraphAnalyzer;
    let g;
    try { g = G.parseGuess(kod); } catch (_) { return null; }
    const jmena = (arr) => arr.map((x) => x.id).sort((a, b) => a.localeCompare(b, 'cs'));
    const uv = (arr) => arr.map((x) => `„${x}“`);    // názvy proměnných se nedají skloňovat, proto v uvozovkách
    const X = uv(jmena(g.getSources())), Y = uv(jmena(g.getTargets()));
    if (!X.length || !Y.length) {
      return { web: 'Až v editoru označíte prediktor (exposure) a závislou proměnnou (outcome), ukáže se tady, které proměnné podle DAGu kontrolovat.', tisk: '' };
    }
    if (A.containsCycle(g)) return { web: 'DAG obsahuje cyklus, sady ke kontrole proto nejde určit.', tisk: '', varovani: [] };
    if (g.getSelectedNodes().length) return { web: 'U DAGu s výběrovou proměnnou (selected) sady ke kontrole tato stránka neurčuje.', tisk: '' };
    const varovani = [];
    const kontrolovane = jmena(g.getAdjustedNodes());
    if (kontrolovane.length && !A.isAdjustmentSet(g)) {
      const zaCestou = new Set(jmena(A.dpcp(g)));
      const mediatory = kontrolovane.filter((x) => zaCestou.has(x));
      if (mediatory.length) {
        const vic = mediatory.length > 1;
        varovani.push(`Kontrolujete ${uv(mediatory).join(', ')}: ${vic ? 'proměnné leží' : 'proměnná leží'} na kauzální cestě ` +
          `${X.join(', ')} → ${Y.join(', ')} nebo za ní (${vic ? 'mediátory' : 'mediátor'}), kontrola skryje část efektu.`);
      } else {
        varovani.push(`Kontrola, jak je v DAGu vyznačená (${uv(kontrolovane).join(', ')}), nestačí, nebo otevírá zkreslující cestu (například přes collider).`);
      }
    }
    const cisty = g.clone();
    for (const v of cisty.getAdjustedNodes().slice()) cisty.removeAdjustedNode(v);
    const sady = A.listMsasTotalEffect(cisty).map(jmena);
    const efekt = `efekt ${X.join(', ')} → ${Y.join(', ')}`;
    if (sady.length === 1 && !sady[0].length) return { web: `Podle DAGu pro ${efekt} nemusíte kontrolovat žádnou proměnnou.`, tisk: 'nic', sady: [[]], varovani };
    if (!sady.length) {
      return { web: `Podle DAGu ${efekt} kontrolou měřených proměnných odhadnout nejde: žádná sada nestačí ` +
        '(nejčastěji kvůli neměřené zavádějící proměnné).', tisk: 'nejde, žádná sada nestačí', sady: [], varovani };
    }
    const txt = sady.map((s) => s.join(', '));
    return {
      web: sady.length === 1 ? `Podle DAGu stačí pro ${efekt} kontrolovat: ${txt[0]}.` :
        `Podle DAGu stačí pro ${efekt} kontrolovat jednu z těchto sad: ${txt.map((t) => `{${t}}`).join('; ')}.`,
      tisk: sady.length === 1 ? txt[0] : txt.map((t) => `{${t}}`).join(' nebo '), sady, varovani,
    };
  }

  async function obnovAnalyzu(v) {
    const kod = CL.stav[v].g;
    if (!kod) { CL.emit('dag-analyza', v, null); return; }
    try { await nactiKnihovnu(); } catch (_) { return; }
    const info = analyzaDagu(kod);
    CL.emit('dag-analyza', v, info);
    // tlačítka „vložit do pole“ u řádku Analýza
    const pole = vstupPodle(v, 'kontroluji (podle DAG)');
    const karta = document.querySelector(`#formular .verze[data-verze="${v}"] .dag-analyza`);
    if (pole && karta && info && info.sady && info.sady.length && info.sady[0].length) {
      const box = h('p', {}, karta);
      for (const s of info.sady.slice(0, 4)) {
        const b = h('button', { type: 'button', class: 'male', text: `Vložit „${s.join(', ')}“ do pole kontroluji (podle DAG)` }, box);
        b.addEventListener('click', () => { CL.nastavText(v, pole.id, s.join(', ')); CL.zprava('Doplněno do řádku Analýza.'); });
      }
    }
  }

  // =====================================================================================================
  // Kalkulačka síly testu (power.js, ověřeno proti R pwr)
  // =====================================================================================================
  function silaTestu(v) {
    if (!window.Power) { CL.zprava('Kalkulačka se nenačetla.', true); return; }
    const p = Object.assign({ test: 't2', es: '', alpha: '0,05', power: '0,80', sided: 'two', k: '3', u: '1', df: '1', zdroj: '', drop: '0' },
      CL.stav[v].p || {});
    const box = h('div');
    h('p', { class: 'poznamka', text: 'Spočítá nejmenší velikost vzorku, se kterou test zachytí efekt dané velikosti s požadovanou ' +
      'pravděpodobností (silou). Výpočet odpovídá funkcím balíčku pwr pro R.' }, box);
    const m = h('div', { class: 'mrizka-2' }, box);
    const pole = {};
    const radek = (key, label, el) => { const d = h('div', {}, m); h('label', { for: 'pw-' + key, text: label }, d); el.id = 'pw-' + key; d.appendChild(el); pole[key] = { d, el }; };
    const sel = h('select');
    for (const t of Power.tests) h('option', { value: t.id, text: t.label }, sel);
    sel.value = p.test;
    radek('test', 'Test', sel);
    const txt = (key, val) => { const i = h('input', { type: 'text', inputmode: 'decimal', value: String(val) }); return i; };
    radek('es', 'Velikost efektu', txt('es', p.es));
    radek('alpha', 'Hladina významnosti α', txt('alpha', p.alpha));
    radek('power', 'Požadovaná síla (1 − β)', txt('power', p.power));
    const strana = h('select');
    h('option', { value: 'two', text: 'oboustranný' }, strana);
    h('option', { value: 'one', text: 'jednostranný' }, strana);
    strana.value = p.sided;
    radek('sided', 'Oboustranný, nebo jednostranný', strana);
    radek('k', 'Počet skupin k', txt('k', p.k));
    radek('u', 'Počet testovaných prediktorů', txt('u', p.u));
    radek('df', 'Stupně volnosti (df)', txt('df', p.df));
    radek('drop', 'Rezerva na vyřazení (%)', txt('drop', p.drop));
    h('label', { for: 'pw-zdroj', text: 'Z čeho odhad efektu vychází (studie, metaanalýza, pilotní data)' }, box);
    const zdroj = h('input', { type: 'text', id: 'pw-zdroj', value: p.zdroj }, box);
    const orient = h('p', { class: 'poznamka' }, box);
    const vysl = h('div', { class: 'vysledek', role: 'status' }, box);
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const vlozit = h('button', { type: 'button', class: 'hlavni', text: 'Vložit do listu' }, tl);
    const smazat = h('button', { type: 'button', text: 'Odebrat výpočet z přílohy' }, tl);
    h('p', { class: 'poznamka', text: 'Orientační hodnoty: Cohen, J. (1988). Statistical power analysis for the behavioral sciences ' +
      '(2nd ed.). Lawrence Erlbaum Associates. Pro zdůvodnění v práci je lepší odhad z dřívějších studií než obecná hranice. ' +
      'Výpočet: Champely, S. (2020). pwr: Basic functions for power analysis (R package version 1.3-0). ' +
      'https://doi.org/10.32614/CRAN.package.pwr' }, box);
    let posledni = null;

    function prepocti() {
      const t = Power.tests.find((x) => x.id === sel.value);
      pole.k.d.hidden = !t.needs.includes('k');
      pole.u.d.hidden = !t.needs.includes('u');
      pole.df.d.hidden = !t.needs.includes('df');
      pole.sided.d.hidden = !t.sidedAllowed;
      pole.es.d.querySelector('label').textContent = `Velikost efektu (${t.es})`;
      const b = t.benchmarks;
      orient.textContent = `Orientačně podle Cohena (1988) pro ${t.es}: malý ${String(b.small).replace('.', ',')}, ` +
        `střední ${String(b.medium).replace('.', ',')}, velký ${String(b.large).replace('.', ',')}.`;
      const q = { test: t.id, es: parse(pole.es.el.value), alpha: parse(pole.alpha.el.value), power: parse(pole.power.el.value),
        sided: t.sidedAllowed ? strana.value : 'two', k: parseInt(pole.k.el.value, 10), u: parseInt(pole.u.el.value, 10),
        df: parseInt(pole.df.el.value, 10) };
      vysl.innerHTML = '';
      posledni = null;
      if (!Number.isFinite(q.es)) { vysl.textContent = 'Zadejte velikost efektu.'; return; }
      const r = Power.sampleSize(q);
      if (r.error) { vysl.textContent = r.error; return; }
      const drop = Math.max(0, Math.min(90, parse(pole.drop.el.value) || 0));
      const oslovit = drop ? Math.ceil(r.nTotal / (1 - drop / 100)) : r.nTotal;
      const skupiny = t.id === 't2' ? ` (${r.n} v každé skupině)` : t.id === 'anova' ? ` (${r.n} v každé ${zeSkupin(q.k)})` : '';
      h('div', { class: 'velke', text: `N = ${r.nTotal}${skupiny}` }, vysl);
      h('div', { text: `Dosažená síla ${cislo(r.power, 3)} při α = ${cislo(q.alpha, 3).replace(/0+$/, '').replace(/,$/, '')}.` }, vysl);
      if (drop) h('div', { text: `S rezervou ${cislo(drop, 0)} % na vyřazení je potřeba oslovit ${oslovit} lidí.` }, vysl);
      posledni = { ...q, esText: pole.es.el.value, alphaText: pole.alpha.el.value, powerText: pole.power.el.value,
        drop, zdroj: zdroj.value.trim(), n: r.n, nTotal: r.nTotal, achieved: r.power, oslovit, label: t.label, symbol: t.es };
    }
    [sel, strana, ...Object.values(pole).map((x) => x.el), zdroj].forEach((el) => el.addEventListener('input', prepocti));
    sel.addEventListener('change', prepocti);
    prepocti();

    vlozit.addEventListener('click', () => {
      if (!posledni) return;
      const x = posledni;
      CL.nastavData(v, 'p', { test: x.test, es: x.esText, alpha: x.alphaText, power: x.powerText, sided: x.sided,
        k: String(x.k), u: String(x.u), df: String(x.df), drop: String(x.drop), zdroj: x.zdroj,
        vysledek: { n: x.n, nTotal: x.nTotal, achieved: x.achieved, oslovit: x.oslovit } });
      const n = vstupPodle(v, 'počet n =');
      const ef = vstupPodle(v, 'velikost efektu');
      const ch = policko(v, 'výpočet síly testu');
      if (n) CL.nastavText(v, n.id, String(x.nTotal));
      if (ef) CL.nastavText(v, ef.id, `${x.symbol} = ${cislo(x.es)}`);
      if (ch) CL.nastavCheck(v, ch.id, true);
      dlg().close();
      CL.zprava('Výsledek je v listu, parametry výpočtu jsou v přílohách k tisku.');
    });
    smazat.addEventListener('click', () => { CL.nastavData(v, 'p', null); dlg().close(); });
    otevri('Kalkulačka síly testu', box);
  }

  function prilohaSila(v) {
    const p = CL.stav[v].p;
    if (!p || !p.vysledek || !window.Power) return null;
    const t = Power.tests.find((x) => x.id === p.test);
    const r = p.vysledek;
    const s = h('section');
    h('h2', { text: 'Analýza síly testu' }, s);
    const casti = [`Test: ${t ? t.label : p.test}${t && t.sidedAllowed ? (p.sided === 'one' ? ', jednostranný' : ', oboustranný') : ''}.`,
      `Velikost efektu ${t ? t.es : ''} = ${p.es}${p.zdroj ? ` (odhad: ${p.zdroj})` : ''}.`,
      `α = ${p.alpha}, požadovaná síla ${p.power}${t && t.needs.includes('k') ? `, počet skupin ${p.k}` : ''}` +
      `${t && t.needs.includes('u') ? `, testované prediktory ${p.u}` : ''}${t && t.needs.includes('df') ? `, df = ${p.df}` : ''}.`,
      `Potřebná velikost vzorku N = ${r.nTotal}${p.test === 't2' || p.test === 'anova' ? ` (${r.n} ve skupině)` : ''}, dosažená síla ${cislo(r.achieved, 3)}.`];
    if (+p.drop) casti.push(`S rezervou ${p.drop} % na vyřazení je potřeba oslovit ${r.oslovit} lidí.`);
    h('p', { text: casti.join(' ') }, s);
    h('p', { class: 'meta', text: 'Výpočet odpovídá funkcím balíčku pwr pro R (Champely, 2020).' }, s);
    return s;
  }

  // =====================================================================================================
  // Scénář rozhovoru (kvalitativní verze)
  // =====================================================================================================
  const OTEVRENA_SLOVA = new Set(['co', 'čím', 'čem', 'čeho', 'čemu', 'proč', 'kdy', 'kde', 'kam', 'odkud', 'kudy', 'kdo', 'koho',
    'komu', 'kým', 'kolik', 'nakolik', 'popište', 'popiš', 'vyprávějte', 'vyprávěj', 'řekněte', 'řekni', 'povězte', 'pověz',
    'přibližte', 'zkuste', 'představte', 'vzpomeňte', 'vysvětlete', 'uveďte', 'ukažte', 'pokračujte', 'rozveďte', 'čí', 'čí']);
  const OTEVRENE_DVOJICE = ['v čem', 's čím', 'o čem', 'na co', 'k čemu', 'do jaké', 'v jakých', 'za jakých', 'jakým způsobem',
    'čím to', 'v jaké', 'na čem', 'pro koho', 's kým', 'od koho', 'u koho'];
  const NAVODNE_ZACATKY = ['nemyslíte', 'nemyslíš', 'nepřipadá', 'nebylo', 'nebyl', 'nebyla', 'není', 'nemáte', 'neměl', 'neměla',
    'souhlasíte', 'nesouhlasíte', 'že'];
  const NAVODNE_SLOVA = [' přece', ' určitě', ' jistě', 'že ano', 'že jo', 'viďte', 'že?'];

  function kontrolaOtazky(text) {
    const t = text.trim();
    if (!t) return [];
    const male = t.toLowerCase().replace(/[„“"'()]/g, '');
    const slova = male.replace(/[,.;:!?…]/g, ' ').split(/\s+/).filter(Boolean);
    const prvni = slova[0] === 'a' ? slova[1] || '' : slova[0];
    const dvojice = (slova[0] === 'a' ? slova.slice(1, 3) : slova.slice(0, 2)).join(' ');
    const out = [];
    const otevrena = OTEVRENA_SLOVA.has(prvni) || /^jak/.test(prvni) || /^kter/.test(prvni) || OTEVRENE_DVOJICE.includes(dvojice);
    if (NAVODNE_ZACATKY.includes(prvni) || NAVODNE_SLOVA.some((s) => male.includes(s))) out.push('Možná návodná otázka: napovídá odpověď.');
    else if (!otevrena && t.endsWith('?')) out.push('Možná uzavřená otázka: dá se na ni odpovědět ano, nebo ne. Zkuste začít slovem „Jak“, „Co“ nebo „Popište“.');
    if ((t.match(/\?/g) || []).length > 1 || /\s(a|nebo)\s+(jak\S*|co|proč|kdy|kde|kdo|kter\S*|čím)\s/.test(male)) {
      out.push('Možná dvě otázky v jedné.');
    }
    return out;
  }

  function scenar(v) {
    const data = JSON.parse(JSON.stringify(CL.stav[v].s || { o: [{ q: '', d: '' }] }));
    if (!data.o.length) data.o.push({ q: '', d: '' });
    const box = h('div');
    h('p', { class: 'poznamka', text: 'Hlavní otázky pište po jedné, doplňující otázky pod každou z nich, každou na nový řádek. Upozornění pod ' +
      'otázkami jsou jen odhad podle prvních slov otázky, rozhodnutí je na vás.' }, box);
    const souhrn = h('p', { class: 'vysledek', role: 'status' }, box);
    const seznam = h('div', {}, box);
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const pridat = h('button', { type: 'button', text: 'Přidat otázku' }, tl);
    const hotovo = h('button', { type: 'button', class: 'hlavni', text: 'Hotovo' }, tl);
    let casovac = null;
    const uloz = () => {
      clearTimeout(casovac);
      casovac = setTimeout(() => {
        const ciste = data.o.filter((x) => x.q.trim() || x.d.trim());
        CL.nastavData(v, 's', ciste.length ? { o: ciste } : null);
      }, 400);
    };
    function prekresli() {
      seznam.innerHTML = '';
      const hlavni = data.o.filter((x) => x.q.trim()).length;
      const dopl = data.o.reduce((n, x) => n + x.d.split('\n').filter((y) => y.trim()).length, 0);
      souhrn.textContent = `Hlavních otázek: ${hlavni}, doplňujících: ${dopl}. Checklist počítá s asi 20 otevřenými otázkami a s doplňujícími otázkami.`;
      data.o.forEach((x, i) => {
        const r = h('div', { class: 'otazka-radek' }, seznam);
        h('div', { class: 'otazka-cislo', text: `${i + 1}.` }, r);
        const stred = h('div', {}, r);
        const q = h('textarea', { rows: 2, 'aria-label': `Otázka ${i + 1}`, placeholder: 'Hlavní otázka' }, stred);
        q.value = x.q;
        const qw = h('div', {}, stred);
        const d = h('textarea', { rows: 2, class: 'doplnujici', 'aria-label': `Doplňující otázky k otázce ${i + 1}`,
          placeholder: 'Doplňující otázky, každá na nový řádek' }, stred);
        d.value = x.d;
        const dw = h('div', {}, stred);
        const ukazKontroly = () => {
          qw.innerHTML = '';
          dw.innerHTML = '';
          for (const w of kontrolaOtazky(q.value)) h('p', { class: 'upozorneni-otazky', text: w }, qw);
          d.value.split('\n').forEach((radek, j) => {
            for (const w of kontrolaOtazky(radek)) h('p', { class: 'upozorneni-otazky', text: `Doplňující ${j + 1}: ${w}` }, dw);
          });
        };
        ukazKontroly();
        q.addEventListener('input', () => { x.q = q.value; ukazKontroly(); uloz(); souhrnText(); });
        d.addEventListener('input', () => { x.d = d.value; ukazKontroly(); uloz(); souhrnText(); });
        const akce = h('div', { class: 'otazka-akce' }, r);
        const nahoru = h('button', { type: 'button', 'aria-label': 'Posunout nahoru', text: '↑' }, akce);
        const dolu = h('button', { type: 'button', 'aria-label': 'Posunout dolů', text: '↓' }, akce);
        const pryc = h('button', { type: 'button', 'aria-label': 'Odebrat otázku', text: '×' }, akce);
        nahoru.addEventListener('click', () => { if (i > 0) { data.o.splice(i - 1, 0, data.o.splice(i, 1)[0]); uloz(); prekresli(); } });
        dolu.addEventListener('click', () => { if (i < data.o.length - 1) { data.o.splice(i + 1, 0, data.o.splice(i, 1)[0]); uloz(); prekresli(); } });
        pryc.addEventListener('click', () => { data.o.splice(i, 1); if (!data.o.length) data.o.push({ q: '', d: '' }); uloz(); prekresli(); });
      });
    }
    function souhrnText() {
      const hlavni = data.o.filter((x) => x.q.trim()).length;
      const dopl = data.o.reduce((n, x) => n + x.d.split('\n').filter((y) => y.trim()).length, 0);
      souhrn.textContent = `Hlavních otázek: ${hlavni}, doplňujících: ${dopl}. Checklist počítá s asi 20 otevřenými otázkami a s doplňujícími otázkami.`;
    }
    pridat.addEventListener('click', () => { data.o.push({ q: '', d: '' }); prekresli(); seznam.lastChild.querySelector('textarea').focus(); });
    hotovo.addEventListener('click', () => { clearTimeout(casovac); const ciste = data.o.filter((x) => x.q.trim() || x.d.trim()); CL.nastavData(v, 's', ciste.length ? { o: ciste } : null); dlg().close(); });
    prekresli();
    otevri('Scénář rozhovoru', box);
  }

  function prilohaScenar(v) {
    const s = CL.stav[v].s;
    if (!s || !s.o || !s.o.length) return null;
    const sek = h('section');
    h('h2', { text: 'Scénář rozhovoru' }, sek);
    const ol = h('ol', {}, sek);
    for (const x of s.o) {
      const li = h('li', { text: x.q }, ol);
      const dopl = x.d.split('\n').map((y) => y.trim()).filter(Boolean);
      if (dopl.length) { const ul = h('ul', {}, li); for (const y of dopl) h('li', { text: y }, ul); }
    }
    return sek;
  }

  // =====================================================================================================
  // Koncept předregistrace (kvantitativní verze), otázky AsPredicted verze 2.00
  // =====================================================================================================
  const PREREG = [
    ['Byla už pro tuto studii sebrána nějaká data?', 'Have any data been collected for this study already?'],
    ['Jaká je hlavní výzkumná otázka nebo testovaná hypotéza?', "What's the main question being asked or hypothesis being tested in this study?"],
    ['Popište hlavní závislé proměnné a jak je budete měřit.', 'Describe the key dependent variable(s) specifying how they will be measured.'],
    ['Kolik bude podmínek a jak se do nich rozdělí vzorek?', 'How many and which conditions will participants be assigned to?'],
    ['Popište přesně, jaké analýzy provedete k hlavní otázce nebo hypotéze.', 'Specify exactly which analyses you will conduct to examine the main question/hypothesis.'],
    ['Popište přesně, jak určíte a ošetříte odlehlé hodnoty a podle jakých pravidel vyřadíte pozorování.',
      'Describe exactly how outliers will be defined and handled, and your precise rule(s) for excluding observations.'],
    ['Kolik pozorování sesbíráte, nebo co určí velikost vzorku? Rozhodnutí nemusíte zdůvodňovat, ale popište přesně, jak počet určíte.',
      'How many observations will be collected or what will determine sample size? No need to justify decision, but be precise about exactly how the number will be determined.'],
    ['Chcete předregistrovat ještě něco dalšího (například vedlejší analýzy, proměnné sbírané pro explorační účely, neobvyklé analýzy)?',
      'Anything else you would like to pre-register? (e.g., secondary analyses, variables collected for exploratory purposes, unusual analyses planned?)'],
  ];

  function zListu(v) {
    const st = CL.stav[v];
    const pole = (re) => hodnota(v, polePodleKlice(v, re));
    const vstup = (l) => hodnota(v, vstupPodle(v, l));
    const zaskrtnute = (texty) => texty.filter((t) => { const e = policko(v, t); return e && st.c.has(e.id); });
    const hlavni = pole(/^Hlavní otázka/), hyp = pole(/^Hypotézy/);
    const zpK = pole(/^Měření – Závislá proměnná – konstrukt/), zpN = pole(/^Měření – Závislá proměnná – nástroj/);
    const prK = pole(/^Měření – Prediktory – konstrukt/), prN = pole(/^Měření – Prediktory – nástroj/);
    const design = zaskrtnute(['průřezový', 'longitudinální', 'experiment', 'kvaziexperiment', 'validační studie', 'jiný']);
    const analyza = najdi(v, (e) => /^Analýza – linka 1$/.test(e.key || ''));
    const proc = zaskrtnute(['výpočet síly testu', 'podle literatury', 'kolik seženu']);
    const a7 = [vstup('počet n =') && `N = ${vstup('počet n =')}`, vstup('způsob sběru (online, papír, osobně…)'),
      proc.length && `Velikost vzorku: ${proc.join(', ')}`, vstup('velikost efektu') && `Velikost efektu ${vstup('velikost efektu')}`]
      .filter(Boolean).join('. ');
    const sila = prilohaSila(v);
    return ['', [hlavni, hyp].filter(Boolean).join('\n'), [zpK, zpN].filter(Boolean).join(' – '),
      design.length ? `Design: ${design.join(', ')}.` : '',
      [hodnota(v, analyza), vstup('kontroluji (podle DAG)') && `Kontroluji: ${vstup('kontroluji (podle DAG)')}`].filter(Boolean).join('. '),
      '', [a7, sila ? sila.querySelector('p').textContent : ''].filter(Boolean).join('\n'),
      prK || prN ? `Prediktory: ${[prK, prN].filter(Boolean).join(' – ')}` : ''];
  }

  function predregistrace(v) {
    const odp = (CL.stav[v].r && CL.stav[v].r.a) ? CL.stav[v].r.a.slice() : Array(8).fill('');
    const box = h('div');
    h('p', { class: 'poznamka', text: 'Otázky podle formuláře AsPredicted (verze otázek 2.00, aspredicted.org). Tady si odpovědi připravíte ' +
      'česky. Na aspredicted.org se vyplňují anglicky, anglické znění otázek je u každé otázky.' }, box);
    const tlNahore = h('div', { class: 'dialog-tlacitka' }, box);
    const doplnit = h('button', { type: 'button', text: 'Doplnit prázdné odpovědi z listu' }, tlNahore);
    const tas = [];
    let casovac = null;
    const uloz = () => {
      clearTimeout(casovac);
      casovac = setTimeout(() => CL.nastavData(v, 'r', odp.some((x) => x.trim()) ? { a: odp.slice() } : null), 400);
    };
    PREREG.forEach(([cz, en], i) => {
      const d = h('div', { class: 'nastroj-karta' }, box);
      h('label', { for: `pr-${i}`, text: `${i + 1}) ${cz}` }, d);
      h('p', { class: 'poznamka', text: en }, d);
      const ta = h('textarea', { id: `pr-${i}`, rows: 3 }, d);
      ta.value = odp[i] || '';
      ta.addEventListener('input', () => { odp[i] = ta.value; uloz(); });
      tas.push(ta);
    });
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const kop = h('button', { type: 'button', text: 'Zkopírovat jako text' }, tl);
    const kopEn = h('button', { type: 'button', text: 'Zkopírovat s anglickými otázkami' }, tl);
    const hotovo = h('button', { type: 'button', class: 'hlavni', text: 'Hotovo' }, tl);
    doplnit.addEventListener('click', () => {
      const z = zListu(v);
      let n = 0;
      z.forEach((t, i) => { if (t && !odp[i].trim()) { odp[i] = t; tas[i].value = t; n++; } });
      uloz();
      CL.zprava(n ? `Doplněno z listu: ${n} ${n === 1 ? 'odpověď' : n <= 4 ? 'odpovědi' : 'odpovědí'}.` : 'V listu není nic, čím by šly prázdné odpovědi doplnit.', !n);
    });
    const kopiruj = async (en) => {
      const text = PREREG.map(([cz, e], i) => `${i + 1}) ${en ? e : cz}\n${odp[i] || ''}`).join('\n\n');
      try { await navigator.clipboard.writeText(text); CL.zprava('Předregistrace je zkopírovaná.'); } catch (_) { CL.zprava('Kopírování se nepodařilo.', true); }
    };
    kop.addEventListener('click', () => kopiruj(false));
    kopEn.addEventListener('click', () => kopiruj(true));
    hotovo.addEventListener('click', () => { clearTimeout(casovac); CL.nastavData(v, 'r', odp.some((x) => x.trim()) ? { a: odp.slice() } : null); dlg().close(); });
    otevri('Koncept předregistrace', box);
  }

  function prilohaPrereg(v) {
    const r = CL.stav[v].r;
    if (!r || !r.a || !r.a.some((x) => x.trim())) return null;
    const s = h('section');
    h('h2', { text: 'Koncept předregistrace (otázky AsPredicted 2.00)' }, s);
    PREREG.forEach(([cz], i) => {
      h('p', {}, s).appendChild(h('b', { text: `${i + 1}) ${cz}` }));
      h('p', { text: r.a[i] || '—' }, s);
    });
    return s;
  }

  // =====================================================================================================
  // Měřicí nástroje (kvantitativní verze)
  // =====================================================================================================
  const ROLE = { zp: 'závislá proměnná', pred: 'prediktor', kontr: 'kontrolovaná proměnná' };
  const prazdnyNastroj = () => ({ role: 'zp', konstrukt: '', nazev: '', doi: '', zdroj: '', polozky: '', skala: '', rel: '', verze: '' });

  function kratkaCitace(apa) {
    const m = (apa || '').match(/^(.*?)\s*\((\d{4})/);
    if (!m) return '';
    const autori = m[1].split(/\.,\s*(?:&\s*)?|\.\s*&\s*/).map((a) => a.split(',')[0].trim()).filter(Boolean);
    if (!autori.length) return '';
    const kdo = autori.length === 1 ? autori[0] : autori.length === 2 ? `${autori[0]} & ${autori[1]}` : `${autori[0]} et al.`;
    return `${kdo}, ${m[2]}`;
  }

  async function nactiDoi(doi) {
    const ciste = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
    if (!/^10\.\d{4,9}\/\S+$/.test(ciste)) throw new Error('DOI má tvar 10.xxxx/…');
    const r = await fetch(`https://api.crossref.org/v1/works/${encodeURIComponent(ciste)}/transform`,
      { headers: { Accept: 'text/x-bibliography; style=apa' } });
    if (!r.ok) throw new Error(r.status === 404 ? 'Crossref tento DOI nezná.' : `Crossref odpověděl chybou ${r.status}.`);
    return (await r.text()).trim();
  }

  function mericiNastroje(v) {
    const data = JSON.parse(JSON.stringify(CL.stav[v].m || { n: [prazdnyNastroj()] }));
    if (!data.n.length) data.n.push(prazdnyNastroj());
    const box = h('div');
    h('p', { class: 'poznamka', text: 'Ke každému nástroji vyplňte, co měří a odkud je. Tlačítko „Načíst citaci z DOI“ pošle jen DOI ' +
      'na api.crossref.org a vrátí citaci podle APA 7. Citaci vždy zkontrolujte podle článku: Crossref někdy uvádí rok online ' +
      'vydání a v citaci chybí ročník nebo stránky.' }, box);
    const seznam = h('div', {}, box);
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const pridat = h('button', { type: 'button', text: 'Přidat nástroj' }, tl);
    const vlozit = h('button', { type: 'button', class: 'hlavni', text: 'Vložit do listu (řádek Měření)' }, tl);
    const hotovo = h('button', { type: 'button', text: 'Hotovo' }, tl);
    let casovac = null;
    const uloz = () => {
      clearTimeout(casovac);
      casovac = setTimeout(() => {
        const ciste = data.n.filter((x) => Object.entries(x).some(([k, val]) => k !== 'role' && String(val).trim()));
        CL.nastavData(v, 'm', ciste.length ? { n: ciste } : null);
      }, 400);
    };
    function prekresli() {
      seznam.innerHTML = '';
      data.n.forEach((x, i) => {
        const k = h('div', { class: 'nastroj-karta' }, seznam);
        const m = h('div', { class: 'mrizka-2' }, k);
        const pol = (key, label, attrs = {}) => {
          const d = h('div', {}, m);
          h('label', { for: `mn-${i}-${key}`, text: label }, d);
          const el = h('input', { type: 'text', id: `mn-${i}-${key}`, ...attrs }, d);
          el.value = x[key] || '';
          el.addEventListener('input', () => { x[key] = el.value; uloz(); });
          return el;
        };
        const dr = h('div', {}, m);
        h('label', { for: `mn-${i}-role`, text: 'Role v modelu' }, dr);
        const role = h('select', { id: `mn-${i}-role` }, dr);
        for (const [key, t] of Object.entries(ROLE)) h('option', { value: key, text: t }, role);
        role.value = x.role;
        role.addEventListener('change', () => { x.role = role.value; uloz(); });
        pol('konstrukt', 'Konstrukt (co přesně tím myslím)');
        pol('nazev', 'Nástroj (název, zkratka)');
        pol('polozky', 'Počet položek');
        pol('skala', 'Škála odpovědí');
        pol('rel', 'Reliabilita v českém vzorku (α, ω; zdroj)');
        pol('verze', 'Verze, překlad, úpravy');
        const doiD = h('div', {}, m);
        h('label', { for: `mn-${i}-doi`, text: 'DOI zdroje' }, doiD);
        const doi = h('input', { type: 'text', id: `mn-${i}-doi`, placeholder: '10.xxxx/…' }, doiD);
        doi.value = x.doi;
        doi.addEventListener('input', () => { x.doi = doi.value; uloz(); });
        h('label', { for: `mn-${i}-zdroj`, text: 'Zdroj (citace podle APA 7)' }, k);
        const zdroj = h('textarea', { id: `mn-${i}-zdroj`, rows: 2 }, k);
        zdroj.value = x.zdroj;
        zdroj.addEventListener('input', () => { x.zdroj = zdroj.value; uloz(); });
        const akce = h('div', { class: 'dialog-tlacitka' }, k);
        const nacist = h('button', { type: 'button', class: 'male', text: 'Načíst citaci z DOI' }, akce);
        const pryc = h('button', { type: 'button', class: 'male', text: 'Odebrat nástroj' }, akce);
        const stav = h('span', { class: 'poznamka' }, akce);
        nacist.addEventListener('click', async () => {
          stav.textContent = 'Načítám z Crossrefu…';
          try {
            zdroj.value = await nactiDoi(doi.value);
            x.zdroj = zdroj.value;
            uloz();
            stav.textContent = 'Načteno. Zkontrolujte rok, ročník a stránky podle článku.';
          } catch (err) { stav.textContent = 'Nepodařilo se: ' + (err.message || err); }
        });
        pryc.addEventListener('click', () => { data.n.splice(i, 1); if (!data.n.length) data.n.push(prazdnyNastroj()); uloz(); prekresli(); });
      });
    }
    pridat.addEventListener('click', () => { data.n.push(prazdnyNastroj()); prekresli(); });
    hotovo.addEventListener('click', () => { clearTimeout(casovac); const ciste = data.n.filter((x) => Object.entries(x).some(([k, val]) => k !== 'role' && String(val).trim())); CL.nastavData(v, 'm', ciste.length ? { n: ciste } : null); dlg().close(); });
    vlozit.addEventListener('click', () => {
      const radky = (role) => data.n.filter((x) => role.includes(x.role) && (x.konstrukt || x.nazev));
      const cilove = [
        [/^Měření – Závislá proměnná – konstrukt/, radky(['zp']).map((x) => x.konstrukt)],
        [/^Měření – Závislá proměnná – nástroj/, radky(['zp']).map((x) => [x.nazev, kratkaCitace(x.zdroj)].filter(Boolean).join(' (') + (kratkaCitace(x.zdroj) && x.nazev ? ')' : ''))],
        [/^Měření – Prediktory – konstrukt/, radky(['pred', 'kontr']).map((x) => x.konstrukt + (x.role === 'kontr' ? ' (kontrolovaná)' : ''))],
        [/^Měření – Prediktory – nástroj/, radky(['pred', 'kontr']).map((x) => [x.nazev, kratkaCitace(x.zdroj)].filter(Boolean).join(' (') + (kratkaCitace(x.zdroj) && x.nazev ? ')' : ''))],
      ];
      const plne = cilove.filter(([re]) => hodnota(v, polePodleKlice(v, re)));
      if (plne.length && !confirm('Řádek Měření v listu už je vyplněný. Přepsat ho údaji z tohoto seznamu?')) return;
      for (const [re, hodnoty] of cilove) {
        const e = polePodleKlice(v, re);
        if (e) CL.nastavText(v, e.id, hodnoty.filter(Boolean).join('\n'));
      }
      clearTimeout(casovac);
      const ciste = data.n.filter((x) => Object.entries(x).some(([k, val]) => k !== 'role' && String(val).trim()));
      CL.nastavData(v, 'm', ciste.length ? { n: ciste } : null);
      dlg().close();
      CL.zprava('Řádek Měření je vyplněný, podrobnosti o nástrojích jsou v přílohách k tisku.');
    });
    prekresli();
    otevri('Měřicí nástroje', box);
  }

  function prilohaNastroje(v) {
    const m = CL.stav[v].m;
    if (!m || !m.n || !m.n.length) return null;
    const s = h('section');
    h('h2', { text: 'Měřicí nástroje' }, s);
    const t = h('table', {}, s);
    const hr = h('tr', {}, h('thead', {}, t));
    for (const x of ['Role', 'Konstrukt', 'Nástroj', 'Položky, škála', 'Reliabilita (CZ)', 'Verze, úpravy']) h('th', { text: x }, hr);
    const tb = h('tbody', {}, t);
    for (const x of m.n) {
      const r = h('tr', {}, tb);
      for (const val of [ROLE[x.role], x.konstrukt, [x.nazev, kratkaCitace(x.zdroj) && `(${kratkaCitace(x.zdroj)})`].filter(Boolean).join(' '),
        [x.polozky && `${x.polozky} ${/^\s*1\s*$/.test(x.polozky) ? 'položka' : /^\s*[234]\s*$/.test(x.polozky) ? 'položky' : 'položek'}`, x.skala].filter(Boolean).join(', '), x.rel, x.verze]) h('td', { text: val || '' }, r);
    }
    const zdroje = [...new Set(m.n.map((x) => x.zdroj.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'cs'));
    if (zdroje.length) {
      h('p', { class: 'meta', text: 'Zdroje' }, s);
      for (const z of zdroje) h('p', { text: z }, s);
    }
    return s;
  }

  // =====================================================================================================
  // nabídka Nástroje a tlačítka u řádků listu
  // =====================================================================================================
  const NASTROJE = [
    { verze: 'q', text: 'Kalkulačka síly testu', akce: silaTestu, kotva: (v) => (policko(v, 'výpočet síly testu') || {}).id },
    { verze: 'q', text: 'Měřicí nástroje', akce: mericiNastroje,
      kotva: (v) => (polePodleKlice(v, /^Měření – Prediktory – nástroj/) || {}).id },
    { verze: 'q', text: 'Koncept předregistrace', akce: predregistrace,
      kotva: (v) => (najdi(v, (e) => /^Analýza – linka 1$/.test(e.key || '')) || {}).id },
    { verze: 'k', text: 'Scénář rozhovoru', akce: scenar, kotva: (v) => (policko(v, 'rozhovory') || {}).id },
  ];

  function nabidka() {
    const box = document.getElementById('nastroje-nabidka');
    box.innerHTML = '';
    const polozka = (text) => {
      const b = h('button', { type: 'button', class: 's-ikonou' }, box);
      b.appendChild(CL.ikona(IKONA[text]));
      h('span', { text }, b);
      return b;
    };
    for (const n of NASTROJE) {
      if (n.verze !== CL.aktivni) continue;
      const b = polozka(n.text);
      b.addEventListener('click', () => { b.closest('details').open = false; n.akce(CL.aktivni); });
    }
    for (const n of NASTROJE.filter((x) => x.verze === '*')) {
      const b = polozka(n.text);
      b.addEventListener('click', () => { b.closest('details').open = false; n.akce(CL.aktivni); });
    }
    const b = polozka('DAG v editoru DAGitty');
    b.addEventListener('click', () => { b.closest('details').open = false; otevriEditor(CL.aktivni); });
    if (!najdi(CL.aktivni, (e) => e.k === 'dag')) b.remove();
  }

  CL.modul({
    init() {
      nastavEditorDialog();
      document.querySelector('#nastroj-dialog .zavrit').addEventListener('click', () => dlg().close());
      for (const n of NASTROJE) {
        if (!n.kotva) continue;                      // nástroj bez místa v listu (jen v nabídce)
        const id = n.kotva(n.verze);
        if (id) pridejTlacitko(n.verze, id, n.text, () => n.akce(n.verze));
        else console.warn('Nástroj bez místa v listu:', n.text);
      }
      CL.on('dag-editor', otevriEditor);
      CL.on('verze', (v) => { nabidka(); obnovAnalyzu(v); });
      CL.on('nacteno', (v) => obnovAnalyzu(v));
      CL.on('zmena', (v, typ) => { if (typ === 'g') obnovAnalyzu(v); });
      Tisk.priloha(prilohaSila);
      Tisk.priloha(prilohaNastroje);
      Tisk.priloha(prilohaPrereg);
      Tisk.priloha(prilohaScenar);
    },
  });

  return {
    otevriEditor, analyzaDagu, kontrolaOtazky, kratkaCitace, silaTestu, scenar, predregistrace, mericiNastroje,
    // pro další soubory s nástroji (mapa.js, harmonogram.js)
    otevri, zavri: () => dlg().close(), najdi, vstupPodle, policko, polePodleKlice, hodnota, cislo, parse,
    registruj: (n) => NASTROJE.push(n),
  };
})();
