"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetSocket } from "@/lib/socket";

export default function LandingPage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [joinName, setJoinName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleJoin() {
    if (!joinCode.trim()) { setError("Enter a game PIN"); return; }
    if (!joinName.trim()) { setError("Enter your nickname"); return; }
    setLoading(true);
    setError("");
    sessionStorage.setItem("quroom-name", joinName.trim());
    sessionStorage.removeItem("quroom-host");
    // Reset socket for clean join
    resetSocket();
    router.push(`/room/${joinCode.trim()}`);
  }

  return (
    <main className="flex items-center justify-center min-h-screen p-4">
      <div className="w-full max-w-md space-y-8">
        {/* Hero */}
        <div className="text-center space-y-3">
          <h1 className="text-6xl font-black tracking-tight">
            Qu<span className="text-violet-400">Room</span>
          </h1>
          <p className="text-slate-400 text-lg">
            Live quizzes — fun, fast, free
          </p>
        </div>

        {/* Join game */}
        <form
          onSubmit={(e) => { e.preventDefault(); handleJoin(); }}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <input
            type="text"
            placeholder="Game PIN"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            className="w-full px-5 py-4 bg-slate-800 border border-slate-700 rounded-xl
                       focus:outline-none focus:border-violet-500 text-2xl font-mono text-center
                       tracking-widest placeholder:text-slate-600 placeholder:tracking-normal placeholder:font-sans"
          />
          <input
            type="text"
            placeholder="Nickname"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            maxLength={20}
            className="w-full px-5 py-3 bg-slate-800 border border-slate-700 rounded-xl
                       focus:outline-none focus:border-violet-500 text-lg text-center"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full px-6 py-4 bg-violet-600 hover:bg-violet-500 rounded-xl font-bold
                       text-xl disabled:opacity-50 transition-colors"
          >
            Enter
          </button>
        </form>

        {error && <p className="text-red-400 text-sm text-center">{error}</p>}

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-slate-800" />
          <span className="text-slate-600 text-sm">or</span>
          <div className="flex-1 h-px bg-slate-800" />
        </div>

        {/* Host */}
        <button
          onClick={() => router.push("/create")}
          className="w-full px-6 py-4 bg-slate-800 hover:bg-slate-700 border border-slate-700
                     rounded-xl font-semibold text-lg transition-colors"
        >
          Create a quiz
        </button>

        {/* Features */}
        <div className="grid grid-cols-3 gap-3 pt-2">
          <div className="text-center p-3 rounded-xl bg-slate-900/50">
            <div className="text-2xl mb-1">⚡</div>
            <p className="text-xs text-slate-500">Speed scoring</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-slate-900/50">
            <div className="text-2xl mb-1">🏆</div>
            <p className="text-xs text-slate-500">Leaderboard</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-slate-900/50">
            <div className="text-2xl mb-1">🔥</div>
            <p className="text-xs text-slate-500">Streak bonus</p>
          </div>
        </div>
      </div>
    </main>
  );
}
