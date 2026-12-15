# Adamos Racer v2.1 — Low-poly multiplayer racer

3D arkádový závod přímo v prohlížeči. Bez externích 3D modelů, CDN, databáze nebo API klíčů. Grafiku generuje čisté JavaScript/WebGL; Node.js a knihovna ws poskytuje statické soubory a WebSocket server.

## Nasazení na Render

1. Rozbal ZIP. V GitHubu vytvoř nový repozitář a nahraj **obsah složky** `adamos-racer` do jeho kořene (`server.js`, `public`, `package.json`, `render.yaml` atd.).
2. V Render Dashboardu vyber **New → Web Service** a propoj GitHub repozitář.
3. Nastav:
   - Runtime: **Node**
   - Build Command: `npm install --omit=dev`
   - Start Command: `node server.js`
   - Instance Type: **Free** (na hraní s přáteli / testování)
   - Health Check Path: `/health`
4. Zvol Deploy Web Service. Po úspěšném nasazení otevři přidělenou adresu `https://…onrender.com`. Stejnou adresu pošli kamarádům.

Alternativa: **New → Blueprint**, vyber repozitář; Render načte `render.yaml`. Název služby lze upravit. Použij jen jeden serverový proces / jednu instanci, protože stav lobby je v RAM. Nevol Static Site — multiplayer vyžaduje server.

Dokumentace: https://render.com/docs/web-services a https://render.com/docs/websocket

## Lokální spuštění (Windows)

V terminálu otevři složku projektu. Potřebuješ Node.js 22.x a npm. Stejné příkazy fungují na Windows, Linuxu i macOS.

```bash
npm install
npm start
```

Alternativně po instalaci spusť `node server.js`.

Otevři `http://localhost:8000`. Ve druhé záložce nebo v jiném prohlížeči otevři stejnou adresu a připoj se do lobby. Samotné otevření `index.html` ze souboru nestačí. Server využívá proměnnou `PORT` na Renderu (lokálně port 8000).

## Jak hrát

- Vytvoř lobby, zkopíruj kód nebo odkaz, případně vstup do veřejné lobby.
- Hostitel vybírá trať v lobby; všichni hráči vidí stejný výběr a náhled. Mezi závody lze trať změnit.
- Hostitel může spustit závod pro 1–8 jezdců, včetně až 7 AI soupeřů. V lobby nastav počet AI; boti obsazují startovní místa, takže před příchodem dalších lidí případně jejich počet sniž.
- W/↑ plyn, S/↓ brzda a zpátečka, A/← a D/→ zatáčení. Na mobilu se plyn drží automaticky; podržení levé nebo pravé poloviny obrazovky zatáčí, po uvolnění jede auto rovně.
- Projeď tři kola. Mimo asfalt se zpomaluje, ale samotné vyjetí z trati kolo neruší. Pro uznání kola projeď dva modré checkpointy postupně a správným směrem a následně cílovou čáru. Po skončení hostitel může spustit odvetu.
- Po prvním dojetí čeká server na ostatní nejvýše 60 s; závod má limit 6 minut. Nedokončené jízdy mají DNF.

## Architektura

- `ai.js`: serverové řízení AI soupeřů, kteří používají stejné vstupy, fyziku a kontrolní brány jako lidé.
- `server.js`: autoritativní simulace 60 Hz, stav závodu přibližně 30 Hz, WebSocket `/ws`, `/health`, lobby, hostitel, odpojení hráčů, omezení velikosti a počtu zpráv.
- `public/index.html`, `style.css`, `game.js`: české uživatelské rozhraní, vstupy, minimapa, klientská interpolace, lobby, výsledky.
- `public/interpolation.mjs`: časově označené snímky serveru, adaptivní zásobník přibližně 85–180 ms, plynulé vykreslování mezi snímky, interpolace úhlů. Bez extrapolace skrz možné nárazy.
- `public/tracks.mjs`: společná geometrie a parametry povrchů čtyř tratí pro klient i server.
- `public/render.js`: vlastní WebGL renderer, low-poly modely, procedurální okruh a krajina, kamera za autem.
- `render.yaml`: konfigurace pro Render.
- `test/server.test.js`: integrační WebSocket test, simulovaný průjezd třemi koly, testy kolizí a interpolace při 120 Hz.

Spuštění serverových testů ze složky projektu:

```bash
npm test
```

## Stav a omezení

Verze 1.2 přidává serverové kolize aut: orientované obdélníkové hitboxy, oddělení překrývajících se aut, přenos hybnosti, mírný odraz a boční smyk, který postupně tlumí přilnavost. Dokončivší auta neblokují cílovou čáru. Nejde o simulaci deformace karoserie ani přesnou fyziku pneumatik.

