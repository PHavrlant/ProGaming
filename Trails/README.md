# POHODA TYCOON v4.2

Originální 3D low-poly HTML multiplayerová hra pro 1–6 hráčů. Všichni sdílejí jednu horskou krajinu, každý vede vlastní cestovní kancelář a má vlastní rozpočet. Nepotřebuje žádné externí knihovny, CDN ani registraci.

## Spuštění
1. Rozbal ZIP.
2. Nainstaluj Node.js 18+ (pokud ho již nemáš).
3. V adresáři se souborem package.json spusť:
   ```
   npm start
   ```
   Alternativně přímo `node server.js` nebo ve Windows dvojklik na `START.bat`.
4. V prohlížeči otevři http://localhost:3000.
5. Zadej název kanceláře a vytvoř údolí. Kód místnosti pošli spoluhráčům.

### Hra s přáteli
- Na stejné Wi-Fi/LAN otevřou ostatní hráči `http://IP_ADRESA_HOSTITELE:3000` a použijí stejný kód místnosti. IP adresu Windows zjistíš příkazem `ipconfig`.
- Pro vzdálené hraní přes internet je potřeba hostovat Node.js server na veřejně dostupném serveru (ideálně za HTTPS). Samotný HTML soubor nebo kód místnosti nestačí.
- Port lze nastavit proměnnou `PORT`. Server poslouchá na všech síťových rozhraních. Případně je třeba povolit přístup pro Node.js ve firewallu.
- Pro sólo hru jednoduše založ vlastní místnost.

## Novinky v4.2 – návrat k silnicím kopírujícím terén
- Silnice opět přiléhají k terénu po celé šířce, včetně zatáček a napojení. Používají původní vykreslení z v4.0, s vyvýšenými mosty tam, kde je to potřebné. Auta, minibusy a přívěsy přitom mají nadále příčný náklon omezený přibližně na 9°.
- Automatické nájezdy jsou skryté u parkovišť, dep i svozových zastávek. Dopravní napojení, parkování a svoz se funkčně nemění.
- Bankovní úvěry, řízení provozu a ostatní herní funkce zůstávají z v4.1.

## Novinky v4.1 – příčný sklon silnic a bankovní úvěry
- Automatické nájezdy na **parkoviště** se již nevykreslují. Připojení k silnici i rezervace čtyř parkovacích míst fungují stejně jako dříve. Příjezdy do depa a svozové zastávky zůstávají viditelné.
- Vozovka má omezený příčný sklon na 0,16 (přibližně 9°); v prudkém svahu je podepřená souvislým násypem nebo opěrnou hranou a nelevituje. Podélný sklon kopíruje krajinu, mosty zachovávají průjezdný prostor pod mostovkou. Auta, minibusy a přívěsy používají stejný výškový profil jako silnice. Úprava je pouze grafická, nemění stávající terén ani dopravní síť.
- **Banka:** otevři ji v kartě Řízení → Banka nebo kliknutím na kapitál v horní liště. Úvěry 1 000 / 2 500 / 5 000 Kč mají pevný celkový herní úrok **12 %** (vrací se 1 120 / 2 800 / 5 600 Kč) a splatnost osm herních dnů. Automatické splátky 140 / 350 / 700 Kč se strhávají na začátku dne. Při nedostatku peněz se uhradí dostupná část; nedoplatek se přenese do dalšího dne, bez složeného úročení a bez záporné hotovosti. Mimořádné splátky nebo úplné doplacení jsou možné kdykoli, pevný úrok se nemění. Současně může mít hráč jeden úvěr, další si může vzít po doplacení.
- Půjčené peníze nejsou tržby a neplní kariérní úkoly. Multiplayerový žebříček zobrazuje hotovost po odečtení zbývajícího dluhu, aby si hráč pouhou půjčkou nezlepšil pořadí.

## Novinky v4.0 – Management, incidenty a chytrý svoz
- Nová karta **Řízení** obsahuje sekce Provoz, Incidenty, Svoz a Trasy. Každý hráč má nezávislé nastavení a historii, správa je ověřovaná na serveru.
- **Provoz:** Propagace (0 / 6 / 14 Kč za 4 s) zvyšuje zájem o 0 / 25 / 55 %, péče o hosty (0 / 5 / 12 Kč) ovlivňuje jejich budoucí recenze až o 0,6 bodu před zaokrouhlením a údržba (0 / 4 / 9 Kč) prodlužuje interval incidentů. Rozpočet se účtuje spolu s běžnými provozními náklady, pokud má hráč vlastní trasu. Při nedostatku peněz se placené bonusy vypnou a po doplnění rozpočtu znovu aktivují. Úroveň péče host dostane při skutečném zaplacení půjčovny či expedice.
- **Incidenty:** Po prvních třech skutečných návštěvách (a po úvodním intervalu) mohou nastat opotřebená výbava, údržba trasy nebo stížnost skutečného zákazníka s nejvýše dvěma hvězdičkami. První dva případy pozastaví nové rezervace jen u dotčené trasy, stávající návštěvníci bezpečně dokončují výlet. Nevyřešená stížnost sníží zájem o danou trasu o 30 %; původní recenze se nepřepisuje. Každý incident je možné řešit zdarma a pomalu, placeným standardním zásahem nebo dražší expresní variantou. Tlačítko zobrazí dotčenou trasu na mapě, oznámení upozorní na nový incident i jeho vyřešení. Hráč řeší nejvýše jeden případ najednou; hra uchovává pět posledních případů.
- **Svoz:** Každé depo lze nastavit na Vyvážený, Prioritní nebo Úsporný režim. Prioritní minibus vyjíždí pro reálné cestující už před jejich příchodem na zastávku, podle délky jízdy a odhadované doby dojezdu vodáků nebo zipline návštěvníků. Úsporný režim se snaží vůz naplnit, volný vůz vyjede nejpozději po 8 s od prvního čekajícího. Kapacita minibusu zůstává čtyři osoby; pokud je na cestě, další hosté stále čekají. U jednotlivých dep jsou aktuální fronta, počet cestujících ve voze, průměrná a maximální doba čekání od zastávky po nástup. Změny režimu se použijí od příští jízdy.
- **Trasy:** Dočasně pozastav nové rezervace na konkrétní atrakci nebo je opět povol. Již rezervované výlety pokračují a sportovní akce nelze takto přerušit. Uzavření neruší náklady nebo incident, který je nutné vyřešit.

