# Metodologický checklist

Webová verze listu „Metodologický checklist“ ve dvou verzích: kvantitativní a kvalitativní výzkum.
List je protokol výzkumu ve třech verzích (kvantitativní, kvalitativní, přehledová práce). Oddíly jdou v pořadí, jak výzkum probíhá, a u každého jsou body „Co si rozmyslet“. Tlačítko Zkontrolovat list upozorní na vyplněné nebo zaškrtnuté věci, které mohou být později problém. List se vytiskne na tolik stran A4, kolik obsah potřebuje, za ním přílohy.

Vše vyplněné je uložené v odkazu za znakem `#`, v úložišti prohlížeče a v souboru, který si lze uložit.
Část odkazu za `#` prohlížeč na server neposílá a stránka nic neodesílá. Cookies stránka nepoužívá; do úložiště
prohlížeče ukládá až po potvrzení oznámení v úvodním okně a vše smaže „Smazat data z tohoto prohlížeče“ (nabídka Soubor a odkazy). Jediná výjimka je tlačítko „Načíst citaci z DOI“
u měřicích nástrojů: pošle zadané DOI na api.crossref.org.

Autor listu: Mgr. Martin Máčel.

## Co stránka umí

- Dva režimy: režim s průvodcem ukazuje list po částech s krátkým vysvětlením, klasický režim celý list najednou.
  Volí se v úvodním upozornění a přepínají nahoře v liště.
- Komentáře k polím a bodům checklistu (vedoucí i autor/ka listu), odpovědi, návrhy nového znění, vyřešení.
  Komentáře jsou součástí odkazu. Když přijde odkaz ke stejnému listu, stránka nabídne sloučení komentářů
  a ukáže, co se od poslední návštěvy změnilo.
- Čas poslední změny listu v liště. Při slučování stránka ukáže čas obou verzí a označí novější.
- Odkaz na všechny vyplněné verze listu najednou (Soubor a odkazy → Zkopírovat odkaz na všechny vyplněné verze), například pro ukázku
  vyplněného listu. Když člověk otevře odkaz k jinému listu, než má rozpracovaný v prohlížeči, jeho koncept
  zůstane uložený a stránka ho na to upozorní.
- DAG v editoru DAGitty a sady proměnných ke kontrole podle DAGu.
- Kalkulačka síly testu (t-testy, korelace, regrese, ANOVA, chí-kvadrát), výsledky stejné jako balíček pwr pro R.
- Scénář rozhovoru s upozorněním na uzavřené, návodné a dvojité otázky (kvalitativní verze).
- Tematická mapa, která se kreslí myší: klik do plochy přidá pojem, klik na dva pojmy je spojí. Pojmy i spojení
  mají barvu, spojení čáru, šipku nebo oboustrannou šipku a popis (kvalitativní verze).
- Odhad časové náročnosti od rešerše po připomínky vedoucích; rozhovory, přepis a analýzu dopočítá z počtu
  a délky rozhovorů (kvalitativní verze).
- Harmonogram jako Ganttův diagram s termínem odevzdání, plánování dopředu i zpětně od termínu (všechny verze).
- Koncept předregistrace s otázkami AsPredicted 2.00 a měřicí nástroje s citací z DOI (kvantitativní verze).
- Simulace síly testu z DAGu (kvantitativní verze): u každé šipky standardizované β, u měřených proměnných reliabilita.
  Stránka podle DAGu simuluje data, počítá v nich lineární regresi, hledá N pro požadovanou sílu a ukáže zkreslení
  odhadu proti skutečnému celkovému vlivu. Ověřeno proti simulaci v R (lm) a proti pwr.

## Soubory

- `index.html`, `style.css`: stránka.
- `app.js`: stav listu, odkaz, ukládání a slučování. `formular.js`: webový formulář. `tisk.js`: tisková podoba.
  `komentare.js`: komentáře. `nastroje.js`: nástroje. `power.js`: výpočty síly testu. `dag.js`: kreslení DAGu.
  `mapa.js`: tematická mapa. `harmonogram.js`: odhad časové náročnosti a Ganttův diagram. `simulace.js`: simulace
  síly testu z DAGu. `pruvodce.js`: režim s průvodcem.
- `list_data.js`: oddíly, pole a body listu, generované skriptem `obsah_protokolu.py` (mimo tento repozitář). Ručně se needituje.
- `kontrola.js`: kontrola listu (tlačítko Zkontrolovat list).
- `dagitty/`: editor DAGitty 3.1 beze změn (podrobnosti v `dagitty/ZDROJ.txt`).

Odkaz `?verze=kvanti`, `?verze=kvali` nebo `?verze=prehled` otevře rovnou danou verzi listu. Odkaz `?ukazka` otevře ukázku vyplněného
listu v obou verzích (smyšlené studentky Bára a Tereza); obsah je v `ukazka.txt`.

## Zdroje

DAG se kreslí v editoru DAGitty 3.1 (Johannes Textor, Benito van der Zander), https://github.com/jtextor/dagitty,
licence GNU GPL verze 2 nebo pozdější.

Textor, J., van der Zander, B., Gilthorpe, M. S., Liśkiewicz, M., & Ellison, G. T. H. (2016). Robust causal inference
using directed acyclic graphs: The R package ‘dagitty’. *International Journal of Epidemiology, 45*(6), 1887–1894.
https://doi.org/10.1093/ije/dyw341

Champely, S. (2020). *pwr: Basic functions for power analysis* (R package version 1.3-0).
https://doi.org/10.32614/CRAN.package.pwr

Cohen, J. (1988). *Statistical power analysis for the behavioral sciences* (2nd ed.). Lawrence Erlbaum Associates.

Coolican, H. (2024). *Research methods and statistics in psychology* (8th ed.). Routledge. Doba přepisu rozhovoru: s. 340.

## Licence

GNU General Public License verze 2 nebo pozdější, plné znění v souboru `LICENSE`.
