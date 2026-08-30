"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetSocket } from "@/lib/socket";
import { motion } from "framer-motion";
import { Zap, Trophy, Flame, Gamepad2 } from "lucide-react";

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
    resetSocket();
    router.push(`/room/${joinCode.trim()}`);
  }

  return (
    <main className="flex items-center justify-center min-h-dvh p-4 overflow-auto relative">
      {/* Background gradient blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-violet-600/20 rounded-full blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-fuchsia-600/15 rounded-full blur-[120px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-violet-800/10 rounded-full blur-[150px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="w-full max-w-md space-y-8 relative z-10"
      >
        {/* Hero */}
        <motion.div
          className="text-center space-y-3"
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <h1 className="text-7xl font-black tracking-tight">
            Qu<span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-fuchsia-400">Room</span>
          </h1>
          <p className="text-white/50 text-lg font-medium">
            Live quizzes — fun, fast, free
          </p>
        </motion.div>

        {/* Join game */}
        <motion.form
          onSubmit={(e) => { e.preventDefault(); handleJoin(); }}
          className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-6 space-y-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <input
            type="text"
            placeholder="Game PIN"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            className="w-full px-5 py-4 bg-white/10 border border-white/10 rounded-2xl
                       focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20
                       text-2xl font-mono text-center tracking-[0.3em]
                       placeholder:text-white/20 placeholder:tracking-normal placeholder:font-sans
                       transition-all"
          />
          <input
            type="text"
            placeholder="Nickname"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            maxLength={20}
            className="w-full px-5 py-3.5 bg-white/10 border border-white/10 rounded-2xl
                       focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20
                       text-lg text-center placeholder:text-white/20 transition-all"
          />
          <motion.button
            type="submit"
            disabled={loading}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="btn-3d w-full px-6 py-4 bg-gradient-to-r from-violet-600 to-fuchsia-600
                       rounded-2xl font-extrabold text-xl disabled:opacity-50 transition-colors"
          >
            {loading ? "Joining..." : "Enter"}
          </motion.button>
        </motion.form>

        {error && (
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-red-400 text-sm text-center font-medium"
          >
            {error}
          </motion.p>
        )}

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-white/10" />
          <span className="text-white/30 text-sm font-medium">or</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        {/* Host */}
        <motion.button
          onClick={() => router.push("/create")}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="btn-3d w-full px-6 py-4 bg-white/5 hover:bg-white/10 border border-white/10
                     rounded-2xl font-bold text-lg transition-all flex items-center justify-center gap-3"
        >
          <Gamepad2 className="w-5 h-5 text-violet-400" />
          Create a quiz
        </motion.button>

        {/* Features */}
        <motion.div
          className="grid grid-cols-3 gap-3 pt-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          {[
            { icon: <Zap className="w-6 h-6 text-yellow-400" />, label: "Speed scoring" },
            { icon: <Trophy className="w-6 h-6 text-violet-400" />, label: "Leaderboard" },
            { icon: <Flame className="w-6 h-6 text-orange-400" />, label: "Streak bonus" },
          ].map((f) => (
            <div key={f.label} className="text-center p-3 rounded-2xl bg-white/5 border border-white/5">
              <div className="flex justify-center mb-1.5">{f.icon}</div>
              <p className="text-xs text-white/40 font-medium">{f.label}</p>
            </div>
          ))}
        </motion.div>
      </motion.div>
    </main>
  );
}
