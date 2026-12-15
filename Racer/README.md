# Adamos Racer v1.5 — Low-poly multiplayer racer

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
- Hostitel může spustit závod pro 1–8 jezdců. Jeden jezdec může trénovat sám.
- W/↑ plyn, S/↓ brzda a zpátečka, A/← a D/→ zatáčení, mezerník nitro. Dotyková zařízení mají virtuální ovladače.
- Projeď tři kola. Mimo asfalt se zpomaluje; brány na okruhu je třeba projet postupně a správným směrem. Po skončení hostitel může spustit odvetu.
- Po prvním dojetí čeká server na ostatní nejvýše 60 s; závod má limit 6 minut. Nedokončené jízdy mají DNF.

## Architektura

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

Verze 1.3: čtyři okruhy — Alpine Loop (hory), Red Canyon (poušť), Frost Pass (sníh), Neon District (noční město). Liší se tvarem, šířkou a prostředím. Server synchronizuje výběr hostitele a používá stejnou geometrii jako minimapa a 3D renderer. Mimo asfalt se mění odpor, rychlostní limit a útlum bočního smyku; na sněhu je slabší řízení. Nitro mimo asfalt nefunguje. Za koly vznikají barevně odlišené 3D částice, vlastní kamera lehce vibruje a okraje obrazovky se zabarví. Částice mají omezený počet. Dekorace krajiny nejsou fyzické překážky; kolize se řeší mezi auty.

Všech 12 automatizovaných testů prošlo: dva skuteční WebSocket klienti (včetně volby tratě a nárazu), průjezd třemi koly na všech čtyřech tratích, kontrola startovních pozic a povrchů, kolize a interpolace. Testy využily lokální kopii ws z Playwrightu; čistá instalace přes npm nebyla ověřena. Projekt nevyžaduje Playwright. Vizuální ověření v prohlížeči a nasazení na Render nebyly provedeny; skutečné FPS nelze potvrdit.

Nejsou zde boti, zvuky, účty, soukromé lobby ani uložené rekordy. Lobby a výsledky jsou pouze v RAM. Po restartu serveru zaniknou. Po přerušení připojení je nutné se znovu připojit; rozehraný závod nelze obnovit. Výkon pro velké množství současných lobby nebyl zátěžově ověřen.

## Zrychlovací a zpomalovací zóny (v1.4)

Každá trať má dvě zelené turbo plošky a dvě červené brzdicí plošky, umístěné střídavě na jedné straně vozovky. Zóny jsou viditelné pouze v 3D světě při závodě, nikoli na minimapě nebo v menu. Najetí středem auta aktivuje efekt automaticky. Turbo přidává až 12 m/s (43,2 km/h) vpřed, po dobu 1,5 s zvyšuje strop rychlosti na 62 m/s (223 km/h) a nepotřebuje nitro. Červená ploška okamžitě odebere 40 % rychlosti, po dobu 1,25 s sníží akceleraci a rychlost postupně míří k 17 m/s (61 km/h); nitro je během ní vypnuté. Efekty se nesčítají. Každá ploška se pro každého hráče aktivuje nejvýše jednou za 2,5 s a pouze při vjezdu, nikoli při stání na ní. Vyjetí mimo asfalt ukončí turbo z plošky. Server rozhoduje o všech účincích; klienti je pouze zobrazují.

## Verze 1.5

Hra se jmenuje Adamos Racer. Všechny čtyři okruhy mají více střídavých zatáček, větší rozměry a 24 kontrolních bran na kolo. Na minimapě a v náhledu v lobby zůstává pouze silueta trati, startovní čára a případně pozice hráčů. Plošky jsou viditelné až při jízdě. Při aktualizaci existující služby na Renderu můžeš ponechat původní jméno služby a URL; není třeba vytvářet nový Blueprint.

Ověření v1.5: 17 automatizovaných testů prošlo, včetně geometrie všech čtyř tratí, simulovaných závodů, přenosu efektů mezi dvěma WebSocket klienty a skrytí plošek v 2D i 3D náhledu (testovací grafické rozhraní bez skutečného GPU). Použita lokální knihovna ws z Playwrightu. Skutečné zobrazení v prohlížeči a nasazení na Render nebyly ověřeny.