Pohyb se nyní vykresluje přes `requestAnimationFrame` pomocí časové interpolace snímků serveru. Kamera sleduje interpolovanou pozici, otáčení je vyhlazené, HUD se aktualizuje méně často a změny ovládání se odesílají ihned. Zásobník zvyšuje vizuální latenci přibližně o 85–180 ms; klientská predikce není implementována. Při dlouhém výpadku sítě se pohyb zastaví na posledním známém snímku. Skutečné FPS závisí na zařízení a prohlížeči.

Verze 1.3: čtyři okruhy — Alpine Loop (hory), Red Canyon (poušť), Frost Pass (sníh), Neon District (noční město). Liší se tvarem, šířkou a prostředím. Server synchronizuje výběr hostitele a používá stejnou geometrii jako minimapa a 3D renderer. Mimo asfalt se mění odpor, rychlostní limit a útlum bočního smyku; na sněhu je slabší řízení. Za koly vznikají barevně odlišené 3D částice, vlastní kamera lehce vibruje a okraje obrazovky se zabarví. Částice mají omezený počet. Dekorace krajiny nejsou fyzické překážky; kolize se řeší mezi auty.

Všech 12 automatizovaných testů prošlo: dva skuteční WebSocket klienti (včetně volby tratě a nárazu), průjezd třemi koly na všech čtyřech tratích, kontrola startovních pozic a povrchů, kolize a interpolace. Testy využily lokální kopii ws z Playwrightu; čistá instalace přes npm nebyla ověřena. Projekt nevyžaduje Playwright. Vizuální ověření v prohlížeči a nasazení na Render nebyly provedeny; skutečné FPS nelze potvrdit.

Nejsou zde účty, soukromé lobby ani uložené rekordy. Lobby a výsledky jsou pouze v RAM. Po restartu serveru zaniknou. Po přerušení připojení je nutné se znovu připojit; rozehraný závod nelze obnovit. Výkon pro velké množství současných lobby nebyl zátěžově ověřen.

## Zrychlovací a zpomalovací zóny (v1.4)

Každá trať má dvě zelené turbo plošky a dvě červené brzdicí plošky, umístěné střídavě na jedné straně vozovky. Zóny jsou viditelné pouze v 3D světě při závodě, nikoli na minimapě nebo v menu. Najetí středem auta aktivuje efekt automaticky. Turbo přidává až 12 m/s (43,2 km/h) vpřed, po dobu 1,5 s zvyšuje strop rychlosti na 62 m/s (223 km/h). Červená ploška okamžitě odebere 40 % rychlosti, po dobu 1,25 s sníží akceleraci a rychlost postupně míří k 17 m/s (61 km/h). Efekty se nesčítají. Každá ploška se pro každého hráče aktivuje nejvýše jednou za 2,5 s a pouze při vjezdu, nikoli při stání na ní. Vyjetí mimo asfalt ukončí turbo z plošky. Server rozhoduje o všech účincích; klienti je pouze zobrazují.

## Verze 1.5

Hra se jmenuje Adamos Racer. Všechny čtyři okruhy mají více střídavých zatáček, větší rozměry a 24 kontrolních bran na kolo. Na minimapě a v náhledu v lobby zůstává pouze silueta trati, startovní čára a případně pozice hráčů. Plošky jsou viditelné až při jízdě. Při aktualizaci existující služby na Renderu můžeš ponechat původní jméno služby a URL; není třeba vytvářet nový Blueprint.

Ověření v1.5: 17 automatizovaných testů prošlo, včetně geometrie všech čtyř tratí, simulovaných závodů, přenosu efektů mezi dvěma WebSocket klienty a skrytí plošek v 2D i 3D náhledu (testovací grafické rozhraní bez skutečného GPU). Použita lokální knihovna ws z Playwrightu. Skutečné zobrazení v prohlížeči a nasazení na Render nebyly ověřeny.

## Verze 1.6 — AI soupeři

Hostitel v lobby nastaví počet AI soupeřů od 0 do 8 minus počet skutečných hráčů. AI mají vlastní barvy a jména, označení AI v lobby, pořadí a výsledcích. Mezi závody je lze přidávat a odebírat. Boti jedou po všech čtyřech okruzích, upravují rychlost podle zatáček, volí závodní stopu s ohledem na plošky a pokoušejí se vyhnout pomalejším vozům. Nejsou řízeni jazykovým modelem, nepotřebují API ani další závislosti. Používají stejné vstupy, fyziku, kolize a kontrolní brány jako lidé. Pokud poslední člověk odejde, server lobby včetně botů odstraní.

Ověření v1.6: všech 22 automatizovaných testů prošlo, včetně závodu se sedmi AI a stojícím lidským vozem na každé ze čtyř tratí a integračního WebSocket testu přidávání, odebírání, limitu, přenosu stavu, hostitelských práv, odvety a odstranění opuštěné lobby. Použita lokálně dostupná knihovna ws z Playwrightu. Skutečné grafické zobrazení, instalace z npm a nasazení na Render nebyly ověřeny.

