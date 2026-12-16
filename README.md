# Metodologický checklist

Webová verze listu „Metodologický checklist“ ve dvou verzích: kvantitativní a kvalitativní výzkum.
List se vyplňuje v prohlížeči a tiskne na A4 (dvě strany na verzi). Vyplněný list se posílá odkazem.

Vše, co student vyplní, je uložené v odkazu za znakem `#` a v úložišti jeho prohlížeče. Část odkazu za `#`
prohlížeč na server neposílá a stránka nic neodesílá.

Autor listu: Mgr. Martin Máčel.

## Soubory

- `index.html`, `style.css`, `app.js`: stránka, vyplňování, odkaz a tisk.
- `list_data.js`: rozvržení a texty listu, generované z předlohy listu v PowerPointu. Ručně se needituje.
- `dag.js`: vykreslení DAGu z kódu DAGitty do plochy na listu.
- `dagitty/`: editor DAGitty 3.1 beze změn (podrobnosti v `dagitty/ZDROJ.txt`).

Odkaz `?verze=kvanti` nebo `?verze=kvali` otevře rovnou danou verzi listu.

## DAGitty

DAG se kreslí v editoru DAGitty 3.1 (Johannes Textor, Benito van der Zander), https://github.com/jtextor/dagitty,
licence GNU GPL verze 2 nebo pozdější.

Textor, J., van der Zander, B., Gilthorpe, M. S., Liśkiewicz, M., & Ellison, G. T. H. (2016). Robust causal inference
using directed acyclic graphs: The R package ‘dagitty’. *International Journal of Epidemiology, 45*(6), 1887–1894.
https://doi.org/10.1093/ije/dyw341

## Licence

GNU General Public License verze 2 nebo pozdější, plné znění v souboru `LICENSE`.