## Novinky v3.9 – náklon vozidel a oprava pádlování
- Auta, minibusy a přívěsy se při jízdě naklánějí podélně i napříč podle skutečného povrchu pod koly; na mostech sledují výšku mostovky a na rovných dopravních plochách stojí rovně. Přívěs a lodě na něm se naklánějí jako celek. Cyklisté na cyklookruhu i downhill sledují sklon své tratě a napříč svahem se naklánějí mírněji.
- Pohled turisty se při jízdě plynule mírně naklání nahoru či dolů podle sklonu terénu. Rychlosti, trasy a ekonomika zůstávají stejné.
- Opraven opačný směr pádlování. Ponořený list se pohybuje od špičky lodi k zádi, nad vodou se vrací dopředu. Platí také pro pohled turisty a jezerní projížďky. Lodě na přívěsu se neanimují.

## Novinky v3.8 – silnice přiléhající k terénu a společný lyžařský areál
- Povrch silnice a její krajnice kopírují skutečný terén i napříč svahem, v zatáčkách a po změně výšky terénu. Mosty a nájezdy na dopravní plochy jsou nadále vyvýšené tam, kde je to potřeba. Mosty mají viditelnou hranu desky a pilíře. Auta, minibusy i pohled turisty využívají shodnou výšku silnice.
- Jedna lanovka může obsloužit více sjezdovek a downhill tras. Oba konce každé tratě mají být do **4,2 pole** od příslušné stanice (dříve 2,3). Půjčovna může být přímo u dolní stanice i v případě, že konec některé tratě je od ní dál. Všechny trasy mohou využívat stejné parkoviště a společnou kapacitu lanovky (4 osoby). Zipline s lanovkou funguje stejně jako ve v3.7.
- Při plánování další vlastní sjezdovky nebo downhill trasy hra hledá jinou trasu než již existující; tratě mohou mít společné koncové body nebo se křížit, ale nevyužívají stejné hrany. V přehledu a detailu lanovky je počet připojených provozuschopných tras.

### Ověřený lyžařský areál na střední původní mapě 84 × 84 (souřadnice od 1)
Půjčovna lyží **54 / 47**, silnice **52 / 82 → 52 / 47**, parkoviště **53 / 47**, sjezdovka 1 **58 / 24 → 57 / 47**, lanovka **57 / 47 → 58 / 24**, sjezdovka 2 **59 / 20 → 60 / 45**. Druhá sjezdovka využívá původní lanovku, půjčovnu i parkoviště. Podle poptávky do areálu přidej další parkoviště a případně další lanovku.

## Novinky v3.7 – větší dosah dopravy a zipline s lanovkou
- Parkoviště může být až **5,2 pole** (dříve 3,2) od odpovídající půjčovny/zázemí.
- Dopravní depo má dosah do **7 polí** od zázemí (dříve 5) a **6,2 pole** od parkoviště (dříve 4,2).
- Svozová zastávka může být až **4,2 pole** (dříve 2,5) od konce vodácké trasy nebo zipline. Parkoviště, depo a zastávky musí stále přiléhat k silniční síti. Kapacity zůstávají stejné. Rozšíření platí pro všechny příslušné atrakce.
- Půjčovny využívající lanovku mohou být do 4,5 pole od dolní stanice, parkoviště do 6,2 pole. U zipline varianty s lanovkou musí být horní stanice do 3,2 pole od startu zipline.
- Zipline nabízí automaticky dvě varianty podle postavené infrastruktury: **příjezd autem nahoru** jako dříve, nebo **příjezd autem dolů, zázemí zipline u dolní stanice, výjezd lanovkou, sjezd na zipline, svoz minibusem do depa u původního parkoviště**. Není nutná silnice ani parkoviště nahoře. Svoz je nezávislý na poloze dolní stanice lanovky (dojezd zipline může ležet daleko od ní).
- Sjezdovka, downhill i zipline mohou sdílet stejnou lanovku a parkování. Každý turista využívá skutečná volná místa a platí jen služby na svém itineráři: zipline, případnou lanovku a svoz. Při výběru varianty se berou v úvahu ceny celé cesty i kapacity.
- Přehled a detail zipline zobrazují způsob příjezdu, celkovou cenu s dopravou a čekající turisty. Po kliknutí na dopravní stavbu nebo lanovku lze vidět připojené atrakce.

