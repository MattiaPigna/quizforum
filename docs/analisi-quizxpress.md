# Analisi funzionale di QuizXpress 8.6 (riferimento per ForumQuiz)

Fonte: interfaccia di Quiz Studio, testi dell'interfaccia in italiano, note di rilascio, impostazioni installate.
Si replica il **funzionamento e l'organizzazione**, non codice, grafica, icone, suoni o marchio.

## Programmi
| QuizXpress | ForumQuiz | Ruolo |
|---|---|---|
| Quiz Studio | Studio (`/editor`) | Crea il quiz come una presentazione |
| Quiz Setup | Impostazioni (regia) | Impostazioni globali dello show |
| Quiz Show | Maxischermo (`/show`) | Riproduce il quiz sul proiettore |
| Director | Regia (`/regia`) | Pannello del presentatore |
| buzzerpad.com | Telefono (`/play`) | Pulsantiera |

## Studio: struttura della finestra
- **Ribbon** con schede: File · Home · Inserisci · Domanda · Design · Vista · Quiz Show
  - Home: Appunti, Font, Testo, Riempi, Allineamento & Dimensione, Modifica (Trova), Procedure guidate (Quiz Wizard, Generatore AI), Strumenti (Opzioni, Traduci, Mescola, Tabelloni, Avanzate)
- **Sinistra**: miniature numerate delle diapositive (1 Q1, 2 Q2…), pulsante **+**, zoom miniature, round comprimibili
- **Centro**: editor WYSIWYG della diapositiva 16:9 (domanda in alto, immagine a sinistra, risposte A-B-C-D a destra; ✓ sulla risposta corretta)
- **Destra**: pannello proprietà con ricerca e sezioni comprimibili

## Tipi di diapositiva (Inserisci)
Domanda · Domanda Test (non cambia i punteggi) · Domanda di Abbinamento · Regole Maggioranza · Ultimo Uomo (elimina chi sbaglia) · Scommessa · Speed Round · Audience Response (sondaggio) · Demografica (gruppi) · Tabellone (slide passiva: immagini/video) · Fine Round (azioni speciali) · Modulo Gioco (minigioco) · Round Tabellone Trivia (tipo Jeopardy) · Round Trivia Ladder (tipo Milionario) · Round Trivia Bingo · Trivia Feud · Word Game / Word Wheel

**Tipologia input** della domanda: scelta multipla, dito più veloce, buzzer, numero (Nearest Wins), testo, lettera, ordine.

## Proprietà della diapositiva (pannello destro)
- **Diapositiva**: Tipo, Modalità Mescola, Diapositiva nascosta, Note, Categoria, Argomento, Lingua, Stile, Transizione
- **Tempistica**: Tempo Risposta, Ritardo Risposte, Ritardo tra le Risposte, Modalità Countdown, Disattiva Audio Countdown, Modalità Timer, Nascondi il Countdown, Countdown durante animazione
- **Risposte**: Tutti Rispondono, Limite Risposte, Risposta Rivedibile, Risposte Corrette Multiple, Modalità Risposta, Tentativi di Risposta, Escludi se sbagliata/corretta, Continua dopo risposta corretta, Tempo Risposta Buzzer
- **Punti**: Punti a inizio tempo, Punti a fine tempo, Punti Penalità iniziali/finali, Punti Nessuna Risposta, Ruba punti
- **Bonus Velocità**: Punti Bonus 1°/2°/3°, Max bonus per giocatore
- **Riscontro**: Mostra Risposta Corretta, Nessun Feedback Individuale, Nascondi risposte
- **Flusso**: Diapositiva successiva, Tempo Auto Avanzamento, Avanzamento a fine audio/video
- **Sfondo**: colori sfumatura, immagine, video
- **Audio**: musica con inizio/fine, dissolvenza, ripeti, volume, replay
- **Animazione**: entrata domanda, entrata risposte, ordine risposte, rivelazione testo
- **Dispositivi mobili**: nascondi su mobile, immagine per mobile
- **Modulo Gioco**: titolo e configurazione del minigioco

## Director (comandi)
Prossimo (Spazio) · Concludi Domanda · Avvia/Interrompi Countdown (P) · Modifica Tempo · La risposta è esatta (Y) / errata (N) · Mostra Grafico (C) · Mostra Grafico Gruppi (G) · Mostra Punteggi (S) · Griglia delle Risposte (A) · Mostra Corretta/Errata · Mostra Risposta Scelta · Punteggi Round / Vincitori Round · Annulla Ultima Domanda · Vai alla Domanda · Vai alla Fine · Riavvia Quiz · Modifica Domanda (durante lo show) · Modifica Punteggi · Punteggio Manuale · Aggiungi/Elimina/Escludi Giocatore · Lucky Winner(s) · Mostra Codice QR · Chat · Pollice su/giù

## Quiz Setup (impostazioni globali)
- Sequenza di fine domanda (configurabile, riordinabile): Mostra risposta corretta → Gestisci bonus → Conteggio corrette/errate → Mostra punteggi → Mostra grafico → Griglia giuste/sbagliate → Prossima domanda
- Avanzamento automatico (+ ritardo), riavvio automatico
- Classifica: presentazione a scorrimento o passo-passo, partenza dall'ultimo posto, velocità, top 3 a schermo intero, suono rivelazione top 3, classifica finale classica o a rivelazione
- Squadre e gruppi, nomi anonimi, moderazione nomi
- Suoni: countdown, fine countdown, corretto/errato, buzzer per squadra, musica di sottofondo, sigla di benvenuto, musica punteggi
- Mobile: abilita pulsantiere mobili, immagini sui telefoni, qualità immagini, gruppi mobili
- Risposta rivedibile, domande casuali, conto alla rovescia 3-2-1, aiuto al presentatore

## Minigiochi (Moduli Gioco)
Corsa dei cavalli · Rigori · Bicchieri e pallina · Sasso carta forbice · Ruota della fortuna · Estrazione (Randomizer) · Tiro alla fune · Simon dice · Palline fortunate · Asta · Carte · Duelli · Karaoke · Cronometro · Orologio · Sito web
