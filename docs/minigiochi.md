# Minigiochi (Moduli Gioco) — schede di riferimento

Ricavate dai testi dell'interfaccia di QuizXpress 8.6. Si replicano **regole, opzioni e flusso**; grafica, suoni e testi sono nostri.
Stato: ✅ fatto · 🔜 da fare

| # | Gioco | Stato |
|---|---|---|
| 1 | Corsa dei Cavalli | ✅ |
| 2 | Calci di Rigore | ✅ |
| 3 | Trova la Pallina (tre campanelle) | ✅ |
| 4 | Ruota della Fortuna | ✅ |
| 5 | Tiro alla Fune | ✅ |
| 6 | Chrono Challenge (cronometro) | ✅ |
| 7 | Morra Cinese (sasso carta forbice) | ✅ |
| 8 | Randomizer (estrazione) | ✅ |
| 9 | Simon | ✅ |
| 10 | Lucky Marbles | ✅ |
| 11 | Asta Interattiva | ✅ |
| 12 | Card Game (alta/bassa, rossa/nera) | ✅ |
| 13 | Duello | ✅ |
| 14 | Valutazione Performance (karaoke) | ✅ |
| 15 | Orologio (pause) | ✅ (slideshow 🔜) |
| 16 | Sito Web a schermo intero | ✅ |
| 17 | Fatto o fake? | ✅ |
| 18 | AI o realtà? | ✅ |
| 19 | Indovina l'anno | ✅ |
| 20 | Quanto costa? | ✅ |
| 21 | Trova le differenze | ✅ |
| 22 | Indovina il luogo (mappa) | ✅ |

## 1. Corsa dei Cavalli
- Opzioni: numero cavalli 4-6, nome di ogni cavallo, punti in palio, durata della corsa, arrivo ravvicinato/distanziato, miniatura posizioni durante la gara.
- Flusso: telefoni "Scegli il tuo cavallo vincente!" → corsa ("Incoraggia il tuo cavallo!": i tocchi spingono il cavallo) → classifica d'arrivo 1°-6° → chi ha scelto il vincitore vince i punti ("Congratulazioni, hai vinto {0} punti!").

## 2. Calci di Rigore
- Zone: A alto sinistra, B alto destra, C basso sinistra, D basso destra, E tiro fuori, F parato. Opzioni: probabilità % di ogni esito, punti per previsione corretta, numero di tiri.
- Flusso: "Dove andrà a finire la palla?" → scelta A-F sul telefono → tiro → "Gol!!!" / "Mancato!!!" → punti a chi ha indovinato.

## 3. Trova la Pallina
- Opzioni: numero coppette, velocità e numero di scambi, round, punti vinti, punti persi, partecipanti (tutti / primi 5-10-20-30), premio (testo/immagine).
- Flusso: la pallina va sotto una coppetta → "Ora guarda attentamente..." mescolamento → "Sotto quale coppetta si trova la pallina?" → rivelazione → "Hai indovinato? Vinci! Hai sbagliato? Perdi!".

