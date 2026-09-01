"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { getSocket, resetSocket } from "@/lib/socket";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, LogOut, Users, Crown, Check, X as XIcon, Flame, ChevronRight, Home, RotateCcw, Triangle, Diamond, Circle, Square, Volume2, VolumeX } from "lucide-react";
import confetti from "canvas-confetti";
import { QRCodeSVG } from "qrcode.react";
import { getSoundManager } from "@/lib/sounds";
import type { GamePhase, GameQuestionDTO, QuestionResultDTO, LeaderboardEntry } from "@/types";

const ANSWER_STYLES = [
  { bg: "bg-[#E21B3C]", hex: "#E21B3C", icon: Triangle, label: "A" },
  { bg: "bg-[#1368CE]", hex: "#1368CE", icon: Diamond, label: "B" },
  { bg: "bg-[#D89E00]", hex: "#D89E00", icon: Circle, label: "C" },
  { bg: "bg-[#26890C]", hex: "#26890C", icon: Square, label: "D" },
];

function fireConfetti() {
  confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 }, colors: ["#8b5cf6", "#d946ef", "#fbbf24", "#34d399"] });
  setTimeout(() => {
    confetti({ particleCount: 50, angle: 60, spread: 55, origin: { x: 0 }, colors: ["#8b5cf6", "#d946ef"] });
    confetti({ particleCount: 50, angle: 120, spread: 55, origin: { x: 1 }, colors: ["#fbbf24", "#34d399"] });
  }, 200);
}

function CountUp({ target, duration = 800 }: { target: number; duration?: number }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const tick = () => {
      const elapsed = Date.now() - start;
      const progress = Math.min(elapsed / duration, 1);
      setValue(Math.round(progress * target));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [target, duration]);
  return <>{value.toLocaleString()}</>;
}

interface GameRoomProps { code: string; }

