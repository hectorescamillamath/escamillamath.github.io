
export type GameStatus = 'IDLE' | 'SETUP' | 'COUNTDOWN' | 'PLAYING' | 'FINISHED';

export type OperationType = 'SUM' | 'SUB' | 'MULT' | 'DIV' | 'POW' | 'ROOT';

export type OperationCategory = 'SUMA' | 'RESTA' | 'MULTIPLICACION' | 'DIVISION' | 'GENERAL';

export interface MathProblem {
  expression: string;
  answer: number;
  type: OperationType;
  difficulty: number;
}

export interface GameResult {
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  history: {
    problem: string;
    type: OperationType;
    userAnswer: number;
    correctAnswer: number;
    isCorrect: boolean;
  }[];
}

export interface RankingEntry {
  name: string;
  score: number;
  date: string;
}

export interface AIReview {
  summary: string;
  strength: string;
  advice: string;
  rank: string;
}
