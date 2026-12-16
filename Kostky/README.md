# MiriDice – Kostková hra (v1.6)

Originální multiplayerová kostková hra s animovanými 3D kostkami, low-poly horskou atmosférou a šesti kostkami. Běží v HTML/CSS/JavaScript a na Node.js serveru bez externích závislostí. Čeština, kompaktní desktop i mobil.

## Lokální spuštění

Potřebuješ Node.js 20 nebo novější. V tomto adresáři spusť:

```bash
npm ci
npm start
```

Otevři http://localhost:3000. Pro zkoušku multiplayeru otevři druhé anonymní okno nebo jiný prohlížeč, zadej další přezdívku a připoj se k místnosti. Dvě běžné záložky stejného prohlížeče sdílí identitu, aby obnovení stránky zachovalo připojení.

## Nasazení na Render

Pokud aktualizuješ existující službu z v1.1, ponech její dosavadní název a URL. U existujícího Blueprintu ponech v render.yaml původní jméno služby (six-summits), aby se nevytvářela další služba. Pro nové nasazení je přednastavený název miridice.

1. Rozbal ZIP a nahraj obsah adresáře (včetně package.json, package-lock.json a render.yaml) do kořene nového GitHub repozitáře.
2. V Render vyber **New → Blueprint**, připoj repozitář a potvrď vytvoření služby podle render.yaml.
3. Alternativně vytvoř **New → Web Service** a zvol Node; Build Command `npm ci`, Start Command `npm start`, Health Check Path `/healthz`.
4. Po dokončení nasazení otevři přidělenou adresu `https://<nazev>.onrender.com`. Sdílej ji s hráči. Server automaticky naslouchá na Render PORT a 0.0.0.0.
5. Hra vyžaduje právě jednu instanci serveru (Node.js proces). Herní místnosti jsou v paměti. Při restartu nebo uspání bezplatné služby se ztratí; bezplatný tarif může mít studený start. Databáze ani placené služby nejsou nutné. Pro trvalé uložení a horizontální škálování je potřeba doplnit sdílené úložiště.

## Hra

- 1 hráč trénink nebo 2–6 hráčů v místnosti. Veřejná/soukromá lobby, pozvánka odkazem a pětimístným kódem.
- Zakladatel spouští hru, když jsou alespoň dva hráči (u tréninku jeden).
- 19 kol, v každém tahu až tři hody šesti kostkami. Po prvním a druhém hodu klikni na kostky, které chceš ponechat.
- Zapiš jednu dosud nepoužitou kategorii. Nula je povolena – po potvrzení. Všechny kategorie a bodování jsou v menu Pravidla.
- Kategorie Hodnoty (1–6) dávají součet příslušných hodnot. Celkové skóre je prostým součtem všech zapsaných bodů, bez bonusů.
- Kategorie Stejné kostky:
  - 1×2: nejméně dvě stejné • součet dvou kostek.
  - 1×3: nejméně tři stejné • součet tří kostek.
  - 1×4: nejméně čtyři stejné • součet čtyř kostek.
  - 1×5: nejméně pět stejných • součet pěti kostek.
  - 1×6: všech šest stejných • 45 bodů.
  Při více možnostech se použije nejvyšší platný součet, přebytečné kostky nebodují.
- Kombinace (boduje se součet použitých kostek):
  - 2×2: dva páry, které mohou mít stejnou hodnotu (4 použité kostky). Např. 6,6,6,6,1,2 → 24 bodů.
  - 2×3: dvě různé trojice (6 kostek).
  - 3×2: tři páry, které mohou mít stejnou hodnotu (6 použitých kostek). Např. 6,6,6,6,2,2 → 28 bodů.
  - 3+2: trojice a pár různých hodnot (5 kostek).
  - 4+2: čtveřice a pár různých hodnot (6 kostek).
  Každá kostka se počítá nejvýše jednou. Přebývající kostky se nepočítají; pokud lze sestavit více platných kombinací, vybere se nejvyšší skóre. Například 2,2,4,4,6,6 dává za 2×2 20 bodů (4+4+6+6) a za 3×2 24 bodů.
- Malá postupka: pět po sobě jdoucích hodnot (1–5 nebo 2–6) = 15 bodů. Velká postupka: 1–6 = 25 bodů. Šance: součet všech šesti kostek.
- Rozložení na notebooku má kompaktní bodovací kartu se všemi 19 kategoriemi bez opakovaného nadpisu, samostatných názvů skupin a přebytečného svislého prostoru. Skupiny odděluje mezera 4 px; ikonky kategorií jsou zachované a řádky mají 1 px svislého vnitřního odsazení. Pevné rozložení sloupců zachovává jejich stejnou šířku, i když se objeví tlačítka se skóre; cíl je 1280×600 až 1366×768 pixelů využitelné plochy. Při výšce pod tuto úroveň se tabulka může posouvat uvnitř panelu.
- Na tah jsou 2 minuty, pouze když jsou všichni hráči připojeni. Po vypršení server zapíše nejvýnosnější volnou kategorii z aktuálních kostek (bez hodu nejprve provede jeden hod). Ostatní hráči vidí hody a vybrané kostky.
- Při zavření záložky nebo výpadku připojení kteréhokoli aktivního hráče se pozastaví celá hra. Kostky, výběr kostek, tah i zbývající čas se zachovají. Po návratu všech hráčů do stejné relace hra automaticky pokračuje. Prohlížeč obvykle oznámí zavření hned; při náhlém výpadku, kdy oznámení nedorazí, server využije kontrolu spojení (nejpozději přibližně za 15 sekund). Zavření jedné z více záložek stejného hráče nezastaví hru, pokud jiná jeho záložka zůstala připojená. Pro ruční odstoupení použij tlačítko Lobby. Rozpracované místnosti včetně pozastavených vyprší po dvou hodinách neaktivity a při restartu serveru.
- Na mobilu se kostky zobrazují v jedné řadě. Bodovací karta standardně ukazuje vlastní sloupec, tlačítko Všichni přímo v záhlaví tabulky přepne na úplný přehled. Posouvá se karta, ovládání hodu a potvrzení skóre zůstává poblíž.
- Náhodu, pořadí tahů a bodování ověřuje server; synchronizace přes HTTP long polling. Obnovení stránky zachová identitu a místnost, pokud běží stejný server.
- Vítězí nejvyšší skóre. Při remíze je vítězů více. Odstoupený hráč již nesoutěží; pokud v multiplayeru zbude jediný hráč, hra skončí.

## Testy

```bash
npm test
```

Testy kontrolují kompaktní HTML bodovací karty, mobilní přepínač vlastního skóre / všech hráčů, skórování, veřejnou/soukromou lobby, oprávnění hostitele, střídání tahů, držení kostek, serverové validace konec hry a pozastavení/obnovení hry po uzavření záložky, výpadku připojení i v tréninku. Všechny grafické prvky jsou vytvořené pomocí vlastních stylů, včetně prostorových CSS kostek s šesti skutečnými plochami. Nejsou potřeba žádné CDN ani cizí assety.