export default function GameRoom({ code }: GameRoomProps) {
  const router = useRouter();
  const mountedRef = useRef(true);

  const [connected, setConnected] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<GamePhase>("lobby");
  const [players, set참가자] = useState<string[]>([]);
  const [playerCount, setPlayerCount] = useState(0);
  const [quizTitle, setQuizTitle] = useState("");
  const [questionCount, setQuestionCount] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [question, setQuestion] = useState<GameQuestionDTO | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [textAnswer, setTextAnswer] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [answerCount, setAnswerCount] = useState(0);
  const [result, setResult] = useState<QuestionResultDTO | null>(null);
  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(false);
  const [needsNickname, setNeedsNickname] = useState(false);
  const [nicknameInput, setNicknameInput] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    const wasHost = sessionStorage.getItem("quroom-host") === "true";
    const name = sessionStorage.getItem("quroom-name");

    // If not host and no name set (e.g. QR scan), ask for nickname
    if (!wasHost && !name) {
      setNeedsNickname(true);
      return;
    }

    const socket = getSocket();

    function joinGame() {
      if (wasHost) { socket.emit("game:sync"); }
      else { socket.emit("game:join", { code, nickname: name || "Player" }); }
    }

    socket.on("game:lobby", (data) => {
      if (!mountedRef.current) return;
      setConnected(true); setPhase("lobby"); setIsHost(data.isHost);
      set참가자(data.players); setPlayerCount(data.players.length);
      setQuizTitle(data.quizTitle); setQuestionCount(data.questionCount);
      getSoundManager().preload();
      getSoundManager().playBgm("lobby", 0.2);
    });
    socket.on("game:player-joined", ({ nickname, playerCount: c }) => {
      if (!mountedRef.current) return;
      set참가자((prev) => [...prev, nickname]); setPlayerCount(c);
    });
    socket.on("game:player-left", ({ nickname, playerCount: c }) => {
      if (!mountedRef.current) return;
      set참가자((prev) => prev.filter((p) => p !== nickname)); setPlayerCount(c);
    });
    socket.on("game:starting", ({ countdown: c }) => {
      if (!mountedRef.current) return;
      setPhase("starting"); setCountdown(c);
      const sm = getSoundManager();
      sm.stopBgm();
      if (c === 3) sm.play("countdown", 0.5);
    });
    socket.on("game:question", (data) => {
      if (!mountedRef.current) return;
      setPhase("question"); setQuestion(data); setSelectedAnswer(null); setTextAnswer("");
      setAnswerCount(0); setTimeLeft(data.timeLimit);
      getSoundManager().playBgm("thinking", 0.25);
      if (timerRef.current) clearInterval(timerRef.current);
      const start = Date.now();
      let warnPlayed = false;
      timerRef.current = setInterval(() => {
        const remaining = Math.max(0, data.timeLimit - (Date.now() - start) / 1000);
        if (mountedRef.current) setTimeLeft(Math.ceil(remaining));
        if (remaining <= 5 && remaining > 0 && !warnPlayed) {
          warnPlayed = true;
          getSoundManager().play("countdown", 0.3);
        }
        if (remaining <= 0 && timerRef.current) clearInterval(timerRef.current);
      }, 100);
    });
    socket.on("game:answer-count", (c) => { if (mountedRef.current) setAnswerCount(c); });
    socket.on("game:question-result", (data) => {
      if (!mountedRef.current) return;
      if (timerRef.current) clearInterval(timerRef.current);
      setPhase("results"); setResult(data);
      const sm = getSoundManager();
      sm.stopBgm();
      if (data.playerResult.correct) {
        sm.play("correct", 0.6);
        fireConfetti();
      } else if (data.playerResult.answered) {
        sm.play("wrong", 0.4);
      }
    });
    socket.on("game:leaderboard", (data) => {
      if (!mountedRef.current) return;
      setPhase("leaderboard"); setRankings(data.rankings);
      getSoundManager().play("drumroll", 0.4);
    });
    socket.on("game:finished", (data) => {
      if (!mountedRef.current) return;
      setPhase("finished"); setRankings(data.rankings);
      getSoundManager().play("victory", 0.5);
      fireConfetti();
    });
    socket.on("game:not-found", () => { if (mountedRef.current) setError("게임을 찾을 수 없습니다"); });
    socket.on("game:error", (msg) => { if (mountedRef.current) setError(msg); });

    if (socket.connected) joinGame();
    else { socket.on("connect", joinGame); socket.connect(); }

    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
      getSoundManager().stopAll();
      socket.off("game:lobby"); socket.off("game:player-joined");
      socket.off("game:player-left"); socket.off("game:starting");
      socket.off("game:question"); socket.off("game:answer-count");
      socket.off("game:question-result"); socket.off("game:leaderboard");
      socket.off("game:finished"); socket.off("game:not-found");
      socket.off("game:error"); socket.off("connect", joinGame);
    };
  }, [code, router, needsNickname]);

  function submitNickname() {
    if (!nicknameInput.trim()) return;
    sessionStorage.setItem("quroom-name", nicknameInput.trim());
    setNeedsNickname(false);
  }

  const handleStart = useCallback(() => { getSocket().emit("game:start"); }, []);
  const handleAnswer = useCallback((i: number) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(i);
    getSocket().emit("game:answer", i);
  }, [selectedAnswer]);
  function handleTextAnswer() {
    if (!textAnswer.trim() || selectedAnswer !== null) return;
    setSelectedAnswer(-1);
    getSocket().emit("game:answer", textAnswer.trim());
  }
  const handleNext = useCallback(() => { getSocket().emit("game:next"); }, []);
  const handleSkip = useCallback(() => { getSocket().emit("game:skip"); }, []);
  function handleLeave() {
    getSoundManager().stopAll();
    getSocket().emit("game:leave"); resetSocket();
    sessionStorage.removeItem("quroom-host"); router.push("/");
  }
  function toggleMute() {
    const newMuted = getSoundManager().toggleMute();
    setMuted(newMuted);
  }
  function copyCode() {
    navigator.clipboard.writeText(code);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  // === NICKNAME PROMPT (QR scan entry) ===
  if (needsNickname) return (
    <div className="flex items-center justify-center h-dvh p-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm space-y-6 text-center">
        <h1 className="text-4xl font-black">
          Qu<span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-fuchsia-400">Room</span>
        </h1>
        <p className="text-white/40 font-medium">닉네임을 입력하세요</p>
        <form onSubmit={(e) => { e.preventDefault(); submitNickname(); }} className="space-y-4">
          <input
            type="text"
            placeholder="닉네임"
            value={nicknameInput}
            onChange={(e) => setNicknameInput(e.target.value)}
            maxLength={20}
            autoFocus
            className="w-full px-5 py-4 bg-white/10 border border-white/10 rounded-2xl
                       focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20
                       text-xl text-center font-bold placeholder:text-white/20 transition-all"
          />
          <motion.button type="submit" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            className="btn-3d w-full px-6 py-4 bg-gradient-to-r from-violet-600 to-fuchsia-600
                       rounded-2xl font-extrabold text-xl">
            참가하기
          </motion.button>
        </form>
      </motion.div>
    </div>
  );

  // === ERROR ===
  if (error) return (
    <div className="flex flex-col items-center justify-center h-dvh gap-6 p-4">
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-6xl">😵</motion.div>
      <p className="text-red-400 text-xl font-bold text-center">{error}</p>
      <motion.button whileTap={{ scale: 0.95 }} onClick={() => router.push("/")}
        className="btn-3d px-8 py-3 bg-violet-600 rounded-2xl font-bold">홈으로</motion.button>
    </div>
  );

  // === CONNECTING ===
  if (!connected) return (
    <div className="flex items-center justify-center h-dvh">
      <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
        className="w-10 h-10 border-3 border-violet-500 border-t-transparent rounded-full" />
    </div>
  );

  // === LOBBY ===
  if (phase === "lobby") return (
    <div className="flex flex-col h-dvh relative">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-violet-600/15 rounded-full blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 w-80 h-80 bg-fuchsia-600/10 rounded-full blur-[120px]" />
      </div>
      <header className="flex items-center justify-between px-4 py-3 relative z-10">
        <h1 className="font-black text-lg">Qu<span className="text-violet-400">Room</span></h1>
        <div className="flex items-center gap-3">
          <button onClick={toggleMute} className="text-white/40 hover:text-white/70 transition-colors">
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
          <button onClick={handleLeave} className="flex items-center gap-1.5 text-white/40 hover:text-white/70 text-sm transition-colors">
            <LogOut className="w-4 h-4" /> 나가기
          </button>
        </div>
      </header>
      <div className="flex-1 flex flex-col items-center justify-center p-6 gap-8 relative z-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-2">
          <p className="text-white/40 text-sm font-semibold tracking-widest uppercase">게임 PIN</p>
          <motion.button onClick={copyCode} whileTap={{ scale: 0.95 }}
            className="text-6xl md:text-8xl font-black tracking-[0.2em] text-transparent bg-clip-text
                       bg-gradient-to-r from-violet-400 to-fuchsia-400 hover:from-violet-300 hover:to-fuchsia-300 transition-all">
            {code}
          </motion.button>
          <p className="text-white/30 text-xs font-medium">
            {copied ? <span className="text-green-400">복사됨!</span> : "클릭하여 복사"}
          </p>
        </motion.div>

        {/* QR Code */}
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15, type: "spring", stiffness: 200 }}
          className="p-3 bg-white rounded-2xl">
          <QRCodeSVG
            value={typeof window !== "undefined" ? `${window.location.origin}/room/${code}` : `https://quroom.onrender.com/room/${code}`}
            size={140}
            level="M"
            bgColor="#ffffff"
            fgColor="#0a0015"
          />
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="text-center">
          <h2 className="text-2xl font-extrabold">{quizTitle}</h2>
          <p className="text-white/40 mt-1 font-medium">{questionCount} question{questionCount !== 1 ? "s" : ""}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
          className="w-full max-w-md">
          <div className="flex items-center justify-between mb-3">
            <span className="text-white/40 text-sm font-semibold flex items-center gap-1.5">
              <Users className="w-4 h-4" /> 참가자
            </span>
            <span className="text-violet-400 font-black text-lg">{playerCount}</span>
          </div>
          <div className="flex flex-wrap gap-2 min-h-[80px] p-4 bg-white/5 backdrop-blur rounded-3xl border border-white/10">
            {players.length === 0 && (
              <p className="text-white/20 text-sm w-full text-center animate-pulse font-medium">참가자를 기다리는 중...</p>
            )}
            <AnimatePresence>
              {players.map((name) => (
                <motion.span key={name} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 500, damping: 25 }}
                  className="px-3 py-1.5 bg-white/10 rounded-xl text-sm font-bold">{name}</motion.span>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>

        {isHost ? (
          <motion.button onClick={handleStart} disabled={playerCount === 0} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            className="btn-3d px-16 py-5 bg-gradient-to-r from-violet-600 to-fuchsia-600 rounded-2xl
                       font-black text-2xl disabled:opacity-30 disabled:cursor-not-allowed animate-pulse-glow">
            게임 시작
          </motion.button>
        ) : (
          <p className="text-white/30 font-semibold animate-pulse">호스트가 시작할 때까지 대기 중...</p>
        )}
      </div>
    </div>
  );

  // === STARTING COUNTDOWN ===
  if (phase === "starting") return (
    <div className="flex items-center justify-center h-dvh">
      <div className="text-center">
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-white/40 text-2xl font-bold mb-6">
          준비하세요!
        </motion.p>
        <motion.div key={countdown} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="text-[12rem] font-black leading-none text-transparent bg-clip-text
                     bg-gradient-to-b from-violet-400 to-fuchsia-400">
          {countdown}
        </motion.div>
      </div>
    </div>
  );

  // === QUESTION ===
  if (phase === "question" && question) {
    const timerPct = question.timeLimit > 0 ? (timeLeft / question.timeLimit) * 100 : 0;
    const urgent = timeLeft <= 5;
    return (
      <div className="flex flex-col h-dvh">
        {/* Timer bar */}
        <div className="h-1.5 bg-white/5">
          <motion.div className={`h-full ${urgent ? "bg-red-500" : "bg-gradient-to-r from-violet-500 to-fuchsia-500"}`}
            animate={{ width: `${timerPct}%` }} transition={{ duration: 0.1 }} />
        </div>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-2">
            <span className="text-white/40 text-sm font-bold">{question.questionIndex + 1} / {question.totalQuestions}</span>
            {question.points > 1 && (
              <span className="px-1.5 py-0.5 bg-yellow-500/20 text-yellow-400 text-xs font-black rounded">
                {question.points}x
              </span>
            )}
          </div>
          <motion.span key={timeLeft} className={`text-3xl font-black ${urgent ? "text-red-400 animate-count-pulse" : "text-white"}`}>
            {timeLeft}
          </motion.span>
          <div className="flex items-center gap-2">
            {isHost && (
              <button onClick={handleSkip} className="px-2 py-1 text-xs font-bold text-white/30 hover:text-white/60 bg-white/5 hover:bg-white/10 rounded-lg transition-all">
                건너뛰기
              </button>
            )}
            <button onClick={toggleMute} className="text-white/30 hover:text-white/60 transition-colors">
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <span className="text-white/40 text-sm font-bold">{answerCount}/{playerCount} 응답</span>
          </div>
        </div>
        {/* Question + Image */}
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4 overflow-hidden">
          <motion.h2 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            className="text-2xl md:text-4xl font-extrabold text-center leading-tight max-w-3xl">
            {question.text}
          </motion.h2>
          {question.imageUrl && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
              className="max-h-[30vh] rounded-2xl overflow-hidden bg-white/5 border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={question.imageUrl} alt="Question" className="max-h-[30vh] object-contain" />
            </motion.div>
          )}
        </div>
        {/* Answer buttons */}
        {question.type === "shortanswer" ? (
          <div className="p-4 pb-6">
            {!isHost && selectedAnswer === null ? (
              <form onSubmit={(e) => { e.preventDefault(); handleTextAnswer(); }} className="flex gap-3">
                <input
                  type="text"
                  placeholder="답을 입력하세요..."
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  maxLength={200}
                  autoFocus
                  className="flex-1 px-5 py-4 bg-white/10 border border-white/10 rounded-2xl
                             focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20
                             text-xl text-center font-bold placeholder:text-white/20"
                />
                <motion.button type="submit" whileTap={{ scale: 0.95 }}
                  className="btn-3d px-8 py-4 bg-green-600 rounded-2xl font-extrabold text-lg">
                  제출
                </motion.button>
              </form>
            ) : !isHost ? (
              <div className="text-center py-6">
                <p className="text-white/40 text-lg font-bold">답변 완료! ✓</p>
              </div>
            ) : (
              <div className="text-center py-6 bg-white/5 rounded-2xl">
                <p className="text-white/30 font-medium">참가자들이 답을 입력하고 있습니다...</p>
              </div>
            )}
          </div>
        ) : question.type === "truefalse" ? (
          <div className="grid grid-cols-2 gap-4 p-4 pb-6">
            {question.options.map((opt, i) => {
              const isO = opt === "O";
              const isSelected = selectedAnswer === i;
              const isDisabled = selectedAnswer !== null;
              return (
                <motion.button key={i} onClick={() => !isHost && handleAnswer(i)}
                  disabled={isHost || isDisabled}
                  initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  whileTap={!isHost && !isDisabled ? { scale: 0.93 } : undefined}
                  className={`btn-3d relative p-8 md:p-14 rounded-3xl font-black text-5xl md:text-7xl
                             transition-all flex items-center justify-center
                             ${isO ? "bg-blue-600" : "bg-red-600"}
                             ${isSelected ? "ring-4 ring-white scale-95" : ""}
                             ${isDisabled && !isSelected ? "opacity-30" : ""}
                             ${isHost ? "cursor-default" : ""}`}
                >
                  {opt}
                </motion.button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 p-3 pb-6">
            {question.options.map((opt, i) => {
              const style = ANSWER_STYLES[i];
              const Icon = style.icon;
              const isSelected = selectedAnswer === i;
              const isDisabled = selectedAnswer !== null;
              return (
                <motion.button key={i} onClick={() => !isHost && handleAnswer(i)}
                  disabled={isHost || isDisabled}
                  initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  whileTap={!isHost && !isDisabled ? { scale: 0.93 } : undefined}
                  className={`btn-3d relative p-5 md:p-8 rounded-2xl font-extrabold text-lg md:text-xl
                             transition-all flex items-center justify-center gap-3 ${style.bg}
                             ${isSelected ? "ring-4 ring-white scale-95" : ""}
                             ${isDisabled && !isSelected ? "opacity-30" : ""}
                             ${isHost ? "cursor-default" : ""}`}
                >
                  <Icon className="w-6 h-6 md:w-8 md:h-8 shrink-0" fill="rgba(255,255,255,0.3)" />
                  <span className="truncate">{opt}</span>
                </motion.button>
              );
            })}
          </div>
        )}
        {selectedAnswer !== null && !isHost && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="text-center pb-4">
            <p className="text-white/40 text-lg font-bold">답변 완료! ✓</p>
          </motion.div>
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
          <span className="text-white/40 text-sm font-bold">{result.questionIndex + 1} / {result.totalQuestions}</span>
          {isHost && (
            <motion.button onClick={handleNext} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              className="btn-3d px-6 py-2.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 rounded-xl
                         font-bold flex items-center gap-2">
              다음 <ChevronRight className="w-4 h-4" />
            </motion.button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-2xl mx-auto space-y-6">
            <motion.h2 initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="text-xl font-extrabold text-center">{result.questionText}</motion.h2>

            {/* Answer bars */}
            <div className="space-y-3">
              {result.options.map((opt, i) => {
                const isCorrect = i === result.correctIndex;
                const isSelected = result.playerResult.selectedIndex === i;
                const pct = result.totalAnswers > 0 ? Math.round((result.answerCounts[i] / result.totalAnswers) * 100) : 0;
                const style = ANSWER_STYLES[i];
                const Icon = style.icon;
                return (
                  <motion.div key={i} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm font-semibold">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4" style={{ color: style.hex }} fill={style.hex} />
                        <span className={isCorrect ? "text-green-400" : ""}>{opt}</span>
                        {isCorrect && <Check className="w-4 h-4 text-green-400" />}
                        {isSelected && !isCorrect && <XIcon className="w-4 h-4 text-red-400" />}
                      </div>
                      <span className="text-white/40">{result.answerCounts[i]} ({pct}%)</span>
                    </div>
                    <div className="h-4 bg-white/5 rounded-full overflow-hidden">
                      <motion.div initial={{ width: 0 }}
                        animate={{ width: `${(result.answerCounts[i] / maxCount) * 100}%` }}
                        transition={{ duration: 0.8, delay: i * 0.1, ease: "easeOut" }}
                        className={`h-full rounded-full ${isCorrect ? "bg-green-500" : ""}`}
                        style={isCorrect ? {} : { backgroundColor: style.hex + "80" }} />
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Player result */}
            {!isHost && (
              <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
                className={`text-center p-8 rounded-3xl border-2 ${
                  result.playerResult.correct
                    ? "bg-green-500/10 border-green-500/30"
                    : "bg-red-500/10 border-red-500/30"
                }`}>
                <motion.p initial={{ scale: 0.5 }} animate={{ scale: 1 }}
                  className="text-5xl font-black mb-3">
                  {result.playerResult.correct ? "정답! 🎉" : result.playerResult.answered ? "오답! 😢" : "시간 초과! ⏰"}
                </motion.p>
                <p className="text-3xl font-black text-violet-400">
                  +<CountUp target={result.playerResult.pointsEarned} />
                </p>
                <p className="text-white/40 mt-2 font-semibold">
                  Total: {result.playerResult.totalScore.toLocaleString()} pts
                  {result.playerResult.streak > 1 && (
                    <span className="ml-2 text-orange-400">
                      <Flame className="w-4 h-4 inline" /> {result.playerResult.streak} streak
                    </span>
                  )}
                </p>
              </motion.div>
            )}

            {isHost && (
              <div className="text-center p-4 bg-white/5 rounded-2xl">
                <p className="text-white/40 font-semibold">{result.totalAnswers} / {result.totalPlayers} 응답</p>
              </div>
            )}
          </div>
        </div>
        {!isHost && (
          <div className="text-center pb-4"><p className="text-white/20 animate-pulse font-medium">호스트 대기 중...</p></div>
        )}
      </div>
    );
  }

  // === LEADERBOARD ===
  if (phase === "leaderboard") return (
    <div className="flex flex-col h-dvh">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-xl font-black flex items-center gap-2">
          <Crown className="w-5 h-5 text-yellow-400" /> 순위표
        </h2>
        {isHost && (
          <motion.button onClick={handleNext} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            className="btn-3d px-6 py-2.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 rounded-xl
                       font-bold flex items-center gap-2">
            다음 <ChevronRight className="w-4 h-4" />
          </motion.button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-lg mx-auto space-y-2">
          {rankings.map((entry, i) => {
            const rankColors = ["text-yellow-400", "text-slate-300", "text-amber-600"];
            return (
              <motion.div key={entry.nickname}
                initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08, type: "spring", stiffness: 200 }}
                className={`flex items-center gap-4 p-4 rounded-2xl transition-all ${
                  entry.isMe ? "bg-violet-500/20 border-2 border-violet-500 animate-pulse-glow" : "bg-white/5 border border-white/5"
                }`}>
                <span className={`text-2xl font-black w-10 text-center ${rankColors[entry.rank - 1] || "text-white/30"}`}>
                  {entry.rank <= 3 ? ["🥇", "🥈", "🥉"][entry.rank - 1] : entry.rank}
                </span>
                <div className="flex-1 min-w-0">
                  <span className="font-bold truncate block">{entry.nickname}</span>
                  {entry.streak > 1 && (
                    <span className="text-orange-400 text-xs font-semibold flex items-center gap-1">
                      <Flame className="w-3 h-3" /> {entry.streak} streak
                    </span>
                  )}
                </div>
                <span className="font-black text-violet-400"><CountUp target={entry.score} duration={600} /></span>
              </motion.div>
            );
          })}
        </div>
      </div>
      {!isHost && <div className="text-center pb-4"><p className="text-white/20 animate-pulse font-medium">호스트 대기 중...</p></div>}
    </div>
  );

  // === FINISHED ===
  if (phase === "finished") {
    const top3 = rankings.slice(0, 3);
    const myRank = rankings.find((r) => r.isMe);
    const podiumOrder = [top3[1], top3[0], top3[2]]; // 2nd, 1st, 3rd for visual layout
    const podiumHeights = [140, 190, 100];
    const podiumColors = ["from-slate-400 to-slate-500", "from-yellow-500 to-amber-500", "from-amber-700 to-amber-800"];
    const podiumEmoji = ["🥈", "🥇", "🥉"];

    return (
      <div className="flex flex-col h-dvh overflow-y-auto">
        <div className="max-w-lg mx-auto w-full p-4 space-y-8">
          <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}
            className="text-center pt-6">
            <h2 className="text-4xl font-black">게임 종료!</h2>
            <p className="text-white/40 font-medium mt-1">{quizTitle}</p>
          </motion.div>

          {/* Podium */}
          <div className="flex items-end justify-center gap-3 h-72 px-4">
            {podiumOrder.map((entry, i) => entry && (
              <motion.div key={entry.nickname} initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.2, type: "spring", stiffness: 200 }}
                className="flex flex-col items-center">
                <span className="text-3xl mb-2">{podiumEmoji[i]}</span>
                <span className="text-sm font-bold mb-2 truncate max-w-[80px]">{entry.nickname}</span>
                <div className={`w-20 md:w-28 bg-gradient-to-b ${podiumColors[i]} rounded-t-2xl flex flex-col items-center justify-center`}
                  style={{ height: podiumHeights[i] }}>
                  <span className="text-3xl font-black">{[2, 1, 3][i]}</span>
                  <span className="text-xs font-bold text-white/70">{entry.score.toLocaleString()}</span>
                </div>
              </motion.div>
            ))}
          </div>

          {/* My result */}
          {myRank && !isHost && (
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 1 }}
              className="text-center p-8 bg-violet-500/10 border-2 border-violet-500/30 rounded-3xl">
              <p className="text-white/40 font-semibold">내 순위</p>
              <p className="text-6xl font-black text-violet-400">#{myRank.rank}</p>
              <p className="text-xl font-bold mt-2">{myRank.score.toLocaleString()} pts</p>
            </motion.div>
          )}

          {/* Full rankings */}
          <div className="space-y-2">
            <h3 className="text-sm text-white/30 font-bold tracking-wider uppercase">전체 순위</h3>
            {rankings.map((entry, i) => (
              <motion.div key={entry.nickname}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 + i * 0.05 }}
                className={`flex items-center gap-4 p-3 rounded-2xl ${
                  entry.isMe ? "bg-violet-500/15 border border-violet-500/30" : "bg-white/5"
                }`}>
                <span className="font-black w-8 text-center text-white/30">{entry.rank}</span>
                <span className="flex-1 font-bold truncate">{entry.nickname}</span>
                <span className="font-black text-violet-400">{entry.score.toLocaleString()}</span>
              </motion.div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-3 pb-8">
            {isHost && (
              <motion.button whileTap={{ scale: 0.95 }}
                onClick={() => { getSoundManager().stopAll(); getSocket().emit("game:restart"); }}
                className="btn-3d w-full px-6 py-4 bg-gradient-to-r from-violet-600 to-fuchsia-600
                           rounded-2xl font-bold text-lg flex items-center justify-center gap-2">
                <RotateCcw className="w-5 h-5" /> 다시 하기
              </motion.button>
            )}
            <div className="flex gap-3">
              {isHost && (
                <motion.button whileTap={{ scale: 0.95 }} onClick={() => router.push("/create")}
                  className="btn-3d flex-1 px-6 py-4 bg-white/10 rounded-2xl font-bold text-lg
                             flex items-center justify-center gap-2">
                  새 퀴즈
                </motion.button>
              )}
              <motion.button whileTap={{ scale: 0.95 }} onClick={handleLeave}
                className="btn-3d flex-1 px-6 py-4 bg-white/10 rounded-2xl font-bold text-lg
                           flex items-center justify-center gap-2">
                <Home className="w-5 h-5" /> 홈
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