### Ověřený sdílený areál na střední původní mapě 84 × 84 (souřadnice od 1)
Nejdřív postav downhill podle příkladu ve v3.6 níže: půjčovna kol **55 / 57**, silnice **53 / 82 → 53 / 58**, parkoviště **54 / 58**, downhill **57 / 39 → 57 / 57**, lanovka opačně **57 / 57 → 57 / 39**.
Potom doplň **zázemí zipline 55 / 53**, **dopravní depo 52 / 57**, **svozovou zastávku 52 / 61** a **zipline 56 / 39 → 49 / 59**. Obě atrakce sdílejí původní parkoviště a lanovku. Minibus vrací zipline návštěvníky ke stejnému parkovišti dole. Žádná další silnice ani lanovka není potřeba.

## Novinky v3.6 – Zipline a Downhill MTB
- **Zipline** (Doprava → sportovní trasy): postav zázemí zipline u horního startu, parkoviště a dopravní depo. Vyber horní a dolní bod (5–30 polí od sebe, převýšení min. 1,2 jednotky terénu), lano musí vést nad terénem a případnou vodou. Dolní konec potřebuje svozovou zastávku napojenou silnicí na depo. Zákazníci jedou autem nahoru, zaplatí výbavu a jízdu, čekají na startu, sjedou po skutečném laně a vrátí se minibusem. Lano, stanice, zavěšený turista i jeho FPS pohled jsou modelovány ve 3D.
- **Downhill MTB**: postav stejnou půjčovnu kol jako pro běžný cyklookruh a parkoviště u dolní stanice. Downhill trasu postav shora dolů (4–27 polí mezi body); lanovku postav opačně. Lanovky už nepotřebují zasněžené stanice, lyžařské sjezdovky stále vyžadují sníh. Turisté vyjedou i s kolem a sjedou po horské singletrackové trase. Downhill má vlastní cenu a závod **Downhill Cup**.
- Původní depo vodáků je nyní **Dopravní depo**. Jeden minibus může postupně nebo společně odvézt až čtyři vodáky a turisty ze zipline; na čistě zipline jízdě je bez přívěsu, při smíšené jízdě se lodě převážejí na přívěsu. Zastávky mohou být i daleko od vody. Doprava, parkoviště a čekání mají vliv na hodnocení.
- Ceny zipline (výchozí 245 Kč) a downhill (195 Kč) lze měnit tlačítky +/− stejně jako jiné ceny. K nim se připočítává svoz (65 Kč) nebo lanovka (75 Kč). Oba nové sporty mají vlastní zájem, recenze, statistiky dokončených zájezdů i kariérní zakázky.
- Úprava terénu, která zablokuje kabel nebo downhill trasu, vyřadí atrakci z provozu. Stanice zipline jsou chráněny stejně jako stanice lanovky.

### Ověřené příklady na střední původní mapě 84 × 84 (souřadnice od 1)
Zipline: silnice 13 / 82 → 13 / 45; zázemí zipline 11 / 45; parkoviště 12 / 45; depo 14 / 45; svozová zastávka 14 / 63; trasa zipline 10 / 41 → 12 / 64.
Downhill: půjčovna kol 55 / 57; silnice 53 / 82 → 53 / 58; parkoviště 54 / 58; downhill 57 / 39 → 57 / 57; lanovka 57 / 57 → 57 / 39.

## Novinky v3.5
- Nová karta **Kariéra**: šest stupňů cestovní kanceláře, od začínajícího podnikatele až po Legendu Pohody. Postup vyžaduje skutečně dokončené výlety, pozitivní recenze a splněné zakázky; každé povýšení přinese finanční grant a jeden rozvojový bod.
- Zakázky vybírá hráč podle svého zaměření (skupiny, kvalita, jednotlivé sporty, sportovní akce nebo pestrá nabídka). Po přijetí se počítají jen nové výkony. Bez časového limitu, s rostoucí náročností; lze je opakovat i na nejvyšší úrovni. Zrušení zahodí pouze postup dané zakázky, nikoli dlouhodobé statistiky.
- Za rozvojové body lze nevratně rozšířit marketing, péči o zákazníky nebo efektivitu provozu; každá oblast má tři úrovně. Bonusy skutečně mění zájem, hodnocení nebo pravidelné náklady. Každý hráč má nezávislou kariéru. Ve více hráčích je dostupný i kariérní žebříček podle úrovně, zakázek a pozitivních recenzí. Odměny se připisují do hotovosti, nikoli do tržeb.
- Kariéra trvá po dobu existence místnosti, stejně jako ostatní herní postup. Při založení nové místnosti se začíná znovu.

## Novinky v3.4
- V úvodním menu vedle hlasitosti je volba kvality grafiky: **Nízká / Střední / Vysoká**. Lze přepnout i v rozehrané místnosti přes tlačítko menu a vrátit se do hry bez restartu.
- Nízká: bez stínů, redukovaná vegetace, méně detailní geometrie a jednoduché vlnění, nižší rozlišení 3D plátna. Střední: menší stínová textura, vyvážené rozlišení a detaily. Vysoká: zachová detailní grafiku v3.3.
- Výchozí volba je nízká na telefonu/dotykovém zařízení, vysoká na běžném počítači. Volba se ukládá do prohlížeče nezávisle na místnosti. Herní mapa, kamera, simulace, ceny i ostatní hráči se přepnutím nemění.

