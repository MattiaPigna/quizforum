# ForumQuiz

Quiz dal vivo per serate ed eventi: il **maxischermo** mostra le domande, i giocatori rispondono dal **telefono** usato come pulsantiera, il presentatore guida tutto dalla **regia**. Funziona in **rete locale, senza internet**.

## Come funziona

```
 telefoni ──Wi-Fi locale──► [ PC con ForumQuiz ] ──► proiettore
                             server + regia + maxischermo
```

- **Server locale** (Node): tiene la partita in memoria, salva profili, quiz e risultati su file JSON.
- **Telefono** (`/play`): pagina web, nessuna app da installare. Login con **nickname + PIN personale a 6 cifre**.
- **Maxischermo** (`/show`): sala d'attesa con QR, domande, timer, rivelazione, classifica, podio.
- **Regia** (`/regia`): avvio quiz, avanti/pausa/+10 s, giudizio buzzer, punti manuali, rimozione giocatori, reset PIN.
- **Editor** (`/editor`): crea e modifica i quiz, carica immagini.

## Tipi di domanda

| Tipo | Regola |
|---|---|
| Scelta multipla | 2–6 risposte. Punti: base × velocità (100% → 50%) × bonus serie (+10% a risposta giusta consecutiva, max +50%) |
| Vero o falso | Come sopra |
| Fastest finger | Vince solo il primo che risponde giusto |
| Buzzer | Il primo che preme risponde a voce; la regia giudica. Se sbaglia: penalità e tocca al successivo |
| Più vicino vince | Numero libero; i 3 più vicini prendono 100% / 60% / 30%. Facoltativi: unità (es. €) e regola "senza superarlo" |

Sfide a foto e notizie (varianti delle domande): **Fatto o fake?**, **AI o realtà?**, **Indovina l'anno**, **Quanto costa?**. Minigiochi a tocco su immagine: **Trova le differenze** e **Indovina il luogo** (puntino su una mappa caricata, funziona offline). Dettagli in `docs/minigiochi.md`.

## Sicurezza e affidabilità

- PIN salvato solo come hash (scrypt + salt), mai in chiaro. 5 tentativi sbagliati = blocco di 5 minuti. PIN banali rifiutati.
- Sessione in **cookie HttpOnly** (non leggibile da JavaScript). Nuovo login = le sessioni vecchie del profilo vengono invalidate (telefono perso).
- **Una sola connessione per profilo**: se il profilo si apre su un altro telefono, il primo viene scollegato.
- **Riconnessione automatica** con reinvio delle risposte non confermate. Risposte doppie ignorate.
- **Fastest finger equo**: ogni telefono sincronizza l'orologio col server; il tempo dichiarato può anticipare l'arrivo di massimo 1,5 s.
- **Istantanea a fine domanda**: se il programma si chiude, al riavvio la partita riprende dall'ultima classifica.
- Maxischermo e regia protetti da una chiave casuale generata a ogni avvio.

## Sviluppo

```bash
npm install
npm run dev:server   # server su :8080 (stampa i link con la chiave)
npm run dev:client   # Vite su :5173 con proxy verso il server
```

## Uso senza Electron

```bash
npm run build
npm start            # stampa i link di regia, maxischermo, editor e telefoni
```

## Programma Windows (.exe)

```bash
npm run app          # avvia l'app Electron (regia + maxischermo sul secondo schermo)
npm run dist         # crea l'installer in release/
```

## Test di carico

```bash
FQ_HOST_KEY=test npm start
node scripts/loadtest.mjs 300 8080   # 300 telefoni simulati giocano il quiz di prova
```

Risultato misurato: 300 giocatori, conferma risposta in 12 ms (95° percentile).

## Struttura

```
server/       server locale: store (JSON), auth (PIN), game (motore), index (HTTP + WebSocket)
electron/     finestre dell'.exe
src/shared/   tipi e protocollo condivisi
src/client/   React: play (telefono), show (maxischermo), regia, editor
scripts/      test di carico e strumenti
```
