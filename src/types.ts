// === Quiz Data ===
export type QuestionType = "multiple" | "truefalse" | "shortanswer";

export interface QuizQuestion {
  text: string;
  type: QuestionType;
  imageUrl?: string;
  options: string[];
  correctIndex: number;
  timeLimit: number; // seconds
  points?: number; // 1 = normal, 2 = double
}

export interface Quiz {
  title: string;
  questions: QuizQuestion[];
  maxPlayers?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
}

// === Game State ===
export type GamePhase = "lobby" | "starting" | "question" | "results" | "leaderboard" | "finished";

// === DTOs ===
export interface GameQuestionDTO {
  questionIndex: number;
  totalQuestions: number;
  text: string;
  type: QuestionType;
  imageUrl?: string;
  options: string[];
  timeLimit: number;
  points: number;
}

export interface QuestionResultDTO {
  questionIndex: number;
  totalQuestions: number;
  questionText: string;
  options: string[];
  correctIndex: number;
  answerCounts: number[];
  totalAnswers: number;
  totalPlayers: number;
  playerResult: {
    answered: boolean;
    selectedIndex: number | null;
    correct: boolean;
    pointsEarned: number;
    totalScore: number;
    streak: number;
  };
}

export interface LeaderboardEntry {
  nickname: string;
  score: number;
  rank: number;
  isMe: boolean;
  streak: number;
  lastCorrect: boolean;
}

// === Socket Events ===
export interface ServerToClientEvents {
  "game:lobby": (data: {
    code: string;
    isHost: boolean;
    players: string[];
    quizTitle: string;
    questionCount: number;
  }) => void;
  "game:player-joined": (data: { nickname: string; playerCount: number }) => void;
  "game:player-left": (data: { nickname: string; playerCount: number }) => void;
  "game:starting": (data: { countdown: number }) => void;
  "game:question": (data: GameQuestionDTO) => void;
  "game:answer-count": (count: number) => void;
  "game:question-result": (data: QuestionResultDTO) => void;
  "game:leaderboard": (data: {
    rankings: LeaderboardEntry[];
    questionIndex: number;
    totalQuestions: number;
  }) => void;
  "game:finished": (data: { rankings: LeaderboardEntry[] }) => void;
  "game:not-found": () => void;
  "game:error": (message: string) => void;
}

export interface ClientToServerEvents {
  "game:create": (quiz: Quiz, callback: (code: string) => void) => void;
  "game:join": (data: { code: string; nickname: string }) => void;
  "game:start": () => void;
  "game:answer": (answer: number | string) => void;
  "game:next": () => void;
  "game:skip": () => void;
  "game:sync": () => void;
  "game:restart": () => void;
  "game:leave": () => void;
}