## 4. Ruota della Fortuna
- Modalità: estrarre un premio · estrarre un giocatore/squadra · estrarre punti bonus (anche negativi).
- Opzioni: sezioni (premi o punti), partecipanti (tutti / primi N / vincitore dell'ultima domanda), tempo e velocità di rotazione, il giocatore in una certa posizione di classifica può fermare la ruota dal telefono ("Ferma la Ruota!").
- Flusso: "Gira la Ruota!!" → si ferma (a tempo o dal giocatore) → "'{0}' vince {1}!!" / "perde {1} punti".

## 5. Tiro alla Fune
- Due squadre ROSSA e BLU (divise per gruppo o alternate). Opzioni: distanza vittoria, forza trazione, bilanciamento (per membro = equo / per giocatore attivo / nessuno: la squadra più numerosa tira di più), tempo massimo round, numero round, punti alla squadra vincente.
- Flusso: "Preparati alla BATTAGLIA!" → "TIRA!" (ogni pressione tira la fune) → "La squadra ROSSA vince!" / pareggio → punti a ogni membro della squadra vincente.

## 6. Chrono Challenge
- "Quanto è preciso il tuo orologio biologico?" Opzioni: tempo obiettivo (s), secondi oltre l'obiettivo per fermare il cronometro, mostra i giocatori mentre scorre, numero vincitori e punti, bonus al più vicino, ferma quando hanno risposto tutti.
- Flusso: "Conta fino a {N} e premi il pulsante!" → il cronometro parte e poi sparisce → ognuno preme una volta ("Il tuo tempo è registrato!") → "Stop al tempo! Ecco i risultati!" → classifica per distanza dall'obiettivo.

## 7. Morra Cinese
- Modalità: numero di round fisso, oppure Ultimo Uomo (finché ne resta uno). Opzioni: punti per ogni risposta esatta, punti ai sopravvissuti, nascondi eliminati. Tutti contro il banco; "{0} vincono · {1} pareggiano · {2} eliminati".

## 8. Randomizer
- Estrae giocatori o elementi (elenco, intervallo numerico tipo "Blu 1-10", file). Opzioni: quanti estrarre, escludi già estratti, animazione (nomi galleggianti / griglia), punti all'estratto.

## 9. Simon
- 2-6 luci, sequenza iniziale e crescente, velocità sequenza e voto. Modalità: round fissi / ultimo uomo / turni personalizzati. "Osserva attentamente e ricorda la sequenza!" → inserimento sequenza sul telefono → eliminazione di chi sbaglia. Punti per risposta esatta e ai sopravvissuti.

## 10. Lucky Marbles
- Biglia che cade tra pioli (piramide, zig-zag, cerchi) in cestelli A-G con punti. "Dove cadrà la biglia? Prevedi e vinci!" → i giocatori scelgono il cestello (o votano il punto di rilascio) → caduta → punti a chi ha indovinato.

## 11. Asta Interattiva
- Oggetto (titolo, descrizione, immagine), prezzo iniziale, incremento offerta e timer, valuta. Il prezzo sale; "Premi il buzzer per abbandonare l'offerta"; l'ultimo rimasto si aggiudica l'oggetto ("Aggiudicato a {0} per {1}").

## 12. Card Game
- Alta/Bassa ("più alta" / "più bassa o uguale") o Rossa/Nera. Numero carte; chi sbaglia è eliminato; punti ai sopravvissuti; opzione "fai vincere l'ultimo sopravvissuto".

## 13. Duello
- Modalità duello casuale: due giocatori estratti, spara per primo chi preme dopo il "DUELLO!"; chi spara troppo presto perde. Modalità eliminazione: tutti sparano, viene eliminata la percentuale più lenta. Punti al vincitore, penalità al perdente e a chi spara quando non deve.

## 14. Valutazione Performance
- Si sceglie un giocatore/squadra da giudicare (es. karaoke), opzionale video; il pubblico vota (Scarso → Eccellente); media dei voti e punti.

## 15. Orologio & Slideshow
- Conto alla rovescia per le pause con titolo/annuncio, slideshow di immagini, playlist musicale.

## 16. Sito Web
- Mostra a schermo intero un indirizzo web durante il quiz; "Prossimo" passa alla diapositiva successiva.

## 17-20. Sfide a foto e notizie
Nello Studio: scheda **Inserisci → Sfide a foto e notizie**. Usano il motore delle domande normali, con scritte e regole proprie (campo `variant` della domanda).
- **Fatto o fake?** (vero/falso): pulsanti "Fatto" e "Fake" per notizie o curiosità assurde.
- **AI o realtà?** (vero/falso): pulsanti "AI" e "Reale"; si carica la foto come Immagine della domanda.
- **Indovina l'anno** (più vicino vince): si mostra una foto, si scrive l'anno; vincono i 3 più vicini.
  - **Foto a caso**: nello Studio, il pulsante "🎲 Foto d'epoca a caso" pesca da Wikimedia Commons una foto scattata in una grande città del mondo (circa una volta su tre in Italia) con l'anno certo (dal 1900 a oggi, ogni decennio con la stessa probabilità) e imposta da solo l'anno giusto. Scarta documenti, cartoline, monete, foto di nudo e le foto con data incerta ("circa", decenni). Alla soluzione compaiono il luogo (es. "Parigi (Francia)") o la didascalia italiana e i crediti. Controllare sempre a occhio che nella foto non sia stampato l'anno.
- **Quanto costa?** (più vicino vince): unità "€" e regola **senza superarlo** — chi va oltre il prezzo giusto non prende punti. Unità e regola si possono usare anche in qualsiasi domanda "Più vicino vince" (proprietà *Unità di misura* e *Senza superarlo*).
- Da Excel: nella colonna Tipo scrivere "Fatto o fake", "AI o realtà", "Indovina l'anno", "Quanto costa"; nella colonna Corretta "Fatto"/"Fake", "AI"/"Reale", l'anno o il prezzo.

## 21. Trova le differenze
- Immagine della domanda = foto originale; opzione *Foto con le differenze* = copia modificata. Con **Segna sulla foto…** si clicca dove sono le differenze (un clic su un cerchio lo toglie).
- Opzioni: tolleranza del tocco (% della larghezza), tocchi sbagliati concessi, punti tolti per tocco sbagliato.
- Flusso: il maxischermo mostra le due foto affiancate e chi ne ha trovate di più → sul telefono si tocca la foto modificata (cerchio verde = trovata, ✕ = sbagliato) → alla rivelazione compaiono tutte le differenze con quante persone le hanno trovate.
- Punti: i punti della diapositiva divisi per il numero di differenze; ogni differenza vale dal 100% (trovata subito) al 50% (trovata all'ultimo).

## 22. Indovina il luogo
- Immagine della domanda = screenshot del luogo (es. da Google Maps); opzione *Mappa* = la mappa su cui si mette il puntino (Italia, Europa, mondo…). Con **Segna sulla mappa…** si clicca il luogo giusto. Funziona senza internet: la mappa è un'immagine caricata.
- **Luogo a caso in Italia** (pulsante nello Studio): pesca una foto vera con licenza libera da Wikimedia Commons in un punto casuale d'Italia, la salva tra le immagini del programma (senza dati GPS), mette la mappa dell'Italia inclusa (public/mappe/italia.png, confini Natural Earth), segna il punto giusto e scrive il comune più vicino (Wikidata). Internet serve solo in quel momento. Se la foto non piace si preme di nuovo. Autore e licenza si vedono in piccolo alla rivelazione.
- Opzioni: nome del luogo (mostrato alla rivelazione), larghezza della mappa in km (per mostrare le distanze in km), distanza massima per fare punti.
- Flusso: il maxischermo mostra lo screenshot → sul telefono si tocca la mappa (il puntino si può spostare finché c'è tempo) → alla rivelazione la mappa con la stella sul luogo giusto, i puntini di tutti e la classifica per distanza.
- Punti: 100% sul punto esatto, a scendere fino a 0 alla distanza massima.
- Le soluzioni (differenze, luogo giusto) non vengono mai inviate ai telefoni prima della rivelazione.
