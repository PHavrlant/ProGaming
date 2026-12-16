# Terraform Gods – Civilization (v1.9)

Originální kooperativní low-poly 3D budovatelský sandbox. Hra zůstává bez předpřipravených misí a scénářů. Každý hráč buduje vlastní civilizaci na jednom společném živém ostrově. Hráči upravují společnou krajinu, obchodují a usilují o prosperitu celého ostrova.

## Spuštění
- Nainstalujte Node.js 18 nebo novější.
- Rozbalte celý ZIP do jedné složky. Ve Windows spusťte `START.bat`, alternativně `npm start` nebo `node server.js`.
- Otevřete `http://localhost:3000`.
- Další hráči na lokální síti otevřou `http://IP-ADRESA-SERVERU:3000`. Zvolí stejný kód místnosti. Pro hru přes internet je třeba Node.js server dostupný přes internet, například na vlastním hostingu. Server naslouchá na všech síťových rozhraních; pro soukromé hraní používejte LAN nebo důvěryhodný hosting.
- Žádné npm závislosti ani externí grafické knihovny, potřeba pouze prohlížeč s WebGL.

## Rozšířená krajina
Nové světy mají rozměr 108 × 108 m (o čtyři metry na každé straně méně než ve v1.8). Zachovávají větší pevninu s mírnějšími svahy a šest pramenů. Kamera, minimapa i rychlost tsunami odpovídají aktuálnímu rozměru. U světů z v1.8 se oříznou pouze dva metry z každého okraje mapy; vnitřní terén, voda, stavby a civilizace zůstávají zachovány. Starší světy o rozměru 96 × 96 m se vycentrují a obklopí dodatečným oceánem. Před aktualizací zálohuj složku saves.

## Zvuky
Originální zvukové efekty se vytvářejí přímo v prohlížeči pomocí Web Audio API, bez stahování zvukových souborů. Jemný šum vody a větru se mění podle proudění, denní doby a počasí. Úprava terénu, dolévání a odebírání vody, stavba, bourání, obchod, postup civilizace, značky a varování před pohromami mají vlastní zvukovou odezvu. Tlačítko reproduktoru nahoře zapíná nebo vypíná veškerý zvuk; volba zůstává uložena v prohlížeči. Prohlížeče povolují zvuk až po prvním kliknutí nebo stisku klávesy.

## Multiplayer a společný cíl
Každý hráč má vlastní barevně označenou civilizaci, osady, infrastrukturu, zásoby, manu a vývoj. Vodní tok a terén jsou společné a změny krajiny ovlivňují všechny hráče. Cizí stavby nelze zbourat ani přejmenovat. Pravý panel nabízí přehled civilizací i přepínání vlastních/všech osad. Společný cíl je dosáhnout 150 obyvatel na ostrově, poté 300, 500, 750, 1000 a další.; hra pokračuje bez pevného časového limitu.

Při opětovném připojení ze stejného profilu prohlížeče obnovíš svou civilizaci. Jméno lze změnit bez ztráty staveb. Pro vyzkoušení dvou hráčů na jednom počítači použij v nabídce **Společný svět** tlačítko pro novou civilizaci v další kartě, případně jiný prohlížeč. Sdílej kód místnosti nebo pozvánku, nikoli soukromá data prohlížeče. Pokud vymažeš úložiště prohlížeče, původní civilizaci již tímto profilem nezískáš. Pouze zakladatel místnosti může vytvořit nový ostrov.

## Jednoduchý vývoj
| Úroveň | Rekord počtu vlastních obyvatel | Nové možnosti |
|---|---:|---|
| Osadníci | 0 | Základní stavby |
| Obec | 20 | Sklad |
| Město | 40 | Skleník a baterie |
| Civilizace | 80 | Monument a rychlejší obnova many |

Odemknuté technologie zůstávají dostupné i při dočasném úbytku obyvatel. Další osadu lze postavit při 20 dosažených obyvatelích za každou již existující osadu. Vývoj pokračuje bez dalších technologických stromů. Kliknutím na ukazatel vývoje se otevře přehled úrovní.

### Mana
Zpočátku máš 180 many; kapacita roste o 25 za úroveň. Mana se průběžně obnovuje (základ 2,4/s, bonus za populaci a fungující monumenty). Stavby stojí 10–42 many; první osada stojí 18, další 35. Úprava terénu spotřebovává manu podle velikosti a síly štětce. Při větších projektech se vyplatí koordinovat práci s ostatními hráči.