## Novinky v3.3
- Grafická úprava při zachování původní low-poly stylizace a všech herních pravidel. Přirozenější vegetační zóny, skupiny vyšších jehličnanů a listnatých stromů, kameny, skalnaté svahy a jemnější sněhové přechody.
- Samostatný materiál vody s mělkými tyrkysovými břehy, hlubší modrou, animovaným vlněním a stopami za kajaky.
- Měkké směrové stíny okolních objektů se přepočítávají jen při změně scény; na zařízeních bez potřebné podpory se hra zobrazí bez stínů. Na mobilu se používá menší stínová textura.
- Detailnější fasády půjčoven a penzionů, okna, dřevěné obložení, lodě vystavené před půjčovnou, barevné osvětlení a obloha ve FPS. Úvodní obrazovka využívá render vlastní krajiny, nikoliv externí obrázek.
- Rozložení map, fyzika vody, stavění, ekonomika, multiplayer a ovládání zůstávají stejné.

## Novinky v3.2
- Výchozí jezero je opět o něco menší (na střední mapě asi o 10 %), stále má otevřený odtok na jižním okraji a je dost velké pro jezerní půjčovnu.
- Vodáci na řekách i jezerech pohybují pažemi a střídavě zabírají oběma listy pádla. V FPS je vidět vlastní pohybující se pádlo; lodě na přívěsu a při přenášení zůstávají bez animace.
- Náhodné mapy střídají severní údolí, izolované kuželovité hory s kráterem, boční masivy i nepravidelné horské řetězce. Poloha pramene, říční zákruty, jezerní kotliny a sněhové plochy jsou náhodné; pramen může ležet až uprostřed mapy. Jižní příjezdová silnice a odtok zůstávají zachovány. Stejná velikost a semínko vytvoří u všech hráčů stejnou krajinu.

## Novinky v3.1
- Jezero v původním údolí je přibližně o čtvrtinu menší, stále sahá k jižnímu okraji mapy. Příjezdový most je kratší a břehy mají více místa pro stavby.
- Terén pod hlavní i postavenou silnicí lze zvyšovat a snižovat. Silnice se automaticky překreslí podle nové výšky a propojení silniční sítě zůstane zachované. Nad vodou se stále zachová most s podjezdnou výškou. Budovy a stanice lanovky zůstávají chráněné.

## Novinky v3.0
- Původní jezero je posunuté na jih, výrazně větší a jeho hladina sahá až k okraji mapy. Jižní hranice simuluje pokračování vody mimo hratelnou oblast, takže odvodnění funguje i po úpravách terénu. Příjezdová silnice tvoří most přes jezero, s vyšší podjezdnou výškou pro vodáky.
- Pravý horský masiv je o něco kratší, aby uvolnil prostor v údolí. Nové ověřené souřadnice lyžařského a jezerního areálu jsou níže.
- Karta Akce používá jednobarevnou ikonu poháru v barvě ostatních karet.

## Novinky v2.9
- Původní údolí má hlubší říční úsek před jezerem, oblé jižní podhůří a plynulejší přechod od jezerní kotliny k příjezdové silnici. Náhodný generátor se nemění.
- Horské svahy zasahují dále na jih; přibylo přibližně 25 % zasněžené plochy na střední mapě. Nové ověřené lyžařské zázemí a delší sjezdovka jsou v příkladech níže.
- Na mobilu se v horní herní liště skrývá nápis POHODA TYCOON, logo a důležité statistiky zůstávají.

## Novinky v2.8
- Dva pohledy: původní Tycoon kamera a perspektivní FPS kamera očima skutečného návštěvníka. Stiskni tlačítko FPS u ovládání kamery nebo klávesu F; v režimu Prozkoumat lze také dvakrát kliknout na turistu na mapě.
- V FPS vyber konkrétního turistu z rozbalovacího seznamu nebo tlačítkem Další. Kamera sleduje jeho cestu autem, pěšky, na kole, lodí, minibusem i lanovkou. Při jízdě je vidět část vozidla/lodě; interiéry staveb a vozidel nejsou modelované.
- Rozhlížení tažením myši nebo prstu, případně šipkami. Kolečko mění zorné pole. F, Esc nebo tlačítko Tycoon obnoví původní polohu a přiblížení kamery. Po odjezdu sledovaného hosta se hra sama vrátí do Tycoon pohledu.
- Turistu neovládáš; jeho pohyb určuje hra. Kamera je lokální, takže svůj pohled může zvolit každý hráč nezávisle. FPS skrývá stavební panely a zvýraznění vodáckých tras; ekonomika a multiplayer pokračují.

## Novinky v2.7
- Jezero v původní krajině začíná dále po proudu a vodácká řeka je před jezerem delší na všech třech velikostech mapy. Náhodný generátor se nemění.
- Po návratu vedené expedice odjíždějí auta účastníků postupně, s rozestupem jedné sekundy (dva serverové kroky). Parkovací místo se uvolní a hodnocení zobrazí až při odjezdu.

