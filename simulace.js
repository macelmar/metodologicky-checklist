/* Simulační síla testu z DAGu (kvantitativní verze).
   Student u každé šipky DAGu zadá standardizovaný koeficient β a u měřených proměnných reliabilitu. Stránka podle DAGu
   mnohokrát nasimuluje data (lineární model, standardizované normálně rozdělené proměnné, nepřesné měření jako
   pozorovaná = √rel · skutečná + √(1 − rel) · šum), na každém souboru spočítá regresi závislé proměnné na prediktoru
   a vybraných kontrolovaných proměnných a spočítá, jak často je koeficient prediktoru významný (oboustranně).
   Hledá nejmenší N pro požadovanou sílu a ukazuje zkreslení: průměrný odhad proti skutečnému celkovému vlivu.

   Stav: CL.stav.q.sp = { b: {"A->B": "0,20"}, rel: {uzel: "0,8"}, m: [kontrolované uzly], alpha, sila, r, seed, n,
                          h: otisk kódu DAGu při výpočtu, v: výsledek }
   Jádro (Simulace.sestav, .simuluj, .najdiN) běží i v Node bez DOM; ověření proti R je ve wiki složky. */
'use strict';
window.Simulace = (function () {
  const Power = window.Power;

  // ---------- náhodná čísla: mulberry32 + Box–Muller ----------
  function generator(seed) {
    let a = seed >>> 0;
    const u = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let zasoba = null;
    const norm = () => {
      if (zasoba !== null) { const z = zasoba; zasoba = null; return z; }
      const u1 = 1 - u(), u2 = u();
      const r = Math.sqrt(-2 * Math.log(u1));
      zasoba = r * Math.sin(2 * Math.PI * u2);
      return r * Math.cos(2 * Math.PI * u2);
    };
    return norm;
  }

  const cislo = (s) => { const x = parseFloat(String(s == null ? '' : s).replace(',', '.').trim()); return Number.isFinite(x) ? x : NaN; };
  const klic = (a, b) => `${a}->${b}`;

  /** Z rozebraného DAGu (Dag.parse(...).graf) a zadání sestaví model pro simulaci, nebo vrátí {chyby: [...]}. */
  function sestav(g, zad) {
    const chyby = [];
    const jmena = [...g.uzly.keys()];
    const role = (n) => g.uzly.get(n).role;
    const hrany = [];
    for (const h of g.hrany) {
      const [ma, mb] = h.marks;
      if (mb === 'sipka' && ma !== 'sipka') hrany.push([h.a, h.b]);
      else if (ma === 'sipka' && mb !== 'sipka') hrany.push([h.b, h.a]);
      else chyby.push(`Hrana ${h.a} – ${h.b} nemá šipku jedním směrem. Simulace umí jen šipky (->); obousměrný vztah nahraďte neměřenou společnou příčinou.`);
    }
    const X = jmena.filter((n) => role(n).has('exposure'));
    const Y = jmena.filter((n) => role(n).has('outcome'));
    if (X.length !== 1) chyby.push('V DAGu musí být označený právě jeden prediktor (exposure).');
    if (Y.length !== 1) chyby.push('V DAGu musí být označená právě jedna závislá proměnná (outcome).');
    // pořadí podle šipek (Kahn); cyklus = chyba
    const vstup = new Map(jmena.map((n) => [n, 0]));
    for (const [, b] of hrany) vstup.set(b, vstup.get(b) + 1);
    const fronta = jmena.filter((n) => vstup.get(n) === 0), poradi = [];
    while (fronta.length) {
      const n = fronta.shift();
      poradi.push(n);
      for (const [a, b] of hrany) if (a === n) { vstup.set(b, vstup.get(b) - 1); if (!vstup.get(b)) fronta.push(b); }
    }
    if (poradi.length !== jmena.length) chyby.push('V grafu je cyklus (šipky vedou dokola). Simulace potřebuje graf bez cyklů.');
    const chybiBeta = [], spatnaBeta = [];
    const beta = new Map();
    for (const [a, b] of hrany) {
      const raw = (zad.b || {})[klic(a, b)];
      const x = cislo(raw);
      if (raw == null || String(raw).trim() === '') chybiBeta.push(`${a} → ${b}`);
      else if (!(Math.abs(x) < 1)) spatnaBeta.push(`${a} → ${b}`);
      else beta.set(klic(a, b), x);
    }
    if (chybiBeta.length) chyby.push(`Chybí velikost u šipek: ${chybiBeta.join(', ')}.`);
    if (spatnaBeta.length) chyby.push(`Velikost musí být číslo mezi −1 a 1: ${spatnaBeta.join(', ')}.`);
    if (chyby.length) return { chyby };

    const idx = new Map(poradi.map((n, i) => [n, i]));
    const k = poradi.length;
    const uzly = poradi.map((n) => {
      const latent = role(n).has('latent');
      const rRaw = (zad.rel || {})[n];
      const rel = latent || rRaw == null || String(rRaw).trim() === '' ? 1 : cislo(rRaw);
      return { n, latent, rel, rodice: hrany.filter(([, b]) => b === n).map(([a]) => [idx.get(a), beta.get(klic(a, n))]) };
    });
    for (const u of uzly) if (!(u.rel > 0 && u.rel <= 1)) chyby.push(`Reliabilita proměnné ${u.n} musí být číslo větší než 0 a nejvýš 1.`);
    // implikovaná kovariance skutečných hodnot (všechny proměnné mají rozptyl 1) a vysvětlený rozptyl
    const cov = Array.from({ length: k }, () => new Float64Array(k));
    for (let j = 0; j < k; j++) {
      const u = uzly[j];
      let sys = 0;
      for (const [p, bp] of u.rodice) for (const [q, bq] of u.rodice) sys += bp * bq * cov[p][q];
      u.r2 = sys;
      if (sys > 1 + 1e-9) chyby.push(`Šipky do proměnné ${u.n} vysvětlují víc než celý její rozptyl (R² = ${sys.toFixed(2).replace('.', ',')}). Zmenšete jejich β.`);
      u.psi = Math.max(0, 1 - sys);
      for (let m = 0; m < j; m++) {
        let c = 0;
        for (const [p, bp] of u.rodice) c += bp * cov[p][m];
        cov[j][m] = cov[m][j] = c;
      }
      cov[j][j] = 1;
    }
    const iX = idx.get(X[0]), iY = idx.get(Y[0]);
    // skutečný celkový vliv X na Y = součet součinů β po všech cestách z X do Y
    const ucinek = new Float64Array(k);
    ucinek[iX] = 1;
    for (let j = iX + 1; j < k; j++) for (const [p, bp] of uzly[j].rodice) ucinek[j] += bp * ucinek[p];
    const kov = [];
    for (const n of zad.m || []) {
      if (!idx.has(n) || n === X[0] || n === Y[0]) continue;
      if (uzly[idx.get(n)].latent) { chyby.push(`Proměnnou ${n} nebudete měřit (latent), v modelu proto být nemůže.`); continue; }
      kov.push(idx.get(n));
    }
    if (uzly[iX].latent || uzly[iY].latent) chyby.push('Prediktor a závislá proměnná musí být měřené (ne latent).');
    if (chyby.length) return { chyby };
    return { uzly, X: iX, Y: iY, kov, celkovy: ucinek[iY], cov };
  }

  /** Cholesky rozklad a řešení A x = b (A symetrická pozitivně definitní, p × p v poli po řádcích). */
  function cholesky(A, p) {
    const L = new Float64Array(p * p);
    for (let i = 0; i < p; i++) {
      for (let j = 0; j <= i; j++) {
        let s = A[i * p + j];
        for (let q = 0; q < j; q++) s -= L[i * p + q] * L[j * p + q];
        if (i === j) { if (s <= 1e-12) return null; L[i * p + i] = Math.sqrt(s); } else L[i * p + j] = s / L[j * p + j];
      }
    }
    return L;
  }
  function res(L, b, p) {
    const y = new Float64Array(p), x = new Float64Array(p);
    for (let i = 0; i < p; i++) { let s = b[i]; for (let q = 0; q < i; q++) s -= L[i * p + q] * y[q]; y[i] = s / L[i * p + i]; }
    for (let i = p - 1; i >= 0; i--) { let s = y[i]; for (let q = i + 1; q < p; q++) s -= L[q * p + i] * x[q]; x[i] = s / L[i * p + i]; }
    return x;
  }

  /** R simulací s N případy: síla (podíl |t| nad kritickou hodnotou), průměr a SD odhadu koeficientu prediktoru. */
  function simuluj(m, N, R, alpha, seed) {
    const norm = generator((seed >>> 0) ^ Math.imul(N, 0x9E3779B1));
    const k = m.uzly.length;
    const pred = [m.X, ...m.kov];
    const p = pred.length + 1;
    const df = N - p;
    if (df < 2) return { chyba: `N musí být aspoň ${p + 2}.` };
    const krit = Power.dist.qt(alpha / 2, df, false);
    const x = Array.from({ length: k }, () => new Float64Array(N));
    const obs = new Map([...pred, m.Y].map((j) => [j, new Float64Array(N)]));
    const sd = m.uzly.map((u) => Math.sqrt(u.psi));
    const XtX = new Float64Array(p * p), Xty = new Float64Array(p), e1 = new Float64Array(p);
    e1[1] = 1;
    let vyzn = 0, soucet = 0, soucet2 = 0, platne = 0;
    for (let r = 0; r < R; r++) {
      for (let j = 0; j < k; j++) {
        const xj = x[j], rod = m.uzly[j].rodice, s = sd[j];
        for (let i = 0; i < N; i++) {
          let v = s * norm();
          for (let q = 0; q < rod.length; q++) v += rod[q][1] * x[rod[q][0]][i];
          xj[i] = v;
        }
      }
      for (const [j, o] of obs) {
        const rel = m.uzly[j].rel, a = Math.sqrt(rel), c = Math.sqrt(1 - rel), xj = x[j];
        if (rel === 1) o.set(xj); else for (let i = 0; i < N; i++) o[i] = a * xj[i] + c * norm();
      }
      XtX.fill(0); Xty.fill(0);
      let yty = 0;
      const yv = obs.get(m.Y), sloupce = pred.map((j) => obs.get(j));
      const radek = new Float64Array(p);
      radek[0] = 1;
      for (let i = 0; i < N; i++) {
        for (let q = 0; q < sloupce.length; q++) radek[q + 1] = sloupce[q][i];
        const y = yv[i];
        yty += y * y;
        for (let a = 0; a < p; a++) {
          Xty[a] += radek[a] * y;
          for (let b = 0; b <= a; b++) XtX[a * p + b] += radek[a] * radek[b];
        }
      }
      for (let a = 0; a < p; a++) for (let b = a + 1; b < p; b++) XtX[a * p + b] = XtX[b * p + a];
      const L = cholesky(XtX, p);
      if (!L) continue;
      const b = res(L, Xty, p);
      let rss = yty;
      for (let a = 0; a < p; a++) rss -= b[a] * Xty[a];
      const s2 = Math.max(rss, 0) / df;
      const inv11 = res(L, e1, p)[1];
      const t = b[1] / Math.sqrt(s2 * inv11);
      platne++;
      if (Math.abs(t) > krit) vyzn++;
      soucet += b[1];
      soucet2 += b[1] * b[1];
    }
    const sila = vyzn / platne, prumer = soucet / platne;
    return { n: N, sila, se: Math.sqrt(sila * (1 - sila) / platne), prumer,
      sdOdhadu: Math.sqrt(Math.max(0, soucet2 / platne - prumer * prumer)), r: platne };
  }

  /** Proloží body (N, síla, počet simulací) přímkou probit(síla) = a + b·√N (vážené nejmenší čtverce) a vrátí N pro
      požadovanou sílu. U t-testu koeficientu roste necentralita s √N, takže přímka sedí; proložení tlumí náhodu simulací. */
  function prolozN(body, cil) {
    const pts = body.filter(([, p]) => p > 0.02 && p < 0.995).map(([n, p, r]) => {
      const z = Power.dist.qnorm(p);
      const hustota = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
      return { x: Math.sqrt(n), z, w: r * hustota * hustota / (p * (1 - p)) };
    });
    if (pts.length < 2) return null;
    const sw = pts.reduce((s, q) => s + q.w, 0);
    const mx = pts.reduce((s, q) => s + q.w * q.x, 0) / sw, mz = pts.reduce((s, q) => s + q.w * q.z, 0) / sw;
    const sxx = pts.reduce((s, q) => s + q.w * (q.x - mx) ** 2, 0), sxz = pts.reduce((s, q) => s + q.w * (q.x - mx) * (q.z - mz), 0);
    if (!(sxx > 0) || !(sxz > 0)) return null;
    const b = sxz / sxx, a = mz - b * mx;
    const x = (Power.dist.qnorm(cil) - a) / b;
    return x > 0 ? Math.ceil(x * x) : null;
  }

  /** Nejmenší N pro požadovanou sílu: zdvojování (čtvrtina simulací), půlení intervalu (všechny simulace), pak proložení
      všech bodů (prolozN) a kontrolní simulace v nalezeném N. */
  async function najdiN(m, cil, R, alpha, seed, prubeh = () => {}, strop = 20000) {
    const body = [];
    const krok = async (N, r) => { const v = simuluj(m, N, r, alpha, seed); body.push([N, v.sila, v.r]); prubeh(N, v.sila); await new Promise((ok) => setTimeout(ok, 0)); return v; };
    const minN = m.kov.length + 2 + 3;
    let lo = minN - 1, hi = null, n = Math.max(20, minN);
    const hrube = Math.max(200, Math.round(R / 4));
    while (n <= strop) {
      const v = await krok(n, hrube);
      if (v.sila >= cil) { hi = n; break; }
      lo = n;
      n *= 2;
    }
    const krivka = () => body.map(([n, p]) => [n, p]).sort((a, b) => a[0] - b[0]);
    if (hi === null) return { nad: true, strop, krivka: krivka() };
    while (hi - lo > Math.max(2, Math.round(hi * 0.02))) {
      const mid = Math.round((lo + hi) / 2);
      if ((await krok(mid, R)).sila >= cil) hi = mid; else lo = mid;
    }
    const odhad = prolozN(body, cil);
    const nKonec = odhad && odhad >= Math.max(minN, lo * 0.8) && odhad <= hi * 1.25 ? odhad : hi;
    const vysl = await krok(nKonec, R);
    return { ...vysl, krivka: krivka() };
  }

  // =====================================================================================================
  // dialog, příloha a zápis do listu (jen v prohlížeči se stránkou)
  // =====================================================================================================
  if (!window.CL || !window.Nastroje) return { sestav, simuluj, najdiN, generator };
  const { h } = CL;
  const N = window.Nastroje;
  const pocet = (x) => Math.round(cislo(x)).toLocaleString('cs');
  const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',').replace('-', '−') : '–');
  const otisk = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = (x * 33 + s.charCodeAt(i)) >>> 0; return x.toString(36); };

  function rozeber(v) {
    const kod = CL.stav[v].g;
    if (!kod || !window.Dag) return { chyba: 'V listu zatím není DAG. Nakreslete ho v editoru DAGitty (tlačítko pod DAGem).' };
    const r = Dag.parse(kod);
    if (r.chyba) return { chyba: `DAG se nepodařilo přečíst: ${r.chyba}` };
    return { g: r.graf, kod };
  }

  function vychozi(v, g) {
    const sp = JSON.parse(JSON.stringify(CL.stav[v].sp || {}));
    sp.b = sp.b || {};
    sp.rel = sp.rel || {};
    if (!Array.isArray(sp.m)) sp.m = [...g.uzly].filter(([, u]) => u.role.has('adjusted') && !u.role.has('latent')).map(([n]) => n);
    sp.alpha = sp.alpha || '0,05';
    sp.sila = sp.sila || '0,80';
    sp.r = sp.r || '1000';
    if (!sp.seed) sp.seed = Math.floor(Math.random() * 900000) + 100000;
    return sp;
  }

  function simulace(v) {
    const box = h('div', { class: 'simulace' });
    const roz = rozeber(v);
    if (roz.chyba) {
      h('p', { text: roz.chyba }, box);
      N.otevri('Simulace síly testu z DAGu', box);
      return;
    }
    const { g, kod } = roz;
    const sp = vychozi(v, g);
    const hrany = [];
    for (const hr of g.hrany) {
      const [ma, mb] = hr.marks;
      if (mb === 'sipka' && ma !== 'sipka') hrany.push([hr.a, hr.b]);
      else if (ma === 'sipka' && mb !== 'sipka') hrany.push([hr.b, hr.a]);
    }
    const role = (n) => g.uzly.get(n).role;
    h('p', { class: 'poznamka', text: 'U každé šipky zadejte standardizovaný koeficient β: o kolik směrodatných odchylek se změní ' +
      'proměnná, do které šipka vede, když se proměnná na začátku šipky zvýší o jednu směrodatnou odchylku a ostatní proměnné, ' +
      'ze kterých do ní vedou šipky, se nezmění. Pro představu: korelace 0,10 / 0,20 / 0,30 jsou v psychologii relativně malé / typické / relativně velké ' +
      '(Gignac & Szodorai, 2016). Stránka pak podle DAGu mnohokrát nasimuluje data a spočítá v nich model nastavený v tabulce Proměnné.' }, box);

    const mrizka = h('div', { class: 'sim-mrizka' }, box);
    const levy = h('div', {}, mrizka), pravy = h('div', {}, mrizka);
    h('h3', { text: 'Šipky v DAGu (β)' }, levy);
    const tSip = h('table', { class: 'sim-tabulka' }, levy);
    for (const [a, b] of hrany) {
      const r = h('tr', {}, tSip);
      h('td', { text: `${a} → ${b}` }, r);
      const i = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `β ${a} → ${b}` }, h('td', {}, r));
      i.value = sp.b[klic(a, b)] || '';
      i.addEventListener('input', () => { sp.b[klic(a, b)] = i.value; zmena(); });
    }
    h('h3', { text: 'Proměnné' }, pravy);
    const tProm = h('table', { class: 'sim-tabulka' }, pravy);
    const hl = h('tr', {}, h('thead', {}, tProm));
    for (const x of ['Proměnná', 'V modelu', 'Reliabilita', 'R²']) h('th', { text: x }, hl);
    const r2bunky = new Map();
    for (const [n] of g.uzly) {
      const r = h('tr', {}, tProm);
      const roleText = role(n).has('exposure') ? ' (prediktor)' : role(n).has('outcome') ? ' (závislá)' : role(n).has('latent') ? ' (neměřená)' : '';
      h('td', { text: n + roleText }, r);
      const tdM = h('td', {}, r);
      if (role(n).has('exposure') || role(n).has('outcome')) tdM.textContent = 'ano';
      else if (role(n).has('latent')) tdM.textContent = '–';
      else {
        const c = h('input', { type: 'checkbox', 'aria-label': `${n} v modelu` }, tdM);
        c.checked = sp.m.includes(n);
        c.addEventListener('change', () => { sp.m = sp.m.filter((x) => x !== n); if (c.checked) sp.m.push(n); zmena(); });
      }
      const tdR = h('td', {}, r);
      if (!role(n).has('latent')) {
        const i = h('input', { type: 'text', inputmode: 'decimal', placeholder: '1', 'aria-label': `reliabilita ${n}` }, tdR);
        i.value = sp.rel[n] || '';
        i.addEventListener('input', () => { sp.rel[n] = i.value; zmena(); });
      }
      r2bunky.set(n, h('td', { class: 'poznamka' }, r));
    }
    h('p', { class: 'poznamka', text: 'Reliabilita 1 znamená měření bez chyby. Kontrolovaná proměnná změřená s nižší reliabilitou ' +
      'odstraní jen část zkreslení (Westfall & Yarkoni, 2016). R² je podíl rozptylu proměnné vysvětlený šipkami do ní.' }, pravy);

    const nast = h('div', { class: 'mrizka-2' }, box);
    const pole = (key, label) => {
      const d = h('div', {}, nast);
      h('label', { for: 'sim-' + key, text: label }, d);
      const i = h('input', { type: 'text', id: 'sim-' + key, inputmode: 'decimal' }, d);
      i.value = sp[key] == null ? '' : String(sp[key]);
      i.addEventListener('input', () => { sp[key] = i.value; });
      return i;
    };
    pole('alpha', 'Hladina významnosti α');
    pole('sila', 'Požadovaná síla');
    pole('r', 'Počet simulací');
    pole('n', 'N, které zvládnete sebrat (nepovinné)');
    pole('seed', 'Seed (stejný seed = stejný výsledek)');

    const hlaseni = h('div', { class: 'sim-hlaseni', role: 'status' }, box);
    const vysl = h('div', { class: 'vysledek', role: 'status' }, box);
    const tl = h('div', { class: 'dialog-tlacitka' }, box);
    const spustit = h('button', { type: 'button', class: 'hlavni', text: 'Spustit simulaci' }, tl);
    const vlozit = h('button', { type: 'button', text: 'Vložit do listu' }, tl);
    const pryc = h('button', { type: 'button', text: 'Odebrat simulaci z přílohy' }, tl);
    h('p', { class: 'poznamka', text: 'Předpoklady: vztahy jsou lineární, proměnné normálně rozdělené a standardizované, model je ' +
      'lineární regrese a koeficient prediktoru se testuje oboustranně. Dvouhodnotovou proměnnou (např. pohlaví) simulace bere jako ' +
      'spojitou. Výsledek je odhad: při 1 000 simulacích má odhad síly směrodatnou chybu asi 1,3 procentního bodu.' }, box);

    let model = null;
    function zmena() {
      model = sestav(g, sp);
      for (const [n, td] of r2bunky) {
        const u = model.uzly && model.uzly.find((x) => x.n === n);
        td.textContent = u && u.rodice.length ? fmt(u.r2) : '';
      }
      hlaseni.innerHTML = '';
      if (model.chyby) for (const c of model.chyby) h('p', { class: 'chyba-text', text: c }, hlaseni);
      else h('p', { class: 'poznamka', text: `Skutečný celkový vliv podle zadání (${model.uzly[model.X].n} → ${model.uzly[model.Y].n}): ` +
        `β = ${fmt(model.celkovy)}. Model: ${popisModelu(model)}.` }, hlaseni);
      spustit.disabled = !!model.chyby;
    }
    zmena();
    ukazVysledek(vysl, CL.stav[v].sp, kod);

    spustit.addEventListener('click', async () => {
      if (!model || model.chyby) return;
      const alpha = cislo(sp.alpha), cil = cislo(sp.sila), R = Math.round(cislo(sp.r)), seed = Math.round(cislo(sp.seed));
      if (!(alpha > 0 && alpha < 0.5) || !(cil > 0 && cil < 1) || !(R >= 100 && R <= 20000) || !Number.isFinite(seed)) {
        vysl.textContent = 'Zkontrolujte α (0–0,5), sílu (0–1), počet simulací (100–20 000) a seed (celé číslo).';
        return;
      }
      spustit.disabled = true;
      vysl.textContent = 'Simuluji…';
      const zacatek = performance.now();
      const v1 = await najdiN(model, cil, R, alpha, seed, (n, s) => { vysl.textContent = `Simuluji… N = ${n}: síla ${fmt(s)}`; });
      const nVlastni = Math.round(cislo(sp.n));
      const prN = nVlastni >= model.kov.length + 4 ? simuluj(model, nVlastni, R, alpha, seed) : null;
      const vysledek = { ...v1, celkovy: model.celkovy, model: popisModelu(model), sekundy: Math.round((performance.now() - zacatek) / 100) / 10,
        prN: prN && { n: prN.n, sila: prN.sila, se: prN.se, prumer: prN.prumer } };
      const ulozit = { ...sp, h: otisk(kod), v: vysledek };
      CL.nastavData(v, 'sp', ulozit);
      ukazVysledek(vysl, ulozit, kod);
      spustit.disabled = false;
    });
    vlozit.addEventListener('click', () => {
      const s = CL.stav[v].sp;
      if (!s || !s.v || s.v.nad) { CL.zprava('Nejdřív spusťte simulaci.', true); return; }
      const n = N.vstupPodle(v, 'počet n =');
      const ef = N.vstupPodle(v, 'velikost efektu');
      const ch = N.policko(v, 'výpočet síly testu');
      if (n) CL.nastavText(v, n.id, String(s.v.n));
      if (ef) CL.nastavText(v, ef.id, `β = ${fmt(s.v.celkovy)}`);
      if (ch) CL.nastavCheck(v, ch.id, true);
      N.zavri();
      CL.zprava('N a velikost efektu jsou v listu, podrobnosti simulace v přílohách k tisku.');
    });
    pryc.addEventListener('click', () => { CL.nastavData(v, 'sp', null); N.zavri(); });
    N.otevri('Simulace síly testu z DAGu', box);
  }

  function popisModelu(m) {
    return `${m.uzly[m.Y].n} ~ ${[m.X, ...m.kov].map((j) => m.uzly[j].n).join(' + ')}`;
  }

  function textVysledku(sp) {
    const r = sp.v;
    const casti = [];
    if (r.nad) casti.push(`Ani při N = ${r.strop.toLocaleString('cs')} síla nedosáhla ${sp.sila}.`);
    else {
      // N je z proložení všech simulací; kontrolní simulace v tomto N se od cíle může lišit o náhodu (asi ±2 SE)
      const odchylka = Math.abs(r.sila - cislo(sp.sila));
      casti.push(`Pro sílu ${sp.sila} je potřeba N = ${r.n}.`);
      casti.push(`Kontrolní simulace v tomto N: síla ${fmt(r.sila)} ± ${fmt(r.se)}` +
        (odchylka >= 0.005 && odchylka <= 2 * r.se ? `, rozdíl od ${sp.sila} je v mezích náhody simulací.` : '.'));
    }
    if (r.prN) casti.push(`Při N = ${r.prN.n} je síla ${fmt(r.prN.sila)}.`);
    if (!r.nad) {
      const zkr = r.prumer - r.celkovy;
      casti.push(`Skutečný celkový vliv podle zadání β = ${fmt(r.celkovy)}, průměrný odhad v modelu ${fmt(r.prumer)} (SD ${fmt(r.sdOdhadu)}).`);
      if (Math.abs(zkr) >= 0.02 && Math.abs(zkr) >= 0.1 * Math.abs(r.celkovy)) {
        casti.push(`Odhad je zkreslený o ${fmt(zkr)}: zkontrolujte, které proměnné model kontroluje (chybějící zavádějící ` +
          'proměnná, mediátor nebo collider v modelu) a jak přesně jsou změřené. Potřebné N pak platí pro zkreslený odhad, ' +
          'ne pro skutečný vliv.');
      }
    }
    return casti;
  }

  function ukazVysledek(el, sp, kod) {
    el.innerHTML = '';
    if (!sp || !sp.v) { el.textContent = 'Simulace zatím neproběhla.'; return; }
    h('div', { class: 'velke', text: sp.v.nad ? `N > ${sp.v.strop.toLocaleString('cs')}` : `N = ${sp.v.n}` }, el);
    for (const c of textVysledku(sp)) h('div', { text: c }, el);
    if (sp.h !== otisk(kod)) h('div', { class: 'chyba-text', text: 'DAG se od simulace změnil. Spusťte ji znovu.' }, el);
    if (sp.v.krivka && sp.v.krivka.length > 1) el.appendChild(graf(sp.v.krivka, cislo(sp.sila), sp.v.nad ? null : sp.v.n));
    h('div', { class: 'poznamka', text: `Model ${sp.v.model}; ${pocet(sp.r)} simulací, seed ${sp.seed}, α = ${sp.alpha}.` }, el);
  }

  function graf(body, cil, nCil) {
    const W = 520, H = 170, L = 40, B = 26, T = 8, Rr = 10;
    const ns = body.map((b) => b[0]);
    const lx = (n) => Math.log(n);
    const x0 = lx(Math.min(...ns)), x1 = lx(Math.max(...ns));
    const x = (n) => L + (x1 > x0 ? (lx(n) - x0) / (x1 - x0) : 0.5) * (W - L - Rr);
    const y = (p) => T + (1 - p) * (H - T - B);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'sim-graf');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Síla testu podle velikosti vzorku');
    const el = (tag, a) => { const e = document.createElementNS(NS, tag); for (const [k, val] of Object.entries(a)) e.setAttribute(k, val); svg.appendChild(e); return e; };
    for (const p of [0, 0.5, 1]) {
      el('line', { x1: L, x2: W - Rr, y1: y(p), y2: y(p), stroke: '#E1E6EA' });
      el('text', { x: L - 6, y: y(p) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#4A5A66' }).textContent = fmt(p, 1);
    }
    el('line', { x1: L, x2: W - Rr, y1: y(cil), y2: y(cil), stroke: '#D22D40', 'stroke-dasharray': '4 3' });
    if (nCil) el('line', { x1: x(nCil), x2: x(nCil), y1: T, y2: H - B, stroke: '#D22D40', 'stroke-dasharray': '4 3' });
    el('polyline', { points: body.map(([n, p]) => `${x(n)},${y(p)}`).join(' '), fill: 'none', stroke: '#003657', 'stroke-width': 2 });
    for (const [n, p] of body) el('circle', { cx: x(n), cy: y(p), r: 3, fill: '#003657' });
    const popisek = (n, kotva) => { el('text', { x: x(n), y: H - 8, 'text-anchor': kotva, 'font-size': 11, fill: '#4A5A66' }).textContent = `N = ${n}`; };
    const nMin = ns[0], nMax = ns[ns.length - 1];
    popisek(nMin, 'start');
    if (nCil && x(nCil) - x(nMin) > 60 && x(nMax) - x(nCil) > 60) popisek(nCil, 'middle');
    else if (nCil && x(nMax) - x(nCil) <= 60) { popisek(nCil, 'end'); }
    if (!nCil || x(nMax) - x(nCil) > 60) popisek(nMax, 'end');
    return svg;
  }

  function priloha(v) {
    const sp = CL.stav[v].sp;
    if (!sp || !sp.v) return null;
    const s = h('section');
    h('h2', { text: 'Simulace síly testu z DAGu' }, s);
    for (const c of textVysledku(sp)) h('p', { text: c }, s);
    const roz = rozeber(v);
    if (roz.kod && sp.h !== otisk(roz.kod)) h('p', { text: 'Pozor: DAG se od simulace změnil.' }, s);
    if (sp.v.krivka && sp.v.krivka.length > 1) s.appendChild(graf(sp.v.krivka, cislo(sp.sila), sp.v.nad ? null : sp.v.n));
    const beta = Object.entries(sp.b || {}).filter(([, b]) => String(b).trim()).map(([k, b]) => `${k.replace('->', ' → ')} ${b}`);
    const rel = Object.entries(sp.rel || {}).filter(([, r]) => String(r).trim() && cislo(r) !== 1).map(([n, r]) => `${n} ${r}`);
    h('p', { text: `Model: ${sp.v.model} (lineární regrese, oboustranný test koeficientu prediktoru, α = ${sp.alpha}). ` +
      `Standardizované β u šipek: ${beta.join('; ')}. Reliabilita měření: ${rel.length ? rel.join('; ') + '; ostatní 1' : 'všechny 1'}.` }, s);
    h('p', { class: 'meta', text: `${pocet(sp.r)} simulací, seed ${sp.seed}. Data jsou simulovaná podle DAGu jako lineární model ` +
      'se standardizovanými, normálně rozdělenými proměnnými.' }, s);
    return s;
  }

  N.registruj({ verze: 'q', text: 'Simulace síly testu z DAGu', akce: simulace,
    kotva: (v) => ([...CL.prvky[v].values()].find((e) => e.k === 'dag') || {}).id });
  CL.modul({ init() { Tisk.priloha(priloha); } });

  return { sestav, simuluj, najdiN, generator, simulace };
})();