### Obchod
Klikni na **Obchod**, případně na cizí osadu a její tlačítko Obchod. Vyber vlastní a cizí osadu, zdroj a množství, které dáváš, a zdroj a množství, které žádáš. Nulové požadované množství znamená dar. Adresát musí nabídku přijmout. Zásoby se vymění najednou; při nedostatku zásob nebo prostoru se výměna neuskuteční. Nabídky nejsou rezervací zdrojů a vyprší po 180 sekundách aktivního času. Lze mít až čtyři otevřené vlastní nabídky. Sklady různých civilizací nejsou automaticky propojené.

## Stavby
| Stavba | Funkce |
|---|---|
| Osada | Začíná s osmi obyvateli a základními zásobami. Když síť dodává dost vody, jídla i energie (včetně zásob získaných obchodem) a je dost volné půdy, pomalu se rozrůstá a přibývají domy. |
| Pole | Vyrábí jídlo, potřebuje závlahu a rovný terén. |
| Vodárna | Čerpá vodu z blízkého vodního útvaru (dosah 4 m), při čerpání ji skutečně odebírá z krajiny. Vyžaduje energii. |
| Vodní elektrárna | Vyrábí energii podle skutečného průtoku, nikoliv prosté hloubky vody. Umístěte ji do koryta řeky nebo pod přehradu. Kolo se otáčí podle průtoku. |
| Větrná elektrárna | Stabilnější zdroj energie; vyšší nadmořská výška zvyšuje výkon. |
| Solární elektrárna | Vyrábí ve dne, méně za deště a v noci nevyrábí. |
| Rybářství | Vyrábí jídlo v dosahu hlubší vody. |
| Zásobovací centrum | Zvětšuje zásobníky všech osad v síti a dosah propojení na 25 m. |
| Sklad | Zvyšuje kapacitu pro vodu a jídlo (+110 v síti). |
| Skleník | Vyšší produkce jídla než u pole; potřebuje vodu. |
| Baterie | Zvyšuje kapacitu energie v síti (+190). |
| Monument | Zrychluje regeneraci many. |

Stavby stejné civilizace do 15 m od sebe se automaticky propojují; není nutné kreslit potrubí ani kabely. Zdroje se sdílejí jen uvnitř jednotlivých sítí. Barevné linky ukazují jejich propojení. Bilance vlastní civilizace nahoře může být kladná, zatímco izolovaná osada stále trpí nedostatkem; kontrolujte detail osady a bilanci její sítě.

## První osada – doporučený postup
1. Najděte suchou mírnou plochu poblíž vody nebo si vytvořte jezírko či řeku. Začněte záložkou **Stavby** a umístěte osadu.
2. Vodárnu postavte na suchý břeh do 4 m od vody, větrnou elektrárnu a pole do stejné zásobovací sítě. Pole potřebuje rovný terén.
3. Nechte osadě volné okolí, aby měla kam stavět domy. Zásoby naplní postupně.
4. Než přibudou další obyvatelé, rozšiřujte produkci. Všímejte si zásob v detailu osady.
5. Hráči mohou spolupracovat: jeden upravuje koryta, druhý dodává energii, třetí produkuje jídlo; civilizace si mohou přebytky směňovat.

Při dlouhém nedostatku zásob, povodních nebo úbytku stavební plochy populace ubývá a domy mizí. Stavby mohou být poškozeny záplavou; po nápravě podmínek se postupně obnovují. Opuštěná osada se může znovu osídlit.

## Energetická rovnováha
Větrné elektrárny mají o 40 % a solární elektrárny o 50 % nižší výkon než ve verzi 1.4. Vodní elektrárny mají stejný výkon jako dříve. Výstavba vodních kanálů, přehrad a větrných elektráren ve vyšší nadmořské výšce má větší význam.

