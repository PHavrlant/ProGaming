# NIGHTSHIFT: Outbreak v1.2

Originální 3D low-poly survival FPS pro prohlížeč, pro 1–6 hráčů. Hra je kooperativní, server drží autoritativní herní stav. Žádné převzaté mapy, grafika, hudba ani postavy z jiné hry.

## Spuštění na počítači

Vyžaduje Node.js 22+ (doporučeno 24 LTS).

```bash
npm ci
npm start
```

Otevři http://localhost:3000. Ve dvou oknech prohlížeče můžeš vytvořit a vyzkoušet společnou místnost. Pro přístup z jiného počítače ve stejné síti použij IP adresu serveru a port 3000 (případně povol port ve firewallu). Neotvírej samotné index.html – server je nutný.

## Nasazení na Render.com

1. Rozbal ZIP. Všechny soubory včetně `package.json`, `render.yaml` a `public/` nahraj do kořene nového GitHub repozitáře.
2. V Render vytvoř **New → Blueprint**, připoj repozitář a potvrď konfiguraci z `render.yaml`. Případně vytvoř **New → Web Service** a nastav:
   - Runtime: Node
   - Build Command: `npm ci`
   - Start Command: `npm start`
   - Health Check Path: `/health`
3. Po nasazení otevři přidělenou adresu `https://<nazev>.onrender.com`. Pošli ji kamarádům a sdílej kód místnosti.

Server používá `process.env.PORT`, poslouchá na `0.0.0.0`, a WebSocket používá stejnou adresu a port jako web (na HTTPS automaticky wss://). Není potřeba databáze, osobní API klíč ani zvláštní WebSocket služba. Pro tento prototyp používej **jednu instanci**, nikoli více replik. Lobby a utkání jsou v RAM; po restartu služby zmizí. Bezplatná instance může za neaktivity usnout a první požadavek může trvat déle.

## Jak hrát

- Vyplň jméno (callsign) a název operace. Create Lobby otevře lobby.
- Veřejné lobby je v seznamu. Soukromé lobby se připojuje zadáním šestimístného kódu. Jedna místnost má max. šest hráčů.
- Host může startovat sám nebo po potvrzení Ready ostatními hráči.
- Pět postupně náročnějších vln. První vlna má výhradně základní Driftery, bez střeleckých zombie.
- Ve druhé vlně přichází rychlý Skitter, skákající Springjack (skutečná výška a zásahy ve vzduchu) a střelecký Raider. Ve třetí přibývá pomalejší zelený Sporecaster a silný Crusher.
- Ve čtvrté vlně se objeví Berserker: mohutný nepřítel se 460 HP, který se při zranění rozzuří, připraví se na výpad, pak se rychle rozběhne zamknutým směrem. Výpad lze uhnutím minout, zastaví ho překážka a může poškodit zavařené dveře. Každého přeživšího zasáhne nanejvýš jednou během jednoho výpadu.
- V páté vlně nastupuje Warden: 3200 HP v sólu, dalších 800 HP za každého spoluhráče (7200 HP při šesti hráčích), tři fáze při 100/60/25 % HP. Má silné údery, výpady, varovanou plošnou rázovou vlnu a ve druhé a třetí fázi energetické salvy. Červeně/oranžová vizuální výstraha dává prostor uhnout nebo se schovat za překážku. Fáze zvyšují rychlost a poškození. Boss má vlastní ukazatel HP.
- Odstřelovací puška WATCHMAN-5 je v obchodě za 350 kreditů, má pět ran v zásobníku, 35 náhradních, poškození 180 na tělo a 3× optiku. Pravé tlačítko myši (držet) nebo Q (přepnout) zapíná optiku; při míření je pohyb i citlivost myši pomalejší. Po přebití lze mířit znovu. Na mobilu slouží tlačítko ZOOM.
- Na mapě jsou průchozí Research Lab a Maintenance Bay. Každá budova má střechu, vybavení a dva posuvné bezpečnostní vstupy. Dveře začínají otevřené.
- U dveří stiskni E pro otevření/zavření. Drž F pro svaření (automaticky zavře volný průchod), drž V pro odstranění svarů. Ukazatel struktury a svaru se zobrazí v blízkosti dveří. Zombie mohou svar a dveře poškodit nebo prorazit. Zničené dveře se po vlně obnovují otevřené. Dveře nelze zavřít přímo na hráče nebo zombie.
- Každý hráč začíná se třemi granáty. G hodí granát směrem pohledu, po krátké době vybuchne. Granát může poškodit více zombie a oslabit dveře; stěny a zavřené dveře výbuch stíní. Přátelská palba granáty je vypnutá. Po každé vlně získáš jeden granát (maximum 3), plné doplnění stojí 40 kreditů v obchodě.
- Mezi vlnami získáš kredity a máš omezenou dobu na nákup munice, zbraně nebo léčení. Padlý spoluhráč se vrátí při další vlně, pokud tým přežije. Pokud padnou všichni, zápas končí.
- Host může z výsledků vrátit celý tým do lobby.

### Ovládání

| Ovládání | Akce |
|---|---|
| WASD / šipky | Pohyb |
| Myš | Míření |
| Levé tlačítko | Střelba (drž pro automatickou) |
| Shift | Sprint |
| Pravé tlačítko myši (držet) / Q (přepnout) | 3× optika u odstřelovací pušky |
| R | Přebití |
| G | Hod granátu |
| E | Otevření / zavření dveří v dosahu |
| F (držet) | Svařování dveří |
| V (držet) | Odstraňování svaru |
| B | Otevření obchodu mezi vlnami |
| Esc | Uvolnění myši |

Na telefonu/tabletu slouží levý virtuální joystick k pohybu, pravou částí se rozhlíží, tlačítko FIRE střílí, R přebíjí a G hází granát. U dveří se zobrazují samostatná tlačítka DOOR, WELD a CUT. Pro nejlepší zážitek doporučujeme klávesnici, myš a desktopový prohlížeč s WebGL 2.

## Technické informace

- Node.js + WebSocket (ws), Three.js, HTML/CSS/JS.
- Klient i server sdílí rozměry a překážky mapy.
- Server ověřuje pohyb, kolize, munici, zásahy, kredity, vlny a nákupy. Server simuluje i stav dveří, svařování, destrukci, granáty a projektily nepřátel; klienti dostávají stav i efekty.
- Server simuluje herní stav 30× za sekundu, sdílí snímky 15× za sekundu; klient interpoluje modely.
- Všechny vizuály jsou procedurální geometrie a zvuky jsou generované pomocí Web Audio API. Není nutné připojovat žádný CDN.
- Maximálně 40 místností a 150 připojených klientů; výkon při velké zátěži nebyl ověřen.
- Verze 1.2: jedna rozšířená mapa, čtyři střelné zbraně, osm typů nepřátel, pět vln, bez trvalých účtů/žebříčku, bez hlasového chatu a bez obnovy zápasu po odpojení. Herní vyvážení se může upravovat.

## Test

```bash
npm test
```

Šestnáct automatických testů pokrývá HTTP, lobby, synchronizaci dvou klientů, nákup, střelbu, přebití, průchod do interiéru, otevření/zavření a svařování dveří, ničení dveří zombie, granáty, stínění výbuchu, dva typy střeleckých zombie, synchronizaci granátů, složení vln, skutečné skoky včetně zásahů ve vzduchu, výpady, kolize výpadů se zavařenými dveřmi, škálování a fáze bosse a odstřelovací pušku. Testy spouští vlastní lokální server; nepotřebují další závislosti.
