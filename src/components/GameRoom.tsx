"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { getSocket, resetSocket } from "@/lib/socket";
import type {
  GamePhase,
  GameQuestionDTO,
  QuestionResultDTO,
  LeaderboardEntry,
} from "@/types";

const ANSWER_COLORS = [
  { bg: "bg-red-600 hover:bg-red-500", shape: "\u25B2", name: "red" },
  { bg: "bg-blue-600 hover:bg-blue-500", shape: "\u25C6", name: "blue" },
  { bg: "bg-yellow-600 hover:bg-yellow-500", shape: "\u25CF", name: "yellow" },
  { bg: "bg-green-600 hover:bg-green-500", shape: "\u25A0", name: "green" },
];

interface GameRoomProps {
  code: string;
}

export default function GameRoom({ code }: GameRoomProps) {
  const router = useRouter();
  const mountedRef = useRef(true);

  // Connection
  const [connected, setConnected] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [error, setError] = useState("");

  // Lobby
  const [phase, setPhase] = useState<GamePhase>("lobby");
  const [players, setPlayers] = useState<string[]>([]);
  const [playerCount, setPlayerCount] = useState(0);
  const [quizTitle, setQuizTitle] = useState("");
  const [questionCount, setQuestionCount] = useState(0);

  // Starting countdown
  const [countdown, setCountdown] = useState(3);

  // Question
  const [question, setQuestion] = useState<GameQuestionDTO | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answerCount, setAnswerCount] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Results
  const [result, setResult] = useState<QuestionResultDTO | null>(null);

  // Leaderboard / Finished
  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    const name = sessionStorage.getItem("quroom-name") || "Player";
    const socket = getSocket();

    function joinGame() {
      const wasHost = sessionStorage.getItem("quroom-host") === "true";
      if (wasHost) {
        // Host navigated here after game:create — re-request lobby state
        socket.emit("game:sync");
      } else {
        socket.emit("game:join", { code, nickname: name });
      }
    }

    socket.on("game:lobby", (data) => {
      if (!mountedRef.current) return;
      setConnected(true);
      setPhase("lobby");
      setIsHost(data.isHost);
      setPlayers(data.players);
      setPlayerCount(data.players.length);
      setQuizTitle(data.quizTitle);
      setQuestionCount(data.questionCount);
    });

    socket.on("game:player-joined", ({ nickname, playerCount: count }) => {
      if (!mountedRef.current) return;
      setPlayers((prev) => [...prev, nickname]);
      setPlayerCount(count);
    });

    socket.on("game:player-left", ({ nickname, playerCount: count }) => {
      if (!mountedRef.current) return;
      setPlayers((prev) => prev.filter((p) => p !== nickname));
      setPlayerCount(count);
    });

    socket.on("game:starting", ({ countdown: c }) => {
      if (!mountedRef.current) return;
      setPhase("starting");
      setCountdown(c);
    });

    socket.on("game:question", (data) => {
      if (!mountedRef.current) return;
      setPhase("question");
      setQuestion(data);
      setSelectedAnswer(null);
      setAnswerCount(0);
      setTimeLeft(data.timeLimit);

      // Client-side countdown
      if (timerRef.current) clearInterval(timerRef.current);
      const start = Date.now();
      timerRef.current = setInterval(() => {
        const elapsed = (Date.now() - start) / 1000;
        const remaining = Math.max(0, data.timeLimit - elapsed);
        if (mountedRef.current) setTimeLeft(Math.ceil(remaining));
        if (remaining <= 0 && timerRef.current) clearInterval(timerRef.current);
      }, 100);
    });

    socket.on("game:answer-count", (count) => {
      if (mountedRef.current) setAnswerCount(count);
    });

    socket.on("game:question-result", (data) => {
      if (!mountedRef.current) return;
      if (timerRef.current) clearInterval(timerRef.current);
      setPhase("results");
      setResult(data);
    });

    socket.on("game:leaderboard", (data) => {
      if (!mountedRef.current) return;
      setPhase("leaderboard");
      setRankings(data.rankings);
    });

    socket.on("game:finished", (data) => {
      if (!mountedRef.current) return;
      setPhase("finished");
      setRankings(data.rankings);
    });

    socket.on("game:not-found", () => {
      if (!mountedRef.current) return;
      setError("Game not found");
    });

    socket.on("game:error", (msg) => {
      if (!mountedRef.current) return;
      setError(msg);
    });

    if (socket.connected) {
      joinGame();
    } else {
      socket.on("connect", joinGame);
      socket.connect();
    }

    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
      socket.off("game:lobby");
      socket.off("game:player-joined");
      socket.off("game:player-left");
      socket.off("game:starting");
      socket.off("game:question");
      socket.off("game:answer-count");
      socket.off("game:question-result");
      socket.off("game:leaderboard");
      socket.off("game:finished");
      socket.off("game:not-found");
      socket.off("game:error");
      socket.off("connect", joinGame);
    };
  }, [code, router]);

  const handleStart = useCallback(() => {
    getSocket().emit("game:start");
  }, []);

  const handleAnswer = useCallback((optionIndex: number) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(optionIndex);
    getSocket().emit("game:answer", optionIndex);
  }, [selectedAnswer]);

  const handleNext = useCallback(() => {
    getSocket().emit("game:next");
  }, []);

  function handleLeave() {
    getSocket().emit("game:leave");
    resetSocket();
    sessionStorage.removeItem("quroom-host");
    router.push("/");
  }

  function copyCode() {
    navigator.clipboard.writeText(code);
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-dvh gap-4">
        <p className="text-red-400 text-xl">{error}</p>
        <button
          onClick={() => router.push("/")}
          className="px-6 py-3 bg-violet-600 hover:bg-violet-500 rounded-xl font-semibold transition-colors"
        >
          Go Home
        </button>
      </div>
    );
  }

  // Loading
  if (!connected) {
    return (
      <div className="flex items-center justify-center h-dvh">
        <p className="text-slate-400 text-xl">Connecting...</p>
      </div>
    );
  }

  // === LOBBY ===
  if (phase === "lobby") {
    return (
      <div className="flex flex-col h-dvh">
        <header className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800">
          <h1 className="font-black text-lg">
            Qu<span className="text-violet-400">Room</span>
          </h1>
          <button onClick={handleLeave} className="text-slate-500 hover:text-slate-300 text-sm">
            Leave
          </button>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-8">
          <div className="text-center space-y-2">
            <p className="text-slate-400 text-sm">Game PIN</p>
            <button
              onClick={copyCode}
              className="text-6xl font-black tracking-widest text-violet-400 hover:text-violet-300 transition-colors"
            >
              {code}
            </button>
            <p className="text-slate-600 text-xs">Click to copy</p>
          </div>

          <div className="text-center">
            <h2 className="text-2xl font-bold">{quizTitle}</h2>
            <p className="text-slate-400 mt-1">{questionCount} questions</p>
          </div>

          <div className="w-full max-w-md">
            <div className="flex items-center justify-between mb-3">
              <span className="text-slate-400 text-sm">Players</span>
              <span className="text-violet-400 font-bold">{playerCount}</span>
            </div>
            <div className="flex flex-wrap gap-2 min-h-[60px] p-4 bg-slate-900 rounded-2xl border border-slate-800">
              {players.length === 0 && (
                <p className="text-slate-600 text-sm w-full text-center">Waiting for players...</p>
              )}
              {players.map((name) => (
                <span
                  key={name}
                  className="px-3 py-1.5 bg-slate-800 rounded-lg text-sm font-medium animate-[fadeIn_0.3s]"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>

          {isHost && (
            <button
              onClick={handleStart}
              disabled={playerCount === 0}
              className="px-12 py-4 bg-violet-600 hover:bg-violet-500 rounded-2xl font-bold text-xl
                         disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              Start Game
            </button>
          )}
          {!isHost && (
            <p className="text-slate-400 animate-pulse">Waiting for host to start...</p>
          )}
        </div>
      </div>
    );
  }

  // === STARTING COUNTDOWN ===
  if (phase === "starting") {
    return (
      <div className="flex items-center justify-center h-dvh">
        <div className="text-center">
          <p className="text-slate-400 text-xl mb-4">Get ready!</p>
          <div className="text-9xl font-black text-violet-400 animate-bounce">{countdown}</div>
        </div>
      </div>
    );
  }

  // === QUESTION ===
  if (phase === "question" && question) {
    const timerPct = (timeLeft / question.timeLimit) * 100;
    const timerColor = timeLeft <= 5 ? "bg-red-500" : timeLeft <= 10 ? "bg-yellow-500" : "bg-violet-500";

    return (
      <div className="flex flex-col h-dvh">
        {/* Timer bar */}
        <div className="h-2 bg-slate-800">
          <div
            className={`h-full ${timerColor} transition-all duration-100`}
            style={{ width: `${timerPct}%` }}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2">
          <span className="text-slate-400 text-sm">
            {question.questionIndex + 1} / {question.totalQuestions}
          </span>
          <span className={`text-2xl font-black ${timeLeft <= 5 ? "text-red-400" : "text-white"}`}>
            {timeLeft}
          </span>
          <span className="text-slate-400 text-sm">
            {answerCount} answered
          </span>
        </div>

        {/* Question text */}
        <div className="flex-1 flex items-center justify-center p-6">
          <h2 className="text-2xl md:text-4xl font-bold text-center leading-tight max-w-3xl">
            {question.text}
          </h2>
        </div>

        {/* Answer buttons */}
        {!isHost ? (
          <div className="grid grid-cols-2 gap-3 p-4">
            {question.options.map((opt, i) => (
              <button
                key={i}
                onClick={() => handleAnswer(i)}
                disabled={selectedAnswer !== null}
                className={`p-6 rounded-2xl font-bold text-lg transition-all ${
                  selectedAnswer === i
                    ? `${ANSWER_COLORS[i].bg.split(" ")[0]} ring-4 ring-white scale-95`
                    : selectedAnswer !== null
                      ? "bg-slate-800 opacity-40"
                      : ANSWER_COLORS[i].bg
                }`}
              >
                <span className="text-2xl mr-2">{ANSWER_COLORS[i].shape}</span>
                {opt}
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 p-4">
            {question.options.map((opt, i) => (
              <div
                key={i}
                className={`p-6 rounded-2xl font-bold text-lg ${ANSWER_COLORS[i].bg.split(" ")[0]}`}
              >
                <span className="text-2xl mr-2">{ANSWER_COLORS[i].shape}</span>
                {opt}
              </div>
            ))}
          </div>
        )}

        {selectedAnswer !== null && !isHost && (
          <div className="text-center pb-4">
            <p className="text-slate-400 text-lg">Answer locked in!</p>
          </div>
        )}
      </div>
    );
  }

  // === RESULTS ===
  if (phase === "results" && result) {
    const maxCount = Math.max(...result.answerCounts, 1);

    return (
      <div className="flex flex-col h-dvh">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-slate-400 text-sm">
            {result.questionIndex + 1} / {result.totalQuestions}
          </span>
          {isHost && (
            <button
              onClick={handleNext}
              className="px-6 py-2 bg-violet-600 hover:bg-violet-500 rounded-xl font-semibold transition-colors"
            >
              Next →
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-2xl mx-auto space-y-6">
            {/* Question */}
            <h2 className="text-xl font-bold text-center">{result.questionText}</h2>

            {/* Answer bars */}
            <div className="space-y-3">
              {result.options.map((opt, i) => {
                const isCorrect = i === result.correctIndex;
                const isSelected = result.playerResult.selectedIndex === i;
                const pct = result.totalAnswers > 0
                  ? Math.round((result.answerCounts[i] / result.totalAnswers) * 100) : 0;

                return (
                  <div key={i} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">{ANSWER_COLORS[i].shape}</span>
                        <span className={isCorrect ? "text-green-400 font-bold" : ""}>
                          {opt}
                        </span>
                        {isCorrect && <span className="text-green-400">✓</span>}
                        {isSelected && !isCorrect && <span className="text-red-400">✗</span>}
                      </div>
                      <span className="text-slate-400">{result.answerCounts[i]} ({pct}%)</span>
                    </div>
                    <div className="h-3 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isCorrect ? "bg-green-500" : ANSWER_COLORS[i].bg.split(" ")[0].replace("bg-", "bg-")
                        }`}
                        style={{ width: `${(result.answerCounts[i] / maxCount) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Player result */}
            {!isHost && (
              <div className={`text-center p-6 rounded-2xl border-2 ${
                result.playerResult.correct
                  ? "bg-green-950/30 border-green-500/30"
                  : "bg-red-950/30 border-red-500/30"
              }`}>
                <p className="text-4xl font-black mb-2">
                  {result.playerResult.correct ? "Correct!" : result.playerResult.answered ? "Wrong!" : "No answer"}
                </p>
                <p className="text-2xl font-bold text-violet-400">
                  +{result.playerResult.pointsEarned}
                </p>
                <p className="text-slate-400 mt-1">
                  Total: {result.playerResult.totalScore} pts
                  {result.playerResult.streak > 1 && (
                    <span className="ml-2 text-yellow-400">
                      {result.playerResult.streak} streak 🔥
                    </span>
                  )}
                </p>
              </div>
            )}

            {/* Stats for host */}
            {isHost && (
              <div className="text-center p-4 bg-slate-900 rounded-2xl">
                <p className="text-slate-400">
                  {result.totalAnswers} / {result.totalPlayers} answered
                </p>
              </div>
            )}
          </div>
        </div>

        {!isHost && (
          <div className="text-center pb-4">
            <p className="text-slate-500 animate-pulse">Waiting for host...</p>
          </div>
        )}
      </div>
    );
  }

  // === LEADERBOARD ===
  if (phase === "leaderboard") {
    return (
      <div className="flex flex-col h-dvh">
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="text-xl font-bold">Leaderboard</h2>
          {isHost && (
            <button
              onClick={handleNext}
              className="px-6 py-2 bg-violet-600 hover:bg-violet-500 rounded-xl font-semibold transition-colors"
            >
              Next question →
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-lg mx-auto space-y-2">
            {rankings.map((entry) => (
              <div
                key={entry.nickname}
                className={`flex items-center gap-4 p-4 rounded-xl transition-all ${
                  entry.isMe
                    ? "bg-violet-950/50 border-2 border-violet-500"
                    : "bg-slate-900 border border-slate-800"
                }`}
              >
                <span className={`text-2xl font-black w-10 text-center ${
                  entry.rank === 1 ? "text-yellow-400" :
                  entry.rank === 2 ? "text-slate-300" :
                  entry.rank === 3 ? "text-amber-600" : "text-slate-500"
                }`}>
                  {entry.rank}
                </span>
                <div className="flex-1">
                  <span className="font-semibold">{entry.nickname}</span>
                  {entry.streak > 1 && (
                    <span className="ml-2 text-yellow-400 text-sm">{entry.streak} streak</span>
                  )}
                </div>
                <span className="font-bold text-violet-400">{entry.score.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        {!isHost && (
          <div className="text-center pb-4">
            <p className="text-slate-500 animate-pulse">Waiting for host...</p>
          </div>
        )}
      </div>
    );
  }

  // === FINISHED ===
  if (phase === "finished") {
    const top3 = rankings.slice(0, 3);
    const myRank = rankings.find((r) => r.isMe);

    return (
      <div className="flex flex-col h-dvh">
        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-lg mx-auto space-y-8">
            {/* Podium */}
            <div className="text-center space-y-4 pt-8">
              <h2 className="text-3xl font-black">Game Over!</h2>
              <p className="text-slate-400">{quizTitle}</p>
            </div>

            {/* Top 3 podium */}
            <div className="flex items-end justify-center gap-4 h-64">
              {/* 2nd place */}
              {top3[1] && (
                <div className="flex flex-col items-center">
                  <span className="text-lg font-bold mb-2">{top3[1].nickname}</span>
                  <div className="w-24 bg-slate-600 rounded-t-xl flex flex-col items-center justify-center"
                       style={{ height: "120px" }}>
                    <span className="text-4xl font-black text-slate-300">2</span>
                    <span className="text-sm text-slate-400">{top3[1].score.toLocaleString()}</span>
                  </div>
                </div>
              )}
              {/* 1st place */}
              {top3[0] && (
                <div className="flex flex-col items-center">
                  <span className="text-2xl mb-2">👑</span>
                  <span className="text-xl font-bold mb-2">{top3[0].nickname}</span>
                  <div className="w-28 bg-yellow-600 rounded-t-xl flex flex-col items-center justify-center"
                       style={{ height: "160px" }}>
                    <span className="text-5xl font-black text-yellow-200">1</span>
                    <span className="text-sm text-yellow-200">{top3[0].score.toLocaleString()}</span>
                  </div>
                </div>
              )}
              {/* 3rd place */}
              {top3[2] && (
                <div className="flex flex-col items-center">
                  <span className="text-lg font-bold mb-2">{top3[2].nickname}</span>
                  <div className="w-24 bg-amber-800 rounded-t-xl flex flex-col items-center justify-center"
                       style={{ height: "90px" }}>
                    <span className="text-4xl font-black text-amber-400">3</span>
                    <span className="text-sm text-amber-400">{top3[2].score.toLocaleString()}</span>
                  </div>
                </div>
              )}
            </div>

            {/* My result (for players) */}
            {myRank && !isHost && (
              <div className="text-center p-6 bg-violet-950/30 border-2 border-violet-500 rounded-2xl">
                <p className="text-slate-400">Your rank</p>
                <p className="text-5xl font-black text-violet-400">#{myRank.rank}</p>
                <p className="text-xl font-bold mt-2">{myRank.score.toLocaleString()} pts</p>
              </div>
            )}

            {/* Full rankings */}
            <div className="space-y-2">
              <h3 className="text-sm text-slate-400 font-semibold">Full Rankings</h3>
              {rankings.map((entry) => (
                <div
                  key={entry.nickname}
                  className={`flex items-center gap-4 p-3 rounded-xl ${
                    entry.isMe ? "bg-violet-950/30 border border-violet-500/50" : "bg-slate-900"
                  }`}
                >
                  <span className="font-bold w-8 text-center text-slate-400">
                    {entry.rank}
                  </span>
                  <span className="flex-1 font-medium">{entry.nickname}</span>
                  <span className="font-bold text-violet-400">{entry.score.toLocaleString()}</span>
                </div>
              ))}
            </div>

            {/* Play again */}
            <div className="flex gap-3 pb-8">
              {isHost && (
                <button
                  onClick={() => router.push("/create")}
                  className="flex-1 px-6 py-4 bg-violet-600 hover:bg-violet-500 rounded-2xl font-bold text-lg transition-colors"
                >
                  New Quiz
                </button>
              )}
              <button
                onClick={handleLeave}
                className="flex-1 px-6 py-4 bg-slate-800 hover:bg-slate-700 rounded-2xl font-bold text-lg transition-colors"
              >
                Home
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
