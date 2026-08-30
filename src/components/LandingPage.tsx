"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetSocket } from "@/lib/socket";

export default function LandingPage() {
  const router = useRouter();
  const [hostName, setHostName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinName, setJoinName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleCreate() {
    if (!hostName.trim()) { setError("Enter your name"); return; }
    setLoading(true);
    setError("");
    // Fresh socket — cleans up any previous room connection
    const socket = resetSocket();
    socket.connect();
    socket.emit("room:create", hostName.trim(), (code) => {
      sessionStorage.setItem("quroom-name", hostName.trim());
      sessionStorage.setItem("quroom-host", "true");
      router.push(`/room/${code}`);
    });
    // Timeout fallback
    setTimeout(() => { setLoading(false); setError("Connection failed. Try again."); }, 8000);
  }

  function handleJoin() {
    if (!joinCode.trim()) { setError("Enter a room code"); return; }
    setLoading(true);
    setError("");
    sessionStorage.setItem("quroom-name", joinName.trim() || "Participant");
    sessionStorage.removeItem("quroom-host");
    router.push(`/room/${joinCode.trim()}`);
  }

  return (
    <main className="flex items-center justify-center min-h-screen p-4">
      <div className="w-full max-w-md space-y-8">
        {/* Hero */}
        <div className="text-center space-y-3">
          <h1 className="text-5xl font-black tracking-tight">
            Qu<span className="text-violet-400">Room</span>
          </h1>
          <p className="text-slate-400 text-lg">
            Live Q&A — no login required
          </p>
        </div>

        {/* Host section */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-semibold text-lg">Host a session</h2>
            <p className="text-slate-500 text-sm">Create a room for your audience</p>
          </div>
          <input
            type="text"
            placeholder="Your name"
            value={hostName}
            onChange={(e) => setHostName(e.target.value)}
            maxLength={30}
            className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl
                       focus:outline-none focus:border-violet-500 text-lg"
          />
          <button
            onClick={handleCreate}
            disabled={loading}
            className="w-full px-6 py-3 bg-violet-600 hover:bg-violet-500 rounded-xl font-semibold
                       disabled:opacity-50 transition-colors text-lg"
          >
            {loading ? "Creating..." : "Create Room"}
          </button>
        </div>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-slate-800" />
          <span className="text-slate-600 text-sm">or join a session</span>
          <div className="flex-1 h-px bg-slate-800" />
        </div>

        {/* Join section */}
        <form onSubmit={(e) => { e.preventDefault(); handleJoin(); }} className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Room code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              className="flex-1 px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl
                         focus:outline-none focus:border-violet-500 text-lg font-mono"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700
                         rounded-xl font-semibold disabled:opacity-50 transition-colors"
            >
              Join
            </button>
          </div>
          <input
            type="text"
            placeholder="Your name (optional)"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            maxLength={30}
            className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl
                       focus:outline-none focus:border-violet-500 text-sm"
          />
        </form>

        {error && <p className="text-red-400 text-sm text-center">{error}</p>}

        {/* Features */}
        <div className="grid grid-cols-3 gap-3 pt-4">
          <div className="text-center p-3 rounded-xl bg-slate-900/50">
            <div className="text-2xl mb-1">?</div>
            <p className="text-xs text-slate-500">Anonymous Q&A</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-slate-900/50">
            <div className="text-2xl mb-1">^</div>
            <p className="text-xs text-slate-500">Upvote questions</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-slate-900/50">
            <div className="text-2xl mb-1">#</div>
            <p className="text-xs text-slate-500">Live polls</p>
          </div>
        </div>
      </div>
    </main>
  );
}
