/* Komentáře k listu: karty ve sloupci vedle formuláře (na úzké obrazovce pod prvkem), odpovědi, vyřešení,
   návrhy nového znění pole a komentáře k celému listu. Komentáře jsou součástí stavu, tedy odkazu a souboru.
   Komentář: {i, a (id prvku nebo '*'), n (jméno), r ('v' vedoucí, 'a' autor/ka listu), t, u (minuty od 1970),
   x (text), s (navržené znění, volitelně), z (0 otevřený, 1 vyřešený, 2 návrh přijat, 3 návrh odmítnut), o (odpovědi)}. */
'use strict';
window.Komentare = (function () {
  const { h } = CL;
  const ROLE = { v: 'vedoucí', a: 'autor/ka listu' };
  const siroky = window.matchMedia('(min-width: 1181px)');
  let ukazatVyresene = CL.lsGet('vyresene') === '1';
  let tisknout = CL.lsGet('tisk-komentaru') !== '0';
  let aktivni = null;
  let rozpracovany = null;                       // {v, a} nový komentář, který se právě píše

  const komentare = (v) => CL.stav[v].k;
  const kotva = (v, a) => (a === '*' ? null : Formular.kotva(v, a));
  const popis = (v, a) => (a === '*' ? 'Celý list' : Formular.popis(v, a) || 'Prvek, který v této verzi listu už není');
  const jeTextove = (v, a) => { const e = CL.prvky[v].get(a); return e && (e.k === 'field' || e.k === 'input'); };

  function zmena(v) {
    CL.zmenil(v, 'k', null);
  }

  // ---------- identita ----------
  function identitaForm(box, hotovo) {
    const ja = CL.mojeIdentita() || { n: '', r: 'a' };
    h('p', { class: 'poznamka', text: 'Pod komentáři bude vaše jméno a role. Uloží se jen v tomto prohlížeči.' }, box);
    const jm = h('input', { type: 'text', placeholder: 'Jméno nebo iniciály', 'aria-label': 'Jméno nebo iniciály' }, box);
    jm.value = ja.n;
    const r1 = h('label', {}, box);
    const rv = h('input', { type: 'radio', name: 'role-' + Math.random(), value: 'v' }, r1);
    r1.appendChild(document.createTextNode('vedoucí'));
    const r2 = h('label', {}, box);
    const ra = h('input', { type: 'radio', name: rv.name, value: 'a' }, r2);
    r2.appendChild(document.createTextNode('autor/ka listu'));
    (ja.r === 'v' ? rv : ra).checked = true;
    const ok = h('button', { type: 'button', class: 'hlavni', text: 'Pokračovat' }, h('div', { class: 'komentar-akce' }, box));
    ok.addEventListener('click', () => {
      if (!jm.value.trim()) { jm.focus(); return; }
      CL.nastavIdentitu(jm.value.trim(), rv.checked ? 'v' : 'a');
      hotovo();
    });
    jm.focus();
  }

  // ---------- karty ----------
  function karta(v, c) {
    const el = h('div', { class: 'komentar' + (c.z ? ' vyreseny' : '') + (aktivni === c.i ? ' aktivni' : ''), 'data-id': c.i });
    const k = h('div', { class: 'komentar-kotva', text: popis(v, c.a), title: 'Ukázat v listu' }, el);
    k.addEventListener('click', () => ukaz(v, c, true));
    hlavicka(el, c);
    h('div', { class: 'komentar-text', text: c.x }, el);
    if (c.s !== undefined && c.s !== null) {
      const n = h('div', { class: 'navrh' }, el);
      h('div', { class: 'navrh-nadpis', text: 'Návrh nového znění' }, n);
      h('div', { class: 'navrh-text', text: c.s || '(prázdné pole)' }, n);
      if (c.z === 2) h('div', { class: 'navrh-stav', text: 'Návrh přijat.' }, n);
      if (c.z === 3) h('div', { class: 'navrh-stav', text: 'Návrh odmítnut.' }, n);
    }
    for (const o of c.o || []) {
      const od = h('div', { class: 'odpoved' }, el);
      hlavicka(od, o);
      h('div', { class: 'komentar-text', text: o.x }, od);
    }
    if (c.z === 1) h('div', { class: 'navrh-stav', text: 'Vyřešeno' }, el);
    const akce = h('div', { class: 'komentar-akce' }, el);
    const tl = (text, fn, hlavni) => { const b = h('button', { type: 'button', class: hlavni ? 'hlavni' : null, text }, akce); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return b; };
    if (c.s !== undefined && c.s !== null && !c.z && jeTextove(v, c.a)) {
      tl('Přijmout návrh', () => {
        CL.nastavText(v, c.a, c.s);
        c.z = 2; c.u = CL.tedMin();
        zmena(v);
      }, true);
      tl('Odmítnout', () => { c.z = 3; c.u = CL.tedMin(); zmena(v); });
    }
    tl('Odpovědět', () => odpovedet(v, c, el, akce));
    if (c.z === 0) tl('Vyřešit', () => { c.z = 1; c.u = CL.tedMin(); zmena(v); });
    else tl('Otevřít znovu', () => { c.z = 0; c.u = CL.tedMin(); zmena(v); });
    const ja = CL.mojeIdentita();
    if (ja && ja.n.toLowerCase() === (c.n || '').toLowerCase()) {
      tl('Smazat', () => {
        if (!confirm('Smazat tento komentář i s odpověďmi?')) return;
        CL.stav[v].k = komentare(v).filter((x) => x.i !== c.i);
        zmena(v);
      });
    }
    el.addEventListener('click', () => ukaz(v, c, false));
    return el;
  }

  function hlavicka(el, c) {
    const hl = h('div', { class: 'komentar-hlava' }, el);
    const kdo = h('span', {}, hl);
    h('b', { text: c.n || 'bez jména' }, kdo);
    h('span', { class: 'role ' + (c.r || ''), text: ROLE[c.r] || '' }, kdo);
    h('span', { text: CL.datum(c.t) }, hl);
  }

  function odpovedet(v, c, el, akce) {
    akce.hidden = true;
    const box = h('div', {}, el);
    const pokracovat = () => {
      box.innerHTML = '';
      const ta = h('textarea', { rows: 2, placeholder: 'Odpověď', 'aria-label': 'Odpověď' }, box);
      const a = h('div', { class: 'komentar-akce' }, box);
      const ok = h('button', { type: 'button', class: 'hlavni', text: 'Odeslat odpověď' }, a);
      const zr = h('button', { type: 'button', text: 'Zrušit' }, a);
      ta.focus();
      ok.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!ta.value.trim()) return;
        const ja = CL.mojeIdentita();
        c.o = c.o || [];
        c.o.push({ i: CL.noveId(6), n: ja.n, r: ja.r, t: CL.tedMin(), x: ta.value.trim() });
        c.u = CL.tedMin();
        zmena(v);
      });
      zr.addEventListener('click', (e) => { e.stopPropagation(); box.remove(); akce.hidden = false; });
    };
    if (!CL.mojeIdentita()) identitaForm(box, pokracovat); else pokracovat();
  }

  function editor(v, a) {
    const el = h('div', { class: 'komentar aktivni' });
    h('div', { class: 'komentar-kotva', text: popis(v, a) }, el);
    const box = h('div', {}, el);
    const pokracovat = () => {
      box.innerHTML = '';
      const ta = h('textarea', { rows: 3, placeholder: 'Komentář', 'aria-label': 'Komentář' }, box);
      let navrh = null;
      if (jeTextove(v, a)) {
        const lab = h('label', {}, box);
        const ch = h('input', { type: 'checkbox' }, lab);
        lab.appendChild(document.createTextNode('Navrhnout nové znění pole'));
        navrh = h('textarea', { rows: 3, 'aria-label': 'Navržené znění', hidden: true }, box);
        ch.addEventListener('change', () => {
          navrh.hidden = !ch.checked;
          if (ch.checked) { navrh.value = CL.stav[v].t[a] || ''; navrh.focus(); }
        });
      }
      const akce = h('div', { class: 'komentar-akce' }, box);
      const ok = h('button', { type: 'button', class: 'hlavni', text: 'Uložit komentář' }, akce);
      const zr = h('button', { type: 'button', text: 'Zrušit' }, akce);
      ta.focus();
      ok.addEventListener('click', () => {
        const maNavrh = navrh && !navrh.hidden;
        if (!ta.value.trim() && !maNavrh) { ta.focus(); return; }
        const ja = CL.mojeIdentita();
        const c = { i: CL.noveId(6), a, n: ja.n, r: ja.r, t: CL.tedMin(), u: CL.tedMin(), x: ta.value.trim(), z: 0, o: [] };
        if (maNavrh) c.s = navrh.value;
        komentare(v).push(c);
        rozpracovany = null;
        aktivni = c.i;
        zmena(v);
      });
      zr.addEventListener('click', () => { rozpracovany = null; vykresli(v); });
    };
    if (!CL.mojeIdentita()) identitaForm(box, pokracovat); else pokracovat();
    return el;
  }

  function novy(v, a) {
    rozpracovany = { v, a };
    aktivni = null;
    vykresli(v);
    const k = kotva(v, a);
    if (k) k.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function ukaz(v, c, posunout) {
    aktivni = c.i;
    document.querySelectorAll('.komentar').forEach((el) => el.classList.toggle('aktivni', el.dataset.id === c.i));
    document.querySelectorAll('.kotva.aktivni-komentar').forEach((el) => el.classList.remove('aktivni-komentar'));
    const k = kotva(v, c.a);
    if (k) {
      k.classList.add('aktivni-komentar');
      if (posunout) k.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    rozmisti();
  }

  // ---------- vykreslení a rozmístění ----------
  function vykresli(v) {
    if (v !== CL.aktivni) return;
    const sloupec = document.getElementById('komentare');
    sloupec.innerHTML = '';
    document.querySelectorAll('#formular .komentare-inline').forEach((el) => el.remove());
    for (const el of Formular.kotvy(v).values()) el.classList.remove('ma-komentar', 'aktivni-komentar');
    const vse = komentare(v).filter((c) => ukazatVyresene || !c.z || c.i === aktivni);
    const karty = vse.map((c) => ({ a: c.a, el: karta(v, c) }));
    if (rozpracovany && rozpracovany.v === v) karty.push({ a: rozpracovany.a, el: editor(v, rozpracovany.a), novy: true });
    for (const c of komentare(v)) if (!c.z) { const k = kotva(v, c.a); if (k) k.classList.add('ma-komentar'); }
    const otevrene = komentare(v).filter((c) => !c.z).length;
    document.getElementById('pocet-komentaru').textContent = otevrene ? String(otevrene) : '';
    document.documentElement.classList.toggle('ma-komentare', karty.length > 0);
    if (siroky.matches) {
      for (const k of karty) { k.el.dataset.kotva = k.a; sloupec.appendChild(k.el); }
      rozmisti();
    } else {
      for (const k of karty) {
        const cil = kotva(v, k.a);
        let misto = cil ? (cil.closest('.pole') || cil.closest('.radek') || cil.closest('.dag-karta') || cil) : null;
        let box;
        if (misto) {
          box = misto.nextElementSibling && misto.nextElementSibling.classList.contains('komentare-inline') ? misto.nextElementSibling : null;
          if (!box) { box = h('div', { class: 'komentare-inline' }); misto.insertAdjacentElement('afterend', box); }
        } else {
          const prvni = document.querySelector(`#formular .verze[data-verze="${v}"] .cast`);
          box = h('div', { class: 'komentare-inline' });
          prvni.insertAdjacentElement('beforebegin', box);
        }
        box.appendChild(k.el);
      }
    }
    const novyEl = karty.find((k) => k.novy);
    if (novyEl) { const ta = novyEl.el.querySelector('textarea, input'); if (ta) ta.focus({ preventScroll: true }); }
  }

  function rozmisti() {
    if (!siroky.matches) return;
    const sloupec = document.getElementById('komentare');
    const form = document.getElementById('formular');
    const v = CL.aktivni;
    const zaklad = form.getBoundingClientRect().top;
    const karty = [];
    for (const el of sloupec.children) {
      const k = kotva(v, el.dataset.kotva);
      // prvek skrytý průvodcem: karta se schová, ostatní se nerozhodí
      const skryty = k && k.offsetParent === null;
      el.style.display = skryty ? 'none' : '';
      if (!skryty) karty.push({ el, y: k ? k.getBoundingClientRect().top - zaklad : 0 });
    }
    karty.sort((a, b) => a.y - b.y);
    // aktivní karta stojí přesně u svého prvku, ostatní se odsunou nahoru a dolů
    let dole = 0;
    for (const k of karty) {
      const top = Math.max(k.y, dole);
      k.el.style.top = top + 'px';
      dole = top + k.el.offsetHeight + 8;
    }
    sloupec.style.height = Math.max(dole, form.offsetHeight) + 'px';
  }

  // ---------- tlačítka „+ komentář“ u prvků ----------
  function tlacitka() {
    for (const v of ['q', 'k']) {
      for (const [id, el] of Formular.kotvy(v)) {
        const b = h('button', { type: 'button', class: 'pridat-komentar', text: '+ komentář',
          'aria-label': `Přidat komentář: ${Formular.popis(v, id)}` });
        el.appendChild(b);
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); novy(v, id); });
      }
    }
  }

  function nabidka() {
    const box = document.getElementById('komentare-nabidka');
    const celk = h('button', { type: 'button', text: 'Přidat komentář k celému listu' }, box);
    celk.addEventListener('click', () => novy(CL.aktivni, '*'));
    const l1 = h('label', {}, box);
    const c1 = h('input', { type: 'checkbox' }, l1);
    l1.appendChild(document.createTextNode('Zobrazit vyřešené'));
    c1.checked = ukazatVyresene;
    c1.addEventListener('change', () => { ukazatVyresene = c1.checked; CL.lsSet('vyresene', c1.checked ? '1' : '0'); vykresli(CL.aktivni); });
    const l2 = h('label', {}, box);
    const c2 = h('input', { type: 'checkbox' }, l2);
    l2.appendChild(document.createTextNode('Tisknout komentáře v příloze'));
    c2.checked = tisknout;
    c2.addEventListener('change', () => { tisknout = c2.checked; CL.lsSet('tisk-komentaru', c2.checked ? '1' : '0'); });
    const jm = h('button', { type: 'button', text: 'Změnit jméno pro komentáře' }, box);
    jm.addEventListener('click', () => {
      const ja = CL.mojeIdentita() || { n: '', r: 'a' };
      const n = prompt('Jméno nebo iniciály pro nové komentáře:', ja.n);
      if (n === null || !n.trim()) return;
      const vedouci = confirm('Píšete komentáře jako vedoucí? (OK = vedoucí, Zrušit = autor/ka listu)');
      CL.nastavIdentitu(n.trim(), vedouci ? 'v' : 'a');
      CL.zprava('Jméno pro komentáře je změněné.');
    });
  }

  function priloha(v) {
    if (!tisknout) return null;
    const vse = komentare(v);
    if (!vse.length) return null;
    const s = h('section');
    h('h2', { text: 'Komentáře' }, s);
    for (const c of vse) {
      const k = h('div', { class: 'komentar-tisk' }, s);
      const stavText = c.z === 1 ? ', vyřešeno' : c.z === 2 ? ', návrh přijat' : c.z === 3 ? ', návrh odmítnut' : '';
      h('div', { class: 'kotva-tisk', text: `${popis(v, c.a)} · ${c.n} (${ROLE[c.r] || ''}), ${CL.datum(c.t)}${stavText}` }, k);
      h('p', { text: c.x }, k);
      if (c.s !== undefined && c.s !== null) h('p', { text: `Návrh nového znění: ${c.s || '(prázdné)'}` }, k);
      for (const o of c.o || []) h('p', { text: `${o.n} (${ROLE[o.r] || ''}), ${CL.datum(o.t)}: ${o.x}` }, k);
    }
    return s;
  }

  CL.modul({
    init() {
      tlacitka();
      nabidka();
      CL.on('nacteno', (v) => { rozpracovany = null; vykresli(v); });
      CL.on('verze', (v) => { rozpracovany = null; vykresli(v); });
      CL.on('zmena', (v, typ) => { if (typ === 'k') vykresli(v); else rozmisti(); });
      siroky.addEventListener('change', () => vykresli(CL.aktivni));
      window.addEventListener('resize', rozmisti);
      if (window.ResizeObserver) new ResizeObserver(() => rozmisti()).observe(document.getElementById('formular'));
      Tisk.priloha(priloha);
    },
  });

  return { novy, vykresli, rozmisti };
})();