## Den a noc, počasí a přírodní pohromy
- Jeden herní den trvá přibližně 140 sekund. Obloha, terén i voda plynule mění barvu a osvětlení při svítání, západu slunce a v noci. Noční měsíční osvětlení je oproti v1.6 světlejší, aby byly lépe viditelné stavby, terén a voda. Osady s elektřinou mají v noci osvětlená okna. Solární elektrárny v noci nevyrábějí.
- První pohroma přijde po 5–8 minutách aktivního času. Po odeznění každé následuje 6–10 minut klidu. Čtyři typy událostí se střídají v náhodném pořadí.
- V nabídce **Společný svět → Přírodní pohromy** je lze kdykoli vypnout pro celou místnost. Vypnutí zastaví právě probíhající i budoucí události, ale už vzniklá povodeň nebo láva zůstává součástí světa. Nastavení se ukládá i zachovává při vytvoření nového ostrova. Po zapnutí začne nový interval 5–8 minut. Proudění vody je neustále aktivní a ruční přepínač deště byl odstraněn.
- **Slabý déšť:** 5 sekund předpovědi, 22 sekund slabých srážek; doplňuje vodu, zároveň snižuje výkon solárních panelů.
- **Sucho:** 15 sekund varování a 45 sekund sucha. Voda se vypařuje z vnitrozemských nádrží, otevřené moře zůstává nedotčeno. Výdatnost pramenů klesne na 15 % běžné hodnoty a pole vyžadují o 65 % více závlahy. Pomohou hluboké zásobní nádrže a zásobovací centra.
- **Sopka:** 12 sekund varování. Po dobu 21 sekund vzniká kráter a vytéká žhavá láva, která se řídí sklonem krajiny. Zasahuje stavby a omezuje osídlení. Ochlazením (zrychleným při kontaktu s vodou) láva ztuhne a změní terén.
- **Tsunami:** 12 sekund varování s uvedením směru příchodu. Z vybraného pobřeží postupuje po dobu 19 sekund vlna, která může zaplavit nížiny. Dostatečně vysoké hráze brání jejímu přímému šíření. Voda za vlnou působí podle stávající simulace.
- Všechny události jsou serverové a vidí je všichni hráči v místnosti. Kliknutím na symbol zaměření u varování před sopkou nebo tsunami se kamera přesune k pohromě. Minimapa ukazuje oblast sopky nebo čelo vlny. Po pohromě pomozte osadám obnovit zásobování, odvést vodu nebo vyrovnat zasaženou půdu.
- Jde o stylizovanou herní simulaci, nikoliv realistický fyzikální model sopečné erupce či tsunami.

## Ovládání
- **Terén**: zdvihnutí, snížení, vyhlazení, srovnání, přidání a odebrání vody. Klávesy 1–6, regulace síly a poloměru štětce.
- **Stavby**: osada a jedenáct typů infrastruktury. Klikněte pro umístění; nástroj Prohlédnout nebo Shift+klik zobrazí detail, Zbourat stavbu odstraní.
- Levá myš/dotyk: akce. Pravá či prostřední myš: otáčení. Kolečko: zoom. Dva prsty: kamera na dotykové obrazovce. WASD nebo šipky: pohyb.
- B: přepnout Terén/Stavby. I: detail stavby. Q: označit místo spoluhráčům.
- Kliknutí na minimapu nebo na osadu zaměří kameru.
- Nový ostrov může vytvořit pouze zakladatel místnosti. Vytvoří jiný procedurální terén, vymaže stavby a obnoví počáteční manu a vývoj všech civilizací; jejich identity zůstanou.

## Ukládání
Server ukládá terén, vodu, stavby, čas, populaci a zásoby každé místnosti do složky `saves` přibližně po 10 sekundách, při odchodu posledního hráče a řádném vypnutí serveru. Po opětném spuštění stejného kódu místnosti se svět obnoví. Prázdné místnosti se nesimulují. Verze 1.9 ukládá stav do formátu v8 (mapa 109 × 109 bodů, včetně pozic pramenů), včetně vlastnictví staveb, civilizací, many, odemknutého vývoje, nabídek obchodu, nastavení pohrom, rozpracovaných přírodních událostí, lávy a ztuhlého povrchu. Načítá i uložené světy v3–v7; u světů bez vlastnických údajů převezme existující stavby první připojený hráč jako zakladatel místnosti. U existujících civilizací zachovává vlastníky, jejich pokrok a nabídky obchodu. Starší formáty než v3 nejsou kompatibilní. Při načtení staršího světa se příští nenastalá pohroma plánuje podle nového časování a proudění se automaticky aktivuje. Složku saves zálohujte, pokud chcete ostrov zachovat. Reset přepíše uložený stav.

## Testy
`npm test`: fyzika vody, stavba, spotřeba a výroba zdrojů, růst a úpadek populace, hydroelektrárna, záplavy, den/noc, všechny čtyři pohromy včetně reakce na hráz a chlazení lávy, synchronizace více klientů, izolované zásobovací sítě, vývoj, mana, výměna zásob, ochrana vlastnictví, uložení a smoke test klientského JS s imitací DOM/WebGL.
