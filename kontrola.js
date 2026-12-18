/* Kontrola listu (od verze 29): tlačítko „Zkontrolovat list“ v liště a pod posledním oddílem. Hlásí jen kombinace
   toho, co je vyplněné nebo zaškrtnuté, které mohou být později problém (prázdná pole nehlásí, kromě pravidel podle
   Stavu). Výsledek je v okně nástrojů: co kontrola na listu viděla, proč na tom záleží a co s tím; „Ukázat na listu“
   a „Přidat do Kde si nejsem jistý/á“. Nic neukládá a netiskne se. Pravidla vycházejí z častých výtek v posudcích
   závěrečných prací (VO_skripty/VO_checklist_navrh_vytky.md), na stránce se to ale neříká (MM 2026-12-18). */
'use strict';
window.Kontrola = (function () {
  const { D, h } = CL;
  const NEJISTY = 'uwawn';                         // pole „Kde si nejsem jistý/á“ (všechny verze)
  const dagInfo = {};

  // ---------- čtení listu ----------
  const st = (v) => CL.stav[v];
  const txt = (v, id) => (st(v).t[id] || '').trim();
  const ma = (v, id) => st(v).c.has(id);
  const role = (v, jmeno) => (D.role[v] || {})[jmeno];
  const cislo = (v, id) => {
    const m = txt(v, id).replace(/\s/g, '').replace(',', '.').match(/\d+(\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  };
  const radky = (v, id) => txt(v, id).split('\n').map((x) => x.trim()).filter(Boolean);
  const STAV = { sber: 'jlxr3', analyza: 'ni6v0', psani: 'z6bft' };
  const poPlanu = (v) => ma(v, STAV.sber) || ma(v, STAV.analyza) || ma(v, STAV.psani);
  const nebody = (v, ids) => ids.filter((id) => CL.prvky[v].has(id) && !ma(v, id)).map((id) => CL.prvky[v].get(id).text);
  const cz = (x, des = 2) => x.toFixed(des).replace('.', ',');

  // ---------- pravidla ----------
  // každé vrátí null, nebo { nadpis, videl, proc, co, kotva }
  const PRAVIDLA = {
    q: [
      function vzorekProtiSile(v) {
        const an = cislo(v, role(v, 'analyzovano'));
        if (!(an > 0)) return null;
        const p = st(v).p;
        const plan = p && p.vysledek ? p.vysledek.nTotal : cislo(v, '8zhyt');
        if (!(plan > 0) || an >= plan) return null;
        let sila = '';
        if (p && p.vysledek) {
          const naSkupinu = p.test === 't2' ? Math.floor(an / 2) : p.test === 'anova' ? Math.floor(an / Number(p.k)) : an;
          const pw = Power.power({ ...p, n: naSkupinu });
          if (Number.isFinite(pw)) sila = ` Při stejném očekávaném efektu má test sílu asi ${cz(pw)} místo ${cz(Number(String(p.power).replace(',', '.')))}.`;
        }
        return { nadpis: 'Analyzovaný vzorek je menší, než počítal plán', kotva: role(v, 'analyzovano'),
          videl: `Analyzujete n = ${an}, ${p && p.vysledek ? 'výpočet síly testu' : 'plán'} počítal s N = ${plan}.${sila}`,
          proc: 'Nevýznamný výsledek pak může znamenat jen to, že vzorek nestačil.',
          co: 'Uveďte to v limitech a ve výkladu nevýznamného výsledku. Pokud sběr ještě běží, zvažte jeho prodloužení.' };
      },
      function nejmensiSkupina(v) {
        const p = st(v).p, nm = cislo(v, role(v, 'nejmensi'));
        if (!(nm > 0) || !p || !p.vysledek || !['t2', 'anova'].includes(p.test) || nm >= p.vysledek.n) return null;
        return { nadpis: 'V nejmenší skupině je méně lidí, než počítal výpočet síly testu', kotva: role(v, 'nejmensi'),
          videl: `Nejmenší skupina má n = ${nm}, výpočet počítal s ${p.vysledek.n} v každé skupině.`,
          proc: 'Srovnání s malou skupinou má nízkou sílu a odhad v ní je nepřesný.',
          co: 'Zvažte sloučení skupin, nebo nejmenší skupinu popište jen popisnou statistikou a napište to v limitech.' };
      },
      function pocetySedi(v) {
        const z = cislo(v, role(v, 'zacalo')), vy = cislo(v, role(v, 'vyrazeno')), an = cislo(v, role(v, 'analyzovano'));
        if (![z, vy, an].every(Number.isFinite) || z - vy === an) return null;
        return { nadpis: 'Počty v záznamu sběru na sebe nenavazují', kotva: role(v, 'zacalo'),
          videl: `Začalo ${z}, vyřazeno ${vy}, to je ${z - vy}. Analyzujete ale ${an}.`,
          proc: 'Čtenář práce si čísla sečte a nesoulad vypadá jako chyba v datech.',
          co: 'Doplňte, kde se rozdíl ztratil (například chybějící hodnoty v jedné proměnné), a čísla v práci uveďte tak, aby navazovala.' };
      },
      function vyrazeni(v) {
        const z = cislo(v, role(v, 'zacalo')), vy = cislo(v, role(v, 'vyrazeno'));
        if (!(z > 0) || !(vy / z > 0.2)) return null;
        return { nadpis: 'Vyřadil/a jste víc než pětinu participantů', kotva: role(v, 'vyrazeno'),
          videl: `Vyřazeno ${vy} z ${z} (${cz(100 * vy / z, 0)} %).`,
          proc: 'Když se vyřazení participanti liší od ostatních, analyzovaný vzorek už nemusí odpovídat tomu, koho jste chtěl/a zkoumat.',
          co: 'V práci uveďte důvody vyřazení po jednotlivých krocích a srovnejte vyřazené s ostatními (věk, pohlaví, skóre, které máte).' };
      },
      function kauzalniPrurezovy(v) {
        const kauzalni = ma(v, '5a460') || /\b(vliv|ovlivň|způsob[uí]|dopad|účin)/i.test(txt(v, 'p8kn5'));
        if (!kauzalni || !ma(v, 'svusz') || ma(v, 'mbq2m')) return null;
        const dag = !!st(v).g, kontrola = !!txt(v, '09muw');
        if (dag && kontrola) return null;
        return { nadpis: 'Ptáte se na vliv, design je průřezový', kotva: dag ? '09muw' : 'whs83',
          videl: (ma(v, '5a460') ? 'Typ otázky je kauzální a design průřezový' : 'Hlavní otázka mluví o vlivu nebo dopadu a design je průřezový') +
            (dag ? '; pole „kontroluji (podle DAG)“ je prázdné.' : '; DAG na listu není.'),
          proc: 'Z dat sebraných v jednom čase jde o vlivu mluvit jen za předpokladů: DAG je úplný, zavádějící proměnné jste změřil/a ' +
            'a kontrolujete a vztah nejde opačným směrem.',
          co: 'Nakreslete DAG a vyplňte, co podle něj kontrolujete, nebo otázku přeformulujte na souvislost. V diskusi napište, ' +
            'na jakých předpokladech výklad o vlivu stojí.' };
      },
      function kolikSezenu(v) {
        if (!ma(v, 'ray0r') || ma(v, 'wq4z2')) return null;
        return { nadpis: 'Počet participantů určuje jen to, kolik jich seženete', kotva: 'ray0r',
          videl: 'U „Proč tolik“ je zaškrtnuté jen „kolik seženu“.',
          proc: 'Bez výpočtu nevíte, jestli takový vzorek může očekávaný efekt vůbec zachytit.',
          co: 'V kalkulačce síly testu zjistěte, jakou sílu test při tomto počtu má, a uveďte to v metodě.' };
      },
      function skupinyBezKontroly(v) {
        const existujici = ma(v, 'qze4h') || ma(v, role(v, 'skupiny-existujici'));
        if (!existujici || txt(v, '09muw') || txt(v, role(v, 'skupiny-lisi'))) return null;
        return { nadpis: 'Srovnáváte skupiny, které nevznikly náhodně', kotva: role(v, 'skupiny-lisi'),
          videl: 'Design je kvaziexperiment nebo srovnáváte existující skupiny. Pole „kontroluji“ i „v čem dalším se skupiny mohou lišit“ jsou prázdná.',
          proc: 'Existující skupiny se obvykle liší i v dalších věcech (věk, vzdělání, zkušenost) a rozdíl pak nejde přičíst jen tomu, co zkoumáte.',
          co: 'Napište, v čem dalším se skupiny mohou lišit, a rozhodněte, co z toho změříte a budete kontrolovat.' };
      },
      function predPoBezKontrolni(v) {
        if (!ma(v, role(v, 'pred-po')) || ma(v, role(v, 'kontrolni'))) return null;
        return { nadpis: 'Měříte před a po bez kontrolní skupiny', kotva: role(v, 'kontrolni'),
          videl: 'Je zaškrtnuté „měřím před a po“, kontrolní skupina ne.',
          proc: 'Změna mezi měřeními může vzniknout i bez zásahu: opakováním testu, časem nebo návratem k průměru.',
          co: 'Přidejte kontrolní skupinu, nebo v limitech napište, co jiného mohlo změnu způsobit.' };
      },
      function dagVarovani(v) {
        const info = dagInfo[v];
        if (!info || !(info.varovani || []).length) return null;
        return { nadpis: 'DAG: kontrola některé proměnné může výsledek zkreslit', kotva: 'whs83',
          videl: info.varovani.join(' '),
          proc: 'Kontrola mediátoru skryje část efektu, kontrola collideru vytvoří vztah, který mezi proměnnými není.',
          co: 'Projděte sady ke kontrole, které stránka ukazuje pod DAGem, a upravte pole „kontroluji“.' };
      },
      (v) => etickaKomise(v, 'kvai8', 'uszn2'),
      (v) => predSberem(v, ['ht57u', 'srn5c', 'suy8u', 'tyfis', 'wauns', 'yabxz', '79kj1']),
      function prekladBezReliability(v) {
        const m = st(v).m;
        const bez = ((m && m.n) || []).filter((x) => (x.verze || '').trim() && !(x.rel || '').trim());
        if (!bez.length) return null;
        return { nadpis: 'Upravený nebo přeložený nástroj bez reliability', kotva: 'axcqp',
          videl: `V Měřicích nástrojích má vyplněné úpravy nebo překlad a prázdnou reliabilitu: ${bez.map((x) => x.nazev || x.konstrukt || 'nástroj bez názvu').join(', ')}.`,
          proc: 'U upravené nebo přeložené verze neplatí reliabilita a validita původního nástroje.',
          co: 'Spočítejte reliabilitu na svých datech a uveďte, co jste na nástroji změnil/a.' };
      },
      function prevzataData(v) {
        if (!ma(v, role(v, 'data-prevzata')) || ma(v, role(v, 'bod-prevzata'))) return null;
        return { nadpis: 'Pracujete s daty, která jste nesbíral/a', kotva: role(v, 'data-prevzata'),
          videl: 'Je zaškrtnuté „převzatá data“.',
          proc: 'Čtenář musí vědět, jak data vznikla, kdo je sbíral a co z práce je vaše.',
          co: 'V metodě popište původ dat, podmínky použití a co přesně jste s daty dělal/a vy.' };
      },
      function hypotezyBezTestu(v) {
        const hyp = txt(v, 't2hu2'), an = txt(v, 'k8u8u');
        if (!hyp || !an) return null;
        const hs = [...new Set((hyp.match(/^\s*H\d+/gm) || []).map((x) => x.trim()))];
        if (hs.length < 2) return null;
        const vAnalyze = new Set(an.match(/H\d+/g) || []);
        let videl;
        if (vAnalyze.size) {
          const chybi = hs.filter((x) => !vAnalyze.has(x));
          if (!chybi.length) return null;
          videl = `Hypotézy jsou ${hs.join(', ')}; v plánu analýzy chybí ${chybi.join(', ')}.`;
        } else {
          const n = radky(v, 'k8u8u').length;
          if (n >= hs.length) return null;
          videl = `Hypotézy jsou ${hs.join(', ')}; plán analýzy má ${n === 1 ? '1 řádek' : `${n} řádky`} a neuvádí, ke které hypotéze patří.`;
        }
        return { nadpis: 'Některá hypotéza nemá v plánu analýzy test', kotva: 'k8u8u', videl,
          proc: 'Na každou hypotézu musíte v práci odpovědět, a to testem, který ověřuje právě ji.',
          co: 'Ke každé hypotéze napište test nebo model a proměnné, které do něj vstupují. Když jeden model ověřuje víc hypotéz, napište u něj, které.' };
      },
    ],
    k: [
      function postupProtiDesignu(v) {
        if (!(ma(v, 'be823') || ma(v, 'v4uo5')) || !ma(v, 'm4jg7')) return null;
        return { nadpis: 'Design počítá s kódy z dat, kódy máte deduktivní', kotva: 'm4jg7',
          videl: `Design je ${ma(v, 'be823') ? 'IPA' : 'zakotvená teorie'} a kódy deduktivní.`,
          proc: 'Tyto designy staví na kódech, které vzniknou z výpovědí. Kódy stanovené předem k nim nesedí.',
          co: 'Změňte postup kódování, nebo design.' };
      },
      function bezZdrojePostupu(v) {
        const designy = ['nwoxw', 'p0mns', 'be823', 'v4uo5', '72ao1', 'ayeim', '231c2', 'pins5'];
        if (!designy.some((id) => ma(v, id)) || txt(v, 'q2y6p')) return null;
        return { nadpis: 'Chybí zavedený postup analýzy', kotva: 'q2y6p',
          videl: 'Design je zaškrtnutý, pole „který zavedený postup použiji (zdroj)“ je prázdné.',
          proc: 'Bez popsaného postupu nejde posoudit, jestli jste ho dodržel/a.',
          co: 'Napište, podle kterého popsaného postupu analyzujete (autor, rok), a v metodě jeho kroky.' };
      },
      function auditniStopa(v) {
        const kvalita = ['0ilyj', 'i0wva', '5pklj', 'd93de', 'gcl9p', 'faiwd', 'lrasa', 'mpbjh'];
        if (!kvalita.some((id) => ma(v, id)) || ma(v, 'nwck8')) return null;
        return { nadpis: 'Chybí auditní stopa', kotva: 'nwck8',
          videl: 'V Zajištění kvality není zaškrtnutá auditní stopa.',
          proc: 'Bez ní čtenář nevidí, jak jste se od přepisů dostal/a ke kódům a tématům.',
          co: 'Do přílohy dejte ukázku: úryvek přepisu, jeho kódy a téma, do kterého patří.' };
      },
      function zaznamRozhovoru(v) {
        if (!ma(v, 'kf7vl')) return null;
        const nahravka = ma(v, 'icx8n') || ma(v, 'tncye');
        if (nahravka && ma(v, 'hyujh')) return null;
        return { nadpis: 'Rozhovory bez nahrávky nebo doslovného přepisu', kotva: 'hyujh',
          videl: `Data jsou rozhovory, ale ${!nahravka ? 'není zaškrtnuté audio ani video' : 'není zaškrtnutý doslovný přepis'}.`,
          proc: 'Bez nahrávky a doslovného přepisu nejde přesně citovat ani ukázat cestu k tématům.',
          co: 'Rozhovory nahrávejte (se souhlasem) a přepisujte doslovně.' };
      },
      function vztahKTematu(v) {
        if (!poPlanu(v) || txt(v, '0fnn4')) return null;
        return { nadpis: 'Chybí váš vztah k tématu', kotva: '0fnn4',
          videl: 'Stav je sběr nebo dál a pole „Můj vztah k tématu“ je prázdné.',
          proc: 'Váš vztah k tématu ovlivňuje, na co se v rozhovoru ptáte a co v datech vidíte.',
          co: 'Doplňte ho a v metodě popište, jak mohl ovlivnit rozhovory a výklad.' };
      },
      function navodnyScenar(v) {
        const s = st(v).s;
        const zle = ((s && s.o) || []).map((x, i) => [i + 1, Nastroje.kontrolaOtazky(x.q || '')]).filter(([, w]) => w.length);
        if (!zle.length) return null;
        return { nadpis: 'Některé otázky scénáře mohou být návodné, uzavřené nebo dvojité', kotva: 'kf7vl',
          videl: `Nástroj Scénář rozhovoru označil otázky č. ${zle.map(([i]) => i).join(', ')}.`,
          proc: 'Taková otázka napoví odpověď nebo ji zúží. Odpovědi pak víc ukazují otázku než to, co participanti prožívají.',
          co: 'Otevřete Scénář rozhovoru a otázky přeformulujte.' };
      },
      function temataJakoOtazky(v) {
        const s = st(v).s;
        const otazky = ((s && s.o) || []).map((x) => x.q || '').filter(Boolean);
        const tm = st(v).tm;
        const temata = [...radky(v, 'pg6lv'), ...((tm && tm.u) || []).map((p) => p.n || '')].filter(Boolean);
        if (!otazky.length || !temata.length) return null;
        const kmeny = (t) => [...new Set(t.toLowerCase().split(/[^a-záčďéěíňóřšťúůýž]+/).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)))];
        const shody = [];
        for (const tema of temata) {
          const kt = kmeny(tema);
          if (kt.length < 2) continue;
          const o = otazky.find((q) => { const kq = new Set(kmeny(q)); return kt.filter((k) => kq.has(k)).length / kt.length >= 2 / 3; });
          if (o) shody.push(`„${tema}“ ~ „${o}“`);
        }
        if (!shody.length) return null;
        return { nadpis: 'Téma se skoro shoduje s otázkou ze scénáře', kotva: 'pg6lv',
          videl: shody.slice(0, 3).join('; ') + (shody.length > 3 ? ' …' : ''),
          proc: 'Téma, které opakuje otázku, jen shrnuje odpovědi na ni. Neukáže, co výpovědi spojuje.',
          co: 'Hledejte, co se v odpovědích objevuje napříč otázkami. Pokud je shoda náhodná, upozornění přeskočte.' };
      },
      function kolikSezenuK(v) {
        if (!ma(v, 'ray0r') || ma(v, 'sro6i') || ma(v, '51wvr')) return null;
        return { nadpis: 'Počet participantů určuje jen to, kolik jich seženete', kotva: 'ray0r',
          videl: 'U „Proč tolik“ je zaškrtnuté jen „kolik seženu“.',
          proc: 'Čtenář potřebuje vědět, proč počet stačí na zvolený design.',
          co: 'Zdůvodněte počet designem nebo saturací a popište, podle čeho saturaci poznáte.' };
      },
      function dvojiRole(v) {
        const kdo = `${txt(v, 'pf5mf')} ${txt(v, 'm95rn')}`;
        if (!/(klient|koleg|spolužá|znám[éíý]|kamarád|pracovišt|moj[eií] (škol|firm|organizac))/i.test(kdo) || ma(v, 'cuiim')) return null;
        return { nadpis: 'Zkoumáte lidi, které znáte nebo kterým pomáháte', kotva: 'pf5mf',
          videl: 'V poli „kdo přesně“ nebo „kde a jak je oslovím“ jsou klienti, kolegové, spolužáci, známí nebo vaše pracoviště.',
          proc: 'Dvojí role ovlivní, co vám participanti řeknou, a může je dostat do nepříjemné situace.',
          co: 'Ošetřete dvojí roli (kdo oslovuje, kdo vede rozhovor) a popište ji v metodě.' };
      },
      function kvantitativniOtazka(v) {
        if (!/\b(vliv|rozdíl|souvis|závis|liší|ovlivň)/i.test(txt(v, 'p8kn5'))) return null;
        return { nadpis: 'Otázka zní jako otázka pro kvantitativní výzkum', kotva: 'p8kn5',
          videl: 'Hlavní otázka mluví o vlivu, rozdílu nebo souvislosti.',
          proc: 'Na rozdíl nebo souvislost odpovídá měření na větším vzorku. Kvalitativní výzkum popisuje, jak lidé něco prožívají a chápou.',
          co: 'Ověřte, jestli se ptáte „Jak“ nebo „Co“. Pokud je slovo v otázce jen náhodou, upozornění přeskočte.' };
      },
      (v) => etickaKomise(v, 'iig13', 'pf5mf'),
      (v) => predSberem(v, ['unuap', 'k5j5c', 'pkwwq', 'ueogg']),
    ],
    p: [
      function databaze(v) {
        const db = ['PsycINFO', 'Web of Science', 'Scopus', 'PubMed'].some((x) => ma(v, role(v, `db-${x}`))) || txt(v, role(v, 'db-jina'));
        const gs = ma(v, role(v, 'db-Google Scholar'));
        if (db || (!gs && !txt(v, role(v, 'vyraz')))) return null;
        return { nadpis: gs ? 'Hledáte jen v Google Scholar' : 'Chybí databáze', kotva: role(v, 'db-PsycINFO'),
          videl: gs ? 'Z databází je zaškrtnutý jen Google Scholar.' : 'Vyhledávací výraz je vyplněný, databáze ne.',
          proc: 'Google Scholar řadí výsledky podle algoritmu, který není veřejný, a hledání v něm nejde zopakovat.',
          co: 'Přidejte aspoň jednu odbornou databázi (PsycINFO, Web of Science, Scopus, PubMed).' };
      },
      function pocty(v) {
        const n = ['nalezeno', 'bez-duplicit', 'plne-texty', 'zarazeno'].map((x) => cislo(v, role(v, x)));
        const vyplnene = n.filter(Number.isFinite);
        if (vyplnene.length < 2) return null;
        if (vyplnene.every((x, i) => i === 0 || x <= vyplnene[i - 1])) return null;
        return { nadpis: 'Počty ve výběru studií nenavazují', kotva: role(v, 'nalezeno'),
          videl: `Nalezeno ${Number.isFinite(n[0]) ? n[0] : '–'}, bez duplicit ${Number.isFinite(n[1]) ? n[1] : '–'}, plné texty ${Number.isFinite(n[2]) ? n[2] : '–'}, zařazeno ${Number.isFinite(n[3]) ? n[3] : '–'}.`,
          proc: 'Každý krok výběru studie jen ubírá, další číslo proto nemůže být větší než předchozí.',
          co: 'Zkontrolujte počty a zapište, kolik studií jste v každém kroku vyřadil/a.' };
      },
      function vybiraSam(v) {
        const typ = ['systematický', 'scoping', 'metaanalýza'].find((x) => ma(v, role(v, `typ-${x}`)));
        if (!typ || !ma(v, role(v, 'vybira-sam')) || ma(v, role(v, 'vybira-dva'))) return null;
        return { nadpis: 'Studie vybíráte sám/sama', kotva: role(v, 'vybira-sam'),
          videl: `Typ přehledu je ${typ}, studie vybírá jen jeden člověk.`,
          proc: 'U systematických přehledů se počítá s tím, že výběr dělají dva lidé nezávisle. Jeden člověk snáz studii přehlédne nebo omylem vyřadí.',
          co: 'Domluvte se s vedoucími, jestli část výběru nezkontroluje druhý člověk. Pokud ne, napište to v limitech.' };
      },
      function kvalitaStudii(v) {
        if (!ma(v, role(v, 'typ-systematický')) && !ma(v, role(v, 'typ-metaanalýza'))) return null;
        if (txt(v, role(v, 'kvalita'))) return null;
        return { nadpis: 'Systematický přehled bez hodnocení kvality studií', kotva: role(v, 'kvalita'),
          videl: 'Typ je systematický přehled nebo metaanalýza a pole „Čím hodnotím kvalitu studií“ je prázdné.',
          proc: 'Bez hodnocení kvality mají slabé a silné studie ve výkladu stejnou váhu.',
          co: 'Vyberte nástroj nebo kritéria hodnocení kvality a napište, jak s výsledkem naložíte.' };
      },
      function reserseBezVyrazu(v) {
        if (txt(v, role(v, 'vyraz')) || !(poPlanu(v) || ma(v, role(v, 'typ-narativní')) && txt(v, 'p8kn5'))) return null;
        return { nadpis: 'Chybí vyhledávací výraz', kotva: role(v, 'vyraz'),
          videl: poPlanu(v) ? 'Stav je dál než plán a vyhledávací výraz je prázdný.' : 'Typ je narativní přehled a vyhledávací výraz je prázdný.',
          proc: 'I narativní přehled musí popsat, kde a jak se hledalo, jinak nejde posoudit, co mohl minout.',
          co: 'Zapište přesné znění vyhledávání, databáze a datum.' };
      },
    ],
  };

  function etickaKomise(v, idPolicka, idKdo) {
    if (ma(v, idPolicka) || !/(dět[ií]|žá(k|c)|nezletil|pacient|klient|hospitaliz|diagnó)/i.test(txt(v, idKdo))) return null;
    return { nadpis: 'Nezletilí nebo klinická skupina bez souhlasu etické komise', kotva: idPolicka,
      videl: 'V poli „kdo přesně“ jsou děti, žáci, nezletilí, pacienti nebo klienti a „potřebuji souhlas etické komise“ není zaškrtnuté.',
      proc: 'U těchto skupin bývá souhlas etické komise nutný a bez něj se sběr nesmí začít.',
      co: 'Ověřte s vedoucími, jestli souhlas etické komise nepotřebujete.' };
  }

  function predSberem(v, ids) {
    if (!poPlanu(v)) return null;
    const chybi = nebody(v, ids);
    if (!chybi.length) return null;
    return { nadpis: 'Body, které patří před sběr dat, nejsou zaškrtnuté', kotva: ids.find((id) => !ma(v, id)),
      videl: 'Stav je sběr nebo dál. Nezaškrtnuté: ' + chybi.map((x) => `„${x}“`).join(' '),
      proc: 'Tyto věci se po začátku sběru už nedají dohnat, nebo jen s potížemi.',
      co: 'Pokud je máte vyřešené, zaškrtněte je. Pokud ne, proberte je s vedoucími co nejdřív.' };
  }

  // ---------- okno s výsledkem ----------
  function ukazNaListu(v, id) {
    Nastroje.zavri();
    if (document.documentElement.classList.contains('nahled')) Tisk.nahled(false);
    if (window.Pruvodce && Pruvodce.zapnuto) Pruvodce.nastav(false);
    const k = Formular.kotva(v, id);
    if (!k) return;
    k.scrollIntoView({ behavior: 'smooth', block: 'center' });
    k.classList.add('zvyrazneno');
    setTimeout(() => k.classList.remove('zvyrazneno'), 2600);
    const f = k.querySelector('input, textarea') || (k.matches('input, textarea') ? k : null);
    if (f) f.focus({ preventScroll: true });
  }

  function pridejDoNejistych(v, text, tl) {
    const stare = CL.stav[v].t[NEJISTY] || '';
    if (stare.includes(text)) { tl.textContent = 'Už je v poli'; return; }
    CL.nastavText(v, NEJISTY, [stare.trimEnd(), text].filter(Boolean).join('\n'));
    tl.textContent = 'Přidáno';
    tl.disabled = true;
  }

  function spust(v = CL.aktivni) {
    const pravidla = PRAVIDLA[v] || [];
    const nalezy = pravidla.map((fn) => { try { return fn(v); } catch (e) { console.warn('Kontrola:', e); return null; } }).filter(Boolean);
    const box = h('div', { class: 'kontrola' });
    const tvar = (n) => (n === 1 ? '1 upozornění' : `${n} upozornění`);
    h('p', { class: 'kontrola-souhrn', text: nalezy.length ? `Kontrola našla ${tvar(nalezy.length)}.` :
      'Kontrola nic nenašla.' }, box);
    for (const x of nalezy) {
      const k = h('section', { class: 'upozorneni' }, box);
      const hl = h('h3', {}, k);
      h('span', { class: 'vlajka', 'aria-hidden': 'true', text: '⚑' }, hl);
      h('span', { text: x.nadpis }, hl);
      h('p', { text: x.videl }, k);
      h('p', { text: x.proc }, k);
      h('p', { class: 'kontrola-co', text: x.co }, k);
      const tl = h('div', { class: 'kontrola-tlacitka' }, k);
      if (x.kotva && Formular.kotva(v, x.kotva)) {
        const b = h('button', { type: 'button', class: 'male', text: 'Ukázat na listu' }, tl);
        b.addEventListener('click', () => ukazNaListu(v, x.kotva));
      }
      if (CL.prvky[v].has(NEJISTY)) {
        const b = h('button', { type: 'button', class: 'male', text: 'Přidat do „Kde si nejsem jistý/á“' }, tl);
        b.addEventListener('click', () => pridejDoNejistych(v, x.nadpis, b));
      }
    }
    h('p', { class: 'poznamka', text: `Kontrola umí najít ${pravidla.length} častých problémů z toho, co je na listu vyplněné ` +
      'nebo zaškrtnuté. Prázdná pole nehlásí. Ostatní body „Co si rozmyslet“ projděte sami.' }, box);
    Nastroje.otevri('Kontrola listu', box);
  }

  CL.modul({
    init() {
      document.getElementById('zkontrolovat').addEventListener('click', () => spust());
      for (const v of CL.VERZE) {
        const wrap = document.querySelector(`#formular .verze[data-verze="${v}"]`);
        const d = h('div', { class: 'kontrola-dole no-print' }, wrap);
        h('p', { text: 'Kontrola upozorní na vyplněné nebo zaškrtnuté věci, které mohou být později problém.' }, d);
        const b = h('button', { type: 'button', text: 'Zkontrolovat list' }, d);
        b.addEventListener('click', () => spust(v));
      }
      CL.on('dag-analyza', (v, info) => { dagInfo[v] = info; });
    },
  });

  return { spust, PRAVIDLA };
})();