## Novinky v2.6
- Spodní část původní krajiny má jemné zvlnění a plynulejší přechod do údolí. Příjezdová silnice, ústí řeky a místa pro stavby zůstávají.
- Server uchovává jen pět posledních ukončených (i zrušených) sportovních akcí každého hráče. Rozběhnuté akce, celkové statistiky a jednodenní pauza mezi akcemi zůstávají zachovány.

## Novinky v2.5
- Nová karta Akce: cyklistické závody na cyklookruzích (organizace 320 Kč, startovné 80 Kč), vodácké festivaly na řekách i jezerech (380 Kč / 90 Kč), lyžařské poháry na provozuschopných sjezdovkách (450 Kč / 110 Kč).
- Akce trvá čtyři herní dny (128 sekund skutečného běhu serveru) a přináší vyšší zájem a častější rezervace. Přihlášení účastníci dojedou i po uzávěrce. Další akci na stejné trase lze uspořádat po jednom herním dni. Zůstává omezení kapacitou parkovišť, svozu a lanovek.
- Závody/poháry mají formát individuálních časovek, s reálným časem jízdy a nejrychlejší trojicí. Vodácký festival sleduje počet dokončených plaveb. Na mapě se objeví barevné brány a účastníci mají barvu akce.
- Aktuální i dokončené akce ukazují registrace, tržby ze startovného, náklady, bilanci, výsledky a hodnocení. Bilance nezahrnuje běžné půjčovné ani provozní výdaje; ty se účtují jako dříve. Neprůjezdná trasa nebo zničené zázemí akci zruší. 

## Novinky v2.4
- Velikosti map: 60 × 60, 84 × 84 a 100 × 100 polí.
- Vedené expedice: postav expediční základnu (700 Kč), napoj parkoviště a v kartě Doprava vyber Vedenou expedici. Vyber start do 4,2 pole od základny a cíl 4–32 polí od startu na suchém průchodném terénu; návrat po stejné trase. Cena stavby 22 Kč za pole.
- Jedna základna má jednoho průvodce. Turisté přijedou, počkají na skupinu a vyrazí v počtu do 4 osob. Při slabém zájmu průvodce vyrazí i s jediným turistou. Cena 240 Kč za osobu (měnitelná), průvodce stojí 40 Kč za výpravu. Hodnotí se trasa, čekání a cena. Výpravy i tržby jsou v Přehledu.

## Novinky v2.3
- Malá mapa 54 × 54, střední 84 × 84 (o 62 % více plochy než dříve), velká 108 × 108 (o 92 % více plochy než dříve).
- Náhodný generátor už nepoužívá pouze obměnu základní krajiny. Tvoří různé tvary údolí, meandry a polohy pramene i ústí, samostatné horské masivy a různě velká jezera. Náhled odpovídá výsledné mapě místnosti.
- Hlasitost je v levé části hlavního menu (na mobilu v horním obrazovém panelu); výběr krajiny a velikosti je vedle sebe.
- Příklady se souřadnicemi níže jsou ze staré klasické mapy 66 × 66. Pro novou klasickou mapu souřadnice přepočítej podle rozměru; u generované mapy vyber místa podle skutečného terénu.

## Novinky v2.2
- Při zakládání místnosti si vyber mapu 54 × 54, 66 × 66 nebo 78 × 78 polí. Náhodný generátor nabízí nový náhled před založením místnosti; všichni spoluhráči dostanou totožnou mapu. Příklady v tomto návodu platí pro původní střední mapu.
- Monumenty najdeš v panelu Stavby. Odemykají se podle celkového počtu platících návštěvníků: rozhledna (30, +10 % v okruhu 8 polí), vyhlídková plošina (75, +15 % / 10 polí), větrný mlýn (150, +20 % / 12 polí) a horská věž (300, +25 % / 14 polí). Každý lze postavit jednou za hráče; posilují zájem o vlastní blízké trasy, součet nejvýše +50 %. Zaplavený monument bonus neposkytuje.

## Novinky v2.1
- Mapa je nyní 66 × 66 polí (+6,3 % plochy oproti v2.0). Hlavní silnice je na řádku 64; příklady níže jsou upravené pro její novou polohu.
- Přibyly lokální zvuky prostředí: šum větru, tekoucí voda, občasný zpěv ptáků, motory aut a minibusů, šplouchnutí při plavbě a jemné zvuky kol a lyží. Hlasitost vody, dopravy a sportů se mění s polohou a přiblížením kamery.
- Stavba, úprava terénu, nový pramen, bourání, změna ceny a příjem tržeb mají vlastní krátké zvukové efekty. Zvuky se syntetizují pomocí Web Audio API přímo v prohlížeči, bez externích souborů.
- Klepnutím na reproduktor vedle ovládání kamery zvuky vypneš nebo zapneš. Hlasitost upravíš v hlavním menu (☰). Nastavení se pamatuje v prohlížeči. Kvůli pravidlům automatického přehrávání se zvuk spustí až po prvním kliknutí nebo stisku klávesy. V menu a neaktivní kartě se ztlumí. Bez podpory Web Audio hra dál funguje bez zvuku.

