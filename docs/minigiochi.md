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
| 7 | Morra Cinese (sasso carta forbice) | ✅ (base) |
| 8 | Randomizer (estrazione) | ✅ (base) |
| 9 | Simon | 🔜 |
| 10 | Lucky Marbles | 🔜 |
| 11 | Asta Interattiva | 🔜 |
| 12 | Card Game (alta/bassa, rossa/nera) | 🔜 |
| 13 | Duello | 🔜 |
| 14 | Valutazione Performance (karaoke) | 🔜 |
| 15 | Orologio & Slideshow (pause) | 🔜 |
| 16 | Sito Web a schermo intero | 🔜 |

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
