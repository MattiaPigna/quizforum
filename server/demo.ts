import type { Quiz } from '../src/shared/types';
import { miniDefaults } from '../src/shared/types';

/** Quiz di esempio con tutti i tipi di slide, domande e minigiochi */
export function demoQuiz(): Quiz {
  const now = Date.now();
  return {
    id: 'demo-v3',
    title: 'Quiz di prova (tutti i giochi)',
    createdAt: now,
    updatedAt: now,
    questions: [
      { id: 's1', type: 'info', text: 'Benvenuti!', subtitle: 'Round 1: cultura generale', options: [], correct: 0, timeLimit: 0, points: 0 },
      { id: 'q1', type: 'choice', text: 'Qual è la capitale dell\'Australia?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], correct: 2, timeLimit: 20, points: 1000 },
      { id: 'q2', type: 'truefalse', text: 'Il Monte Bianco è la montagna più alta dell\'Europa occidentale.', options: [], correct: 0, timeLimit: 15, points: 1000 },
      { id: 'q3', type: 'fastest', text: 'FASTEST FINGER! Quante zampe ha un ragno?', options: ['6', '8', '10', '12'], correct: 1, timeLimit: 15, points: 1500 },
      { id: 'q4', type: 'closest', text: 'In che anno è stato lanciato il primo iPhone?', options: [], correct: 0, numericAnswer: 2007, timeLimit: 20, points: 1000 },
      { id: 'q5', type: 'buzzer', text: 'Premi il pulsante e rispondi a voce: chi ha dipinto la Gioconda?', options: [], correct: 0, answerText: 'Leonardo da Vinci', timeLimit: 30, points: 1000, penalty: 250 },
      { id: 's2', type: 'scores', text: 'Classifica di metà serata', options: [], correct: 0, timeLimit: 0, points: 0 },
      { id: 's3', type: 'info', text: 'Minigiochi!', subtitle: 'Tenete pronti i telefoni', options: [], correct: 0, timeLimit: 0, points: 0 },
      { id: 'm1', type: 'tap', text: 'Gara di tap: tocca più veloce che puoi!', options: [], correct: 0, timeLimit: 10, points: 1000 },
      { id: 'm2', type: 'reaction', text: 'Riflessi: tocca appena diventa verde!', options: [], correct: 0, timeLimit: 5, points: 1000 },
      { id: 'm3', type: 'rps', text: 'Sasso carta forbice contro il banco', options: [], correct: 0, timeLimit: 10, points: 1500, rounds: 3 },
      { id: 'm4', type: 'draw', text: 'Estrazione del premio a sorpresa', options: [], correct: 0, timeLimit: 6, points: 500 },
      { id: 'm5', type: 'horse', text: 'Scegli il tuo cavallo vincente!', options: [], correct: 0, timeLimit: 15, points: 1000, mini: miniDefaults('horse') },
      { id: 'm6', type: 'penalty', text: 'Dove andrà a finire la palla?', options: [], correct: 0, timeLimit: 10, points: 500, mini: { ...miniDefaults('penalty'), kicks: 2 } },
      { id: 'm7', type: 'cups', text: 'Sotto quale coppetta si trova la pallina?', options: [], correct: 0, timeLimit: 10, points: 800, mini: miniDefaults('cups') },
      { id: 'm8', type: 'rope', text: 'Tiro alla Fune: ROSSI contro BLU!', options: [], correct: 0, timeLimit: 20, points: 500, mini: miniDefaults('rope') },
      { id: 'm9', type: 'chrono', text: 'Chrono Challenge: conta fino a 10!', options: [], correct: 0, timeLimit: 0, points: 1000, mini: miniDefaults('chrono') },
      { id: 'm10', type: 'wheel', text: 'Ruota della Fortuna per il primo in classifica', options: [], correct: 0, timeLimit: 0, points: 0, mini: miniDefaults('wheel') },
    ],
  };
}