## Novinky v2.0
- Mapa se zvětšila z 60 × 60 na 64 × 64 polí (+13,8 % plochy). Hlavní silnice je nyní na řádku 62 (souřadnice od 1); v jižní a východní části přibylo místo pro další areály. Původní příklady níže jsou upravené pro novou silnici.
- Turisté jsou o něco kritičtější: pět hvězdiček je vyhrazeno hlavně pro opravdu kvalitní výlet, bez zbytečného čekání a dlouhých přesunů. Vysoké ceny mohou snížit hodnocení výrazněji než dříve. Poptávka stále reaguje na recenze i ceny.
- V ceníku se ceny mění tlačítky **− a +** po 10 Kč (na hranicích zaokrouhlení na povolené minimum či maximum 0 a 1 500 Kč). Po kliknutí na Uložit ceny se nové hodnoty použijí pro nové rezervace.

## Novinky v1.9
- Hra se nově jmenuje **Pohoda Tycoon**.
- V záložce Přehled se zobrazí celkové hodnocení kanceláře (průměr všech skutečných recenzí), počet hodnocení, počet zákazníků za celou hru, dnešní návštěvy, aktuální počet aktivních turistů a celkové i dnešní hrubé tržby včetně svozu a lanovky.
- Graf návštěvnosti ukazuje až sedm posledních herních dní včetně probíhajícího dne (zvýrazněný zlatě). Zákazník se započítá při převzetí vybavení v půjčovně, i když je pronájem zdarma; rezervace bez příjezdu se nezapočítá.
- Celkové statistiky zůstávají i po zbourání atrakce. Hodnocení jednotlivých tras nadále používá posledních 24 recenzí. Každý hráč má vlastní statistiky, které server průběžně synchronizuje. Stejně jako celý svět jsou uloženy jen během běhu místnosti.

## Novinky v1.8
- V režimu Prozkoumat klikni na vlastní půjčovnu nebo v Přehledu najdi její ceník a zvol **Upravit ceny**. Každá půjčovna má vlastní cenu za osobu od 0 do 1 500 Kč (celé Kč). U lodí lze zvlášť nastavit řeku a jezero. Cenu může změnit pouze majitel.
- Výchozí ceny: řeka 180 Kč, jezero 135 Kč, kola 145 Kč, lyže 210 Kč. Příplatky za svoz (65 Kč) a lanovku (75 Kč) zůstávají pevné. Návštěvník rezervuje výlet za aktuální cenu a platí ji po příchodu do půjčovny, i když se ceník mezitím změní.
- Cena ovlivňuje poptávku spolu s recenzemi, kvalitou, sezónními vlnami, reklamou a konkurencí. Při existenci více dostupných půjčoven pro tutéž trasu návštěvník preferuje levnější. Příliš drahý výlet může zhoršit recenzi. Snížení ceny samo o sobě nezaručuje plné parkoviště.
- Po návratu k autu návštěvník hned odjíždí. Obličej spokojenosti se zobrazí pouze nad odjíždějícím autem, bez vyskakování, pulzování nebo umělého čekání.
 
## Novinky v1.7
- Mapa má 60 × 60 polí místo 52 × 52 (o 33 % větší plocha). Jižní rozšíření přidává suché pozemky kolem jezera a hlavní silnice.
- Půjčovna lodí obsluhuje jak splouvání řeky, tak nový typ atrakce **Projížďka po jezeře**. V Doprava vyber nástup na vodě těsně u břehu a vzdálenější bod téhož jezera. Hra vytvoří okruh s návratem na stejné místo (pokud není samostatná zpáteční cesta, použije cestu zpět). Loď se vrátí do půjčovny, minibus ani svozová zastávka nejsou nutné. Cena pronájmu je 135 Kč.
- Jezerní okruh potřebuje půjčovnu, parkoviště a příjezd po silnici. Po změně terénu se neplatný okruh zneaktivní; pokud oba původní body stále leží ve vhodné vodě, přepočítá se.
- Přibyly obličeje podle spokojenosti (od v1.8 pouze nad odjíždějícím autem): zelený při 4–5 hvězdičkách, žlutý při 3, červený při 1–2. Ikona odráží skutečně odevzdanou recenzi.

## Novinky v1.6
- Každá vodácká trasa, cyklookruh a sjezdovka má vlastní hodnocení od 1 do 5 hvězdiček. Nová atrakce zatím nemá žádné recenze.
- Návštěvník hodnotí právě jednou, až po dokončení výletu a návratu k autu. Zohledňuje délku a členitost trasy, čekání na svoz nebo lanovku, délku docházky a drobné osobní preference. Nedokončený výlet recenzi nedostane.
- Hodnocení se průběžně počítá z posledních 24 recenzí a pro rozhodování turistů je zpočátku vyvážené výchozí neutrální reputací. Vedle průměru vidíš celkový počet hodnocení a komentáře.
- Všechny atrakce stejného sportu mezi hráči soutěží o omezený přísun zájemců. Poptávka přichází ve vlnách, ne každý zájemce si objedná výlet. Zvyšují ji pozitivní recenze, kvalita trasy, kanceláře a penziony.
- V přehledu a v detailu atrakce najdeš hvězdičky, recenze a aktuální zájem. Procento vyjadřuje předpokládaný podíl zájemců o daný sport, nikoli obsazenost nebo garantovaný počet návštěvníků. Ani otevřená atrakce nemusí být plná.

## Novinky v1.5
- Opravené dvojité přehrávání příjezdu minibusu při zastavení. Minibus zůstane stát na místě během nakládání i vykládání.
- Po naložení se minibus s přívěsem plynule otočí a odjede. Otočení je stylizovaný manévr na místě.
- V depu vodáci vystupují jeden po druhém, každou sekundu jeden. S každým vystupujícím ubude jedna loď z přívěsu; další výjezd je možný až po dokončení vykládky. Příjem za svoz se připisuje postupně při vystoupení.

