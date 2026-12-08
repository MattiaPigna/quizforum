import type { Quiz } from '../src/shared/types';

export function demoQuiz(): Quiz {
  const now = Date.now();
  return {
    id: 'demo',
    title: 'Quiz di prova',
    createdAt: now,
    updatedAt: now,
    questions: [
      { id: 'q1', type: 'choice', text: 'Qual è la capitale dell\'Australia?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], correct: 2, timeLimit: 20, points: 1000 },
      { id: 'q2', type: 'truefalse', text: 'Il Monte Bianco è la montagna più alta d\'Europa occidentale.', options: [], correct: 0, timeLimit: 15, points: 1000 },
      { id: 'q3', type: 'fastest', text: 'FASTEST FINGER! Quante zampe ha un ragno?', options: ['6', '8', '10', '12'], correct: 1, timeLimit: 15, points: 1500 },
      { id: 'q4', type: 'closest', text: 'In che anno è stato lanciato il primo iPhone?', options: [], correct: 0, numericAnswer: 2007, timeLimit: 20, points: 1000 },
      { id: 'q5', type: 'buzzer', text: 'Premi il pulsante e rispondi a voce: chi ha dipinto la Gioconda?', options: [], correct: 0, answerText: 'Leonardo da Vinci', timeLimit: 30, points: 1000, penalty: 250 },
    ],
  };
}
