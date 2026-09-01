import { createServer } from "http";
import next from "next";
import { Server } from "socket.io";
import { generateRoomCode } from "./src/lib/roomCode";
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  Quiz,
  QuizQuestion,
  GamePhase,
  LeaderboardEntry,
} from "./src/types";

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

const ROOM_TTL_MS = 2 * 60 * 60 * 1000;

// === Scoring ===
const BASE_POINTS = 1000;
const SPEED_BONUS_MAX = 500;
const STREAK_BONUS = 100;
const STREAK_BONUS_CAP = 500;

interface PlayerState {
  socketId: string;
  nickname: string;
  score: number;
  streak: number;
  lastCorrect: boolean;
}

interface AnswerRecord {
  optionIndex: number; // -1 for short answer
  textAnswer?: string; // for short answer type
  timestamp: number;
}

interface GameState {
  quiz: Quiz;
  phase: GamePhase;
  hostId: string;
  hostSocketId: string;
  players: Map<string, PlayerState>;
  maxPlayers: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  questionOrder: number[]; // shuffled indices
  optionMaps: Map<number, number[]>[]; // per-question option shuffle map per player (not needed, use single map)
  currentQuestionIndex: number; // index into questionOrder
  currentOptionMap: number[]; // maps shuffled option index -> original index
  answers: Map<string, AnswerRecord>;
  questionStartTime: number;
  questionTimer: ReturnType<typeof setTimeout> | null;
  createdAt: Date;
  lastActivity: number;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const games = new Map<string, GameState>();

function getActiveCodes(): Set<string> {
  return new Set(games.keys());
}

function calculatePoints(
  correct: boolean,
  answerTime: number,
  questionStart: number,
  timeLimit: number,
  streak: number
): number {
  if (!correct) return 0;
  const elapsed = (answerTime - questionStart) / 1000;
  const timeRatio = Math.max(0, 1 - elapsed / timeLimit);
  const speedBonus = Math.round(timeRatio * SPEED_BONUS_MAX);
  const streakBonus = Math.min(streak * STREAK_BONUS, STREAK_BONUS_CAP);
  return BASE_POINTS + speedBonus + streakBonus;
}

function getLeaderboard(game: GameState, forSocketId: string): LeaderboardEntry[] {
  const sorted = Array.from(game.players.values())
    .sort((a, b) => b.score - a.score);

  return sorted.map((p, i) => ({
    nickname: p.nickname,
    score: p.score,
    rank: i + 1,
    isMe: p.socketId === forSocketId,
    streak: p.streak,
    lastCorrect: p.lastCorrect,
  }));
}

function processQuestionEnd(io: Server, code: string) {
  const game = games.get(code);
  if (!game || game.phase !== "question") return;

  game.phase = "results";
  const realIndex = game.questionOrder[game.currentQuestionIndex];
  const q = game.quiz.questions[realIndex];
  const pointMultiplier = q.points || 1;
  const answerCounts = new Array(q.options.length).fill(0);
  let totalAnswers = 0;

  // Calculate scores
  for (const [socketId, answer] of game.answers) {
    const player = game.players.get(socketId);
    if (!player) continue;

    // Map shuffled option back to original
    let originalOptionIndex = answer.optionIndex;
    if (answer.optionIndex >= 0 && game.currentOptionMap.length > 0) {
      originalOptionIndex = game.currentOptionMap[answer.optionIndex] ?? answer.optionIndex;
    }
    if (originalOptionIndex >= 0) answerCounts[originalOptionIndex]++;
    totalAnswers++;

    let correct: boolean;
    if (q.type === "shortanswer" && answer.textAnswer !== undefined) {
      correct = q.options.some((opt) => opt.trim().toLowerCase() === answer.textAnswer!.toLowerCase());
    } else {
      correct = originalOptionIndex === q.correctIndex;
    }
    const basePoints = calculatePoints(
      correct,
      answer.timestamp,
      game.questionStartTime,
      q.timeLimit,
      player.streak
    );
    const points = basePoints * pointMultiplier;

    if (correct) {
      player.streak++;
      player.lastCorrect = true;
    } else {
      player.streak = 0;
      player.lastCorrect = false;
    }
    player.score += points;

    // Send individual result to each player
    io.to(socketId).emit("game:question-result", {
      questionIndex: game.currentQuestionIndex,
      totalQuestions: game.quiz.questions.length,
      questionText: q.text,
      options: q.options,
      correctIndex: q.correctIndex,
      answerCounts,
      totalAnswers,
      totalPlayers: game.players.size,
      playerResult: {
        answered: true,
        selectedIndex: answer.optionIndex,
        correct,
        pointsEarned: points,
        totalScore: player.score,
        streak: player.streak,
      },
    });
  }

  // Send result to players who didn't answer
  for (const [socketId, player] of game.players) {
    if (!game.answers.has(socketId)) {
      player.streak = 0;
      player.lastCorrect = false;
      io.to(socketId).emit("game:question-result", {
        questionIndex: game.currentQuestionIndex,
        totalQuestions: game.quiz.questions.length,
        questionText: q.text,
        options: q.options,
        correctIndex: q.correctIndex,
        answerCounts,
        totalAnswers,
        totalPlayers: game.players.size,
        playerResult: {
          answered: false,
          selectedIndex: null,
          correct: false,
          pointsEarned: 0,
          totalScore: player.score,
          streak: 0,
        },
      });
    }
  }

  // Send result to host
  io.to(game.hostSocketId).emit("game:question-result", {
    questionIndex: game.currentQuestionIndex,
    totalQuestions: game.quiz.questions.length,
    questionText: q.text,
    options: q.options,
    correctIndex: q.correctIndex,
    answerCounts,
    totalAnswers,
    totalPlayers: game.players.size,
    playerResult: {
      answered: false,
      selectedIndex: null,
      correct: false,
      pointsEarned: 0,
      totalScore: 0,
      streak: 0,
    },
  });

  game.lastActivity = Date.now();
}

function startQuestion(io: Server, code: string) {
  const game = games.get(code);
  if (!game) return;

  const realIndex = game.questionOrder[game.currentQuestionIndex];
  const q = game.quiz.questions[realIndex];
  game.phase = "question";
  game.answers = new Map();
  game.questionStartTime = Date.now();

  // Shuffle options if enabled (not for truefalse/shortanswer)
  let options = q.options;
  let optionMap = q.options.map((_, i) => i); // identity map
  if (game.shuffleOptions && q.type === "multiple") {
    const indices = q.options.map((_, i) => i);
    optionMap = shuffle(indices);
    options = optionMap.map((i) => q.options[i]);
  }
  game.currentOptionMap = optionMap;

  const questionData = {
    questionIndex: game.currentQuestionIndex,
    totalQuestions: game.quiz.questions.length,
    text: q.text,
    type: q.type || "multiple" as const,
    imageUrl: q.imageUrl,
    options,
    timeLimit: q.timeLimit,
    points: q.points || 1,
  };

  io.to(game.hostSocketId).emit("game:question", questionData);
  for (const [socketId] of game.players) {
    io.to(socketId).emit("game:question", questionData);
  }

  // Set timer
  if (game.questionTimer) clearTimeout(game.questionTimer);
  game.questionTimer = setTimeout(() => {
    processQuestionEnd(io, code);
  }, q.timeLimit * 1000);
}

app.prepare().then(() => {
  const httpServer = createServer(handle);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: "*" },
    path: "/api/socketio",
  });

  // Cleanup stale games
  setInterval(() => {
    const now = Date.now();
    for (const [code, game] of games) {
      if (now - game.lastActivity > ROOM_TTL_MS) {
        if (game.questionTimer) clearTimeout(game.questionTimer);
        games.delete(code);
      }
    }
  }, 5 * 60 * 1000);

  io.on("connection", (socket) => {
    let currentGame: string | null = null;
    let isHost = false;

    function leaveCurrentGame() {
      if (!currentGame) return;
      const game = games.get(currentGame);
      if (!game) { currentGame = null; return; }

      if (isHost) {
        // Host leaving ends the game
        if (game.questionTimer) clearTimeout(game.questionTimer);
        for (const [sid] of game.players) {
          io.to(sid).emit("game:error", "호스트가 게임을 나갔습니다");
        }
        games.delete(currentGame);
      } else {
        const player = game.players.get(socket.id!);
        game.players.delete(socket.id!);
        if (player) {
          io.to(game.hostSocketId).emit("game:player-left", {
            nickname: player.nickname,
            playerCount: game.players.size,
          });
          for (const [sid] of game.players) {
            io.to(sid).emit("game:player-left", {
              nickname: player.nickname,
              playerCount: game.players.size,
            });
          }
        }
        // Check if all players answered after this player left
        if (game.phase === "question") {
          const q = game.quiz.questions[game.currentQuestionIndex];
          if (game.answers.size >= game.players.size && game.players.size > 0) {
            if (game.questionTimer) clearTimeout(game.questionTimer);
            processQuestionEnd(io, currentGame);
          }
        }
      }
      socket.leave(currentGame);
      currentGame = null;
      isHost = false;
    }

    socket.on("game:create", (quiz, callback) => {
      if (!quiz || !quiz.title || !quiz.questions || quiz.questions.length === 0) return;
      // Validate quiz
      for (const q of quiz.questions) {
        if (!q.text || !q.options || q.options.length < 2 || q.options.length > 4) return;
        if (q.correctIndex < 0 || q.correctIndex >= q.options.length) return;
        if (!q.timeLimit || q.timeLimit < 5 || q.timeLimit > 120) return;
      }

      leaveCurrentGame();

      const code = generateRoomCode(getActiveCodes());
      const game: GameState = {
        quiz: {
          title: quiz.title.trim().slice(0, 100),
          questions: quiz.questions.map((q) => ({
            text: q.text.trim().slice(0, 500),
            type: q.type === "truefalse" ? "truefalse" as const : "multiple" as const,
            imageUrl: q.imageUrl?.trim().slice(0, 2000) || undefined,
            options: q.options.map((o) => o.trim().slice(0, 200)),
            correctIndex: q.correctIndex,
            timeLimit: q.timeLimit,
          })),
        },
        phase: "lobby",
        hostId: socket.id!,
        hostSocketId: socket.id!,
        players: new Map(),
        maxPlayers: Math.max(0, Math.min(quiz.maxPlayers || 0, 100)),
        shuffleQuestions: !!quiz.shuffleQuestions,
        shuffleOptions: !!quiz.shuffleOptions,
        questionOrder: quiz.questions.map((_, i) => i), // will be shuffled on start
        optionMaps: [],
        currentQuestionIndex: 0,
        currentOptionMap: [],
        answers: new Map(),
        questionStartTime: 0,
        questionTimer: null,
        createdAt: new Date(),
        lastActivity: Date.now(),
      };

      games.set(code, game);
      socket.join(code);
      currentGame = code;
      isHost = true;
      callback(code);

      socket.emit("game:lobby", {
        code,
        isHost: true,
        players: [],
        quizTitle: game.quiz.title,
        questionCount: game.quiz.questions.length,
      });
    });

    socket.on("game:join", ({ code, nickname }) => {
      if (!code || !nickname) return;
      const game = games.get(code);
      if (!game) { socket.emit("game:not-found"); return; }
      if (game.phase !== "lobby") {
        socket.emit("game:error", "이미 진행 중인 게임입니다");
        return;
      }
      if (game.maxPlayers > 0 && game.players.size >= game.maxPlayers) {
        socket.emit("game:error", "참가자 수가 꽉 찼습니다");
        return;
      }

      leaveCurrentGame();

      const name = nickname.trim().slice(0, 20);
      // Check duplicate nickname
      for (const [, p] of game.players) {
        if (p.nickname === name) {
          socket.emit("game:error", "이미 사용 중인 닉네임입니다");
          return;
        }
      }

      const player: PlayerState = {
        socketId: socket.id!,
        nickname: name,
        score: 0,
        streak: 0,
        lastCorrect: false,
      };
      game.players.set(socket.id!, player);
      socket.join(code);
      currentGame = code;
      isHost = false;

      const playerNames = Array.from(game.players.values()).map((p) => p.nickname);

      socket.emit("game:lobby", {
        code,
        isHost: false,
        players: playerNames,
        quizTitle: game.quiz.title,
        questionCount: game.quiz.questions.length,
      });

      // Notify others
      io.to(game.hostSocketId).emit("game:player-joined", {
        nickname: name,
        playerCount: game.players.size,
      });
      for (const [sid] of game.players) {
        if (sid !== socket.id!) {
          io.to(sid).emit("game:player-joined", {
            nickname: name,
            playerCount: game.players.size,
          });
        }
      }

      game.lastActivity = Date.now();
    });

    socket.on("game:start", () => {
      if (!currentGame || !isHost) return;
      const game = games.get(currentGame);
      if (!game || game.phase !== "lobby") return;
      if (game.players.size === 0) {
        socket.emit("game:error", "최소 1명의 참가자가 필요합니다");
        return;
      }

      // Shuffle question order if enabled
      if (game.shuffleQuestions) {
        game.questionOrder = shuffle(game.questionOrder);
      }

      // 3-2-1 countdown
      game.phase = "starting";
      let countdown = 3;

      const broadcastCountdown = () => {
        io.to(game.hostSocketId).emit("game:starting", { countdown });
        for (const [sid] of game.players) {
          io.to(sid).emit("game:starting", { countdown });
        }
      };

      broadcastCountdown();
      const interval = setInterval(() => {
        countdown--;
        if (countdown <= 0) {
          clearInterval(interval);
          startQuestion(io, currentGame!);
        } else {
          broadcastCountdown();
        }
      }, 1000);
    });

    socket.on("game:answer", (answer) => {
      if (!currentGame || isHost) return;
      const game = games.get(currentGame);
      if (!game || game.phase !== "question") return;
      if (game.answers.has(socket.id!)) return;

      const q = game.quiz.questions[game.currentQuestionIndex];

      if (q.type === "shortanswer" && typeof answer === "string") {
        game.answers.set(socket.id!, {
          optionIndex: -1,
          textAnswer: answer.trim().slice(0, 200),
          timestamp: Date.now(),
        });
      } else if (typeof answer === "number") {
        if (answer < 0 || answer >= q.options.length) return;
        game.answers.set(socket.id!, {
          optionIndex: answer,
          timestamp: Date.now(),
        });
      } else {
        return;
      }

      // Broadcast answer count
      const count = game.answers.size;
      io.to(game.hostSocketId).emit("game:answer-count", count);
      for (const [sid] of game.players) {
        io.to(sid).emit("game:answer-count", count);
      }

      // If all players answered, end question early
      if (count >= game.players.size) {
        if (game.questionTimer) clearTimeout(game.questionTimer);
        processQuestionEnd(io, currentGame);
      }
    });

    socket.on("game:next", () => {
      if (!currentGame || !isHost) return;
      const game = games.get(currentGame);
      if (!game || (game.phase !== "results" && game.phase !== "leaderboard")) return;

      if (game.phase === "results") {
        // Show leaderboard
        game.phase = "leaderboard";
        for (const [sid] of game.players) {
          io.to(sid).emit("game:leaderboard", {
            rankings: getLeaderboard(game, sid),
            questionIndex: game.currentQuestionIndex,
            totalQuestions: game.quiz.questions.length,
          });
        }
        io.to(game.hostSocketId).emit("game:leaderboard", {
          rankings: getLeaderboard(game, game.hostSocketId),
          questionIndex: game.currentQuestionIndex,
          totalQuestions: game.quiz.questions.length,
        });
      } else if (game.phase === "leaderboard") {
        game.currentQuestionIndex++;
        if (game.currentQuestionIndex >= game.quiz.questions.length) {
          // Game finished
          game.phase = "finished";
          for (const [sid] of game.players) {
            io.to(sid).emit("game:finished", {
              rankings: getLeaderboard(game, sid),
            });
          }
          io.to(game.hostSocketId).emit("game:finished", {
            rankings: getLeaderboard(game, game.hostSocketId),
          });
        } else {
          startQuestion(io, currentGame);
        }
      }
    });

    socket.on("game:skip", () => {
      if (!currentGame || !isHost) return;
      const game = games.get(currentGame);
      if (!game || game.phase !== "question") return;
      if (game.questionTimer) clearTimeout(game.questionTimer);
      processQuestionEnd(io, currentGame);
    });

    socket.on("game:restart", () => {
      if (!currentGame || !isHost) return;
      const game = games.get(currentGame);
      if (!game) return;

      // Reset game state but keep players and quiz
      game.phase = "lobby";
      game.currentQuestionIndex = 0;
      game.questionOrder = game.quiz.questions.map((_, i) => i);
      game.currentOptionMap = [];
      game.answers = new Map();
      game.questionStartTime = 0;
      if (game.questionTimer) clearTimeout(game.questionTimer);
      game.questionTimer = null;
      game.lastActivity = Date.now();

      // Reset all player scores
      for (const [, player] of game.players) {
        player.score = 0;
        player.streak = 0;
        player.lastCorrect = false;
      }

      // Notify everyone back to lobby
      const playerNames = Array.from(game.players.values()).map((p) => p.nickname);
      socket.emit("game:lobby", {
        code: currentGame,
        isHost: true,
        players: playerNames,
        quizTitle: game.quiz.title,
        questionCount: game.quiz.questions.length,
      });
      for (const [sid] of game.players) {
        io.to(sid).emit("game:lobby", {
          code: currentGame,
          isHost: false,
          players: playerNames,
          quizTitle: game.quiz.title,
          questionCount: game.quiz.questions.length,
        });
      }
    });

    socket.on("game:leave", () => {
      leaveCurrentGame();
    });

    // Host re-requests lobby state after page navigation
    socket.on("game:sync", () => {
      if (!currentGame || !isHost) return;
      const game = games.get(currentGame);
      if (!game) return;
      const playerNames = Array.from(game.players.values()).map((p) => p.nickname);
      socket.emit("game:lobby", {
        code: currentGame,
        isHost: true,
        players: playerNames,
        quizTitle: game.quiz.title,
        questionCount: game.quiz.questions.length,
      });
    });

    socket.on("disconnect", () => {
      leaveCurrentGame();
    });
  });

  httpServer.listen(port, () => {
    console.log(`> QuRoom running on http://localhost:${port}`);
  });
});