## Novinky v1.4
- Mapa má 52 × 52 polí (o 17 % větší plocha oproti v1.3).
- Cyklostezky jsou uzavřené okruhy. Dvěma kliknutími vybereš start a vzdálený bod, návrat se automaticky naplánuje jinou cestou. Okruh se nekříží sám se sebou ani nevede po stejné části dvakrát.
- Cyklostezka má teplý povrch, krajnice, vodicí šipky a značku u startu. Cyklisté jezdí na 3D kolech a animovaně šlapou.
- Pohyb turistů, silničních vozidel a kabin je interpolován mezi skutečnými stavy serveru. Obraz je záměrně zpožděný asi o 0,8 s, aby opakované či nepravidelné odpovědi serveru nezpůsobovaly poskoky.

## Novinky v1.3
- Mapa má 48 × 48 polí místo 42 × 42.
- Silnice, řeka a pohyb vozidel používají hladké spojité křivky. Řeka má břehy a animovaný proud, silnice krajnice a pruhy.
- Pěší stezky a příslušná půjčovna byly odstraněny.
- Lyžařský areál musí mít lanovku; kabiny přepravují lyžaře z dolní stanice k začátku sjezdovky.

## Jak začít
- Máš 6 500 Kč herního kapitálu.
- Na spodním okraji mapy už vede veřejná asfaltová silnice. V záložce **Doprava** zvol „Silnice / most“, klikni na hlavní silnici a potom na místo poblíž plánované půjčovny.
- Postav parkoviště na políčku těsně vedle nové silnice. Každé má 4 místa; parkoviště musí být propojeno s hlavní silnicí.
- Postav půjčovnu odpovídající druhu trasy nejvýše 5,2 pole od parkoviště. Půjčovna lodí musí být do 2 polí od vody.
- Vytvoř trasu: klikni na její začátek a potom konec. Půjčovna musí být nejvýše 4,2 pole od začátku vodácké či cyklistické trasy, u sjezdovky naopak od jejího konce. Doporučená délka vodácké trasy a sjezdovky je 5–15 polí. U cyklostezky vyber druhý bod 4–23 polí od startu; celý okruh může mít nejvýše 55 úseků.
- Vodáckou trasu plánuj **po proudu** mezi body na řece. Lyžařskou plánuj na sněhu shora dolů.
- U sjezdovky postav půjčovnu a parkoviště u dolní stanice. V Doprava → Lanovka zvol nejprve dolní stanici na sněhu u konce sjezdovky, potom horní stanici u začátku. Stanice musí být nejvýše 2,3 pole od příslušného konce sjezdovky. Lanovka stojí 350 Kč + 55 Kč za pole.
- Když je trasa aktivní, turista si rezervuje místo, přijede autem z jednoho konce hlavní silnice, zaparkuje, dojde k půjčovně, zaplatí a absolvuje trasu. Cyklisté objedou celý okruh, vrátí kolo v půjčovně a dojdou k autu. Lyžaři po návštěvě půjčovny čekají u dolní stanice, vyjedou lanovkou nahoru, sjedou sjezdovku a vrátí se k autu. Na jedné lanovce mohou současně jet až 4 lyžaři; každý zaplatí 75 Kč za vyvezení. Vodáci dojdou k zastávce, počkají na minibus, naloží loď na přívěs a nechají se odvézt do depa. Pak dojdou k vlastnímu autu a odjedou. Parkovací kapacita se uvolní až při odjezdu.
- **Svoz je pro splouvání řeky povinný; jezerní projížďky ho nepotřebují.** V záložce Doprava postav „Dopravní depo“ (850 Kč) u silnice, do 7 polí od půjčovny a 6,2 pole od parkoviště. Potom postav „Svozovou zastávku“ (240 Kč) u silnice, do 4,2 pole od konce vodácké trasy. Obě stavby musí být propojené silnicí.
- Jeden minibus odveze najednou nejvýše 4 osoby a 4 lodě. Když vodáci čekají, vyjede z depa a seskupí cestující na stejné zastávce. Po naložení se otočí a odveze je zpátky. V depu vystupují jednotlivě, každou sekundu jeden. Po posledním vystupujícím může vozidlo vyjet pro další čekající.
- Svoz přináší 65 Kč za každého vodáka po vystoupení v depu; výjezd stojí 15 Kč. Počet jízd, čekající vodáky, naplnění přívěsu a příjmy vidíš v přehledu. Další depo znamená další minibus. Silnice mohou využívat všichni hráči, minibusy a zastávky patří jednotlivým hráčům.
- Příjem se připíše při návštěvě půjčovny, nikoli náhodně v časovém intervalu. Každé 4 sekundy se zaplatí drobné provozní náklady. Kanceláře a penziony zvyšují frekvenci příjezdů.
- V přehledu podnikání uvidíš důvod, proč konkrétní trasa nefunguje, a kapacitu parkování. Kliknutím na parkoviště zjistíš obsazenost a dostupnost po silnici.
- God mode: voda nově vyplňuje prohlubně do výšky přelivu a pokračuje k dolní hraně mapy. Při drobné změně toku se vodácká trasa automaticky přichytí k blízkému novému korytu. Pokud je přesměrování příliš velké, je potřeba trasu přestavět.
- Terén pod budovami a stanicemi lanovek je chráněný. Silnice kopírují upravený terén a nad vodou se zobrazí jako most. Silnice lze společně využívat, parkoviště a příjmy patří jejich majiteli.
- V přehledu hráčů se řadí kanceláře podle kapitálu.