## Verze 1.7 — rychlejší AI

Vyšší cílové tempo 44–51,5 m/s, přesnější řízení, vyšší rychlost v zatáčkách, častější použití nitra a mírnější brzdění při předjíždění. Limity motoru, nitra, kolize a povrchy zůstávají společné pro všechny hráče.

Průměrný čas tříkolového závodu se sedmi AI a stojícím lidským autem (deterministická simulace 60 Hz): Alpine 64,75 → 46,73 s; Red Canyon 69,31 → 51,96 s; Frost Pass 67,50 → 46,15 s; Neon District 74,36 → 52,22 s. Všech 28 botů dokončilo závod. Testy mají nově limit průměrného času pro každou trať.

Ověření v1.7: všech 22 testů prošlo s lokálně dostupnou knihovnou ws z Playwrightu. Skutečné zobrazení v prohlížeči a nasazení na Render nebyly ověřeny.

## Verze 1.8 — zvuky a rychlejší AI

- AI má individuálně laděné tempo, rychlost v zatáčkách a využití nitra podle tratě. Průměrné časy tří kol (stejná simulace 7 AI + stojící hráč): Alpine 46,73 → 45,44 s; Red Canyon 51,96 → 49,42 s; Frost Pass 46,15 → 45,76 s; Neon District 52,22 → 51,47 s. Bez změny fyziky hráče.
- `public/audio.mjs`: procedurální Web Audio, motor podle rychlosti a plynu, okolní motory se stereo směrem, smyk, povrch, náraz, plošky, odpočet a cílový signál. Zvuk se aktivuje po interakci uživatele; přepínač Zvuk: ON/OFF v záhlaví si pamatuje volbu v prohlížeči. Bez externích zvukových souborů.
- Server posílá počítadlo a sílu nárazu a boční smyk pro zvukové efekty.
- Ověření: 25 automatizovaných testů (ws z místní instalace Playwrightu; audio se simulovaným AudioContext). npm registr nebyl dostupný. Poslech skutečného zvuku a nasazení na Render nebyly ověřeny.

## Verze 1.9 — počítání kol a checkpointy

Původních 24 skrytých kontrolních bran nahrazují dva viditelné checkpointy (plus start/cíl). Krátké vyjetí mimo asfalt nezablokuje kolo, pokud hráč projede oba checkpointy a cíl správným směrem a v pořadí. Při průjezdu cílem bez obou checkpointů se kolo nepřičte a začíná nový pokus o totéž kolo. Server kontroluje průsečík skutečného pohybu s čárou checkpointu; projetí vedle ní nebo proti směru se nepočítá. Na závodní minimapě jsou checkpointy označeny 1 a 2; v HUD je jejich počet a další cíl. Turbo/zpomalovací plošky zůstávají na minimapě i v menu skryté.


## Verze 2.0 — rychlejší AI a závodní hudba

- Individuální ladění AI pro každou trať: změna předvídání zatáček, závodní stopy a využití nitra. Stejná fyzika, rychlostní limity a checkpointy jako u hráčů. Průměrné časy tří kol (7 AI + stojící lidské auto, simulace 60 Hz): Alpine 45,44 → 44,95 s; Red Canyon 49,42 → 47,19 s; Frost Pass 45,76 → 44,90 s; Neon District 51,47 → 49,01 s. Všech 28 AI dokončilo závod bez vyjetí z asfaltu.
- Originální elektronická závodní hudba (150 BPM, 25,6 s, stereo WAV) je součástí projektu v `public/race-theme.wav`. Modul `public/music.mjs` přehrává smyčku přes Web Audio API po startu závodu, zastavuje při dojetí, opuštění závodu nebo skrytí karty. Před startem zůstává slyšitelný odpočet. Přepínač Hudba: ON/OFF je nezávislý na Zvuk: ON/OFF a pamatuje si volbu v localStorage. První interakce uživatele odemyká zvuk. Žádné externí hudební služby, nové npm závislosti ani změny Render konfigurace.
- Ověření: všech 35 automatizovaných testů prošlo (WebSocket s místním exportem ws z Playwrightu; audio se simulovaným AudioContext). Skutečný poslech a nasazení na Render nebyly ověřeny.

## Verze 2.1 — mobilní řízení
Ruční nitro bylo odstraněno z fyziky, síťového protokolu, AI, rozhraní i ovládání. Turbo plošky zůstávají. Normální rychlostní limit 40 m/s zůstává stejný pro lidi i AI. Mobilní ovládání aktivuje plyn po startu závodu; dotyk kdekoli vlevo/vpravo zatáčí, posun prstu přes střed přepne směr. Tlačítka rozhraní zůstávají funkční. Při ztrátě focusu nebo skrytí stránky se vstupy vynulují.
