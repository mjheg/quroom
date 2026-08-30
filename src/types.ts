export interface Question {
  id: string;
  text: string;
  authorName: string; // "Anonymous" or custom
  votes: number;
  votedBy: Set<string>; // socket ids who voted
  answered: boolean;
  pinned: boolean;
  timestamp: number;
}

// Serialized version (for sending over socket)
export interface QuestionDTO {
  id: string;
  text: string;
  authorName: string;
  votes: number;
  myVote: boolean; // whether the receiving client voted
  answered: boolean;
  pinned: boolean;
  timestamp: number;
}

export interface Poll {
  id: string;
  question: string;
  options: string[];
  votes: Map<string, number>; // socketId -> optionIndex
  active: boolean;
  timestamp: number;
}

export interface PollDTO {
  id: string;
  question: string;
  options: string[];
  results: number[]; // vote count per option
  totalVotes: number;
  myVote: number | null;
  active: boolean;
}

export interface RoomUser {
  socketId: string;
  nickname: string;
  isHost: boolean;
}

export interface ServerToClientEvents {
  "room:joined": (data: { code: string; isHost: boolean; users: RoomUser[] }) => void;
  "room:user-joined": (user: RoomUser) => void;
  "room:user-left": (socketId: string) => void;
  "room:full": () => void;
  "room:not-found": () => void;
  "room:user-count": (count: number) => void;
  "room:host-transferred": () => void;
  "questions:list": (questions: QuestionDTO[]) => void;
  "poll:update": (poll: PollDTO) => void;
  "poll:ended": (poll: PollDTO) => void;
}

export interface ClientToServerEvents {
  "room:create": (nickname: string, callback: (code: string) => void) => void;
  "room:join": (data: { code: string; nickname: string }) => void;
  "room:leave": () => void;
  "question:ask": (text: string) => void;
  "question:vote": (questionId: string) => void;
  "question:answer": (questionId: string) => void;
  "question:pin": (questionId: string) => void;
  "question:delete": (questionId: string) => void;
  "poll:create": (data: { question: string; options: string[] }) => void;
  "poll:vote": (optionIndex: number) => void;
  "poll:end": () => void;
}