### Ověřený příklad vodáckého areálu
Pro první vodáckou trasu lze použít tyto souřadnice (v detailu mapy se počítají od 1):
1. Půjčovna lodí na 30 / 27.
2. Silnice od 30 / 64 (hlavní silnice) přes 32 / 51, 32 / 37 a 31 / 25 do 30 / 24. Postav každý úsek zvlášť.
3. Parkoviště na 29 / 24.
4. Minibus + přívěs (depo) na 29 / 23.
5. Silniční odbočka od 32 / 37 do 31 / 37.
6. Svozová zastávka na 30 / 38.
7. Vodácká trasa od 31 / 28 do 28 / 39.
Příjezd prvního návštěvníka i svoz chvíli trvají, protože auta a minibus skutečně projíždějí silniční sítí. Příklad je ověřený na neupravené výchozí mapě.

### Ověřený příklad lyžařského areálu
1. Půjčovna lyží na 43 / 38.
2. Silnice od 41 / 64 do 41 / 39.
3. Parkoviště na 42 / 39.
4. Sjezdovka od 46 / 19 do 45 / 37.
5. Lanovka od 45 / 37 do 46 / 19 (opačný směr než sjezdovka).

Na nové střední původní mapě 84 × 84 použij přímo tyto souřadnice (od 1): půjčovna 54 / 47, silnice od 52 / 82 do 52 / 47, parkoviště 53 / 47, sjezdovka 58 / 24 → 57 / 47, lanovka opačně. Na velké mapě 100 × 100: půjčovna 65 / 56, silnice od 63 / 98 do 63 / 56, parkoviště 64 / 56, sjezdovka 70 / 33 → 68 / 56, lanovka opačně.

Bez lanovky nebo parkování s příjezdem není sjezdovka v provozu. Příklady jsou ověřené na neupravené původní krajině.

### Ověřený příklad cyklistického areálu
1. Půjčovna kol na 15 / 34.
2. Silnice od 15 / 64 do 15 / 36.
3. Parkoviště na 16 / 36.
4. Cyklostezka: klikni na start 15 / 34, potom na bod 20 / 35. Návrat se automaticky uzavře.

### Ověřený příklad jezerního areálu
1. Půjčovna lodí na 36 / 53.
2. Silnice od 38 / 64 do 38 / 52.
3. Parkoviště na 37 / 53.
4. V Doprava zvol „Projížďka po jezeře“, klikni na nástup 34 / 53 a potom na bod 28 / 52.

Turisté se automaticky vrátí na původní břeh, vrátí loď a ohodnotí výlet u auta. Příklad nevyžaduje minibus.

## Ovládání
- Kliknutí / tap: výběr místa nebo stavba.
- Tažení: posun kamery.
- Pravé tlačítko + tažení nebo Shift + tažení: otáčení a náklon.
- Kolečko: zoom. Na mobilu také gesto dvěma prsty.
- Tlačítka kamery: otočení, zoom, návrat do výchozího pohledu.
- Esc: zrušení výběru.

## Technické poznámky
- Hra používá vlastní WebGL renderer a procedurálně vytvořené modely.
- Node.js ověřuje akce a spravuje oddělené herní místnosti. Klienti synchronizují stav přibližně po 0,28 s (opakované stavy se nepřekreslují). Server simuluje návštěvníky každých 0,5 s.
- Krajina je výšková síť. Průtok používá priority-flood model pro naplnění prohlubní a navazující přeliv. Nejde o fyzikální simulaci průtoku, objemu, eroze ani časové dynamiky. Sněhová hranice je pevná.
- Herní stav je uložen v paměti serveru; restart serveru jej smaže. Neaktivní místnosti se po 2 hodinách odstraní. Nejde o dlouhodobý persistentní server.
- Hra je prototyp určený pro soukromé hraní, nikoliv veřejnou produkční službu.
- Vyžaduje prohlížeč s povoleným WebGL.

## Automatické testy
```
npm test
```
Testy pokrývají nepřerušené odvodnění po úpravách terénu, silnice a parkoviště, celý cyklus návštěvy včetně svozu, fronty, kapacitu minibusu a přívěsu, povinnou lanovku a celý lyžařský cyklus, oddělené platby, stavění uzavřených cyklookruhů, interpolaci snímků, nepřerušené zastavení a postupnou vykládku minibusu, ekonomiku, skutečné recenze dokončených výletů, jezerní okruh s návratem do půjčovny bez minibusu, validaci změn terénu, statické ikony spokojenosti při odjezdu, ceníky upravované tlačítky, kritičtější recenze, platby podle rezervace, vliv cen a hodnocení na příchody, kolísavou obsazenost a konkurenci mezi hráči, souhrnné a denní statistiky, zvukovou vzdálenost a správu Web Audio, synchronizaci místností, oddělení hráčů a 3D geometrii/kameru (bez živého prohlížeče).
