"use client";

import type { PollDTO } from "@/types";

interface PollViewProps {
  poll: PollDTO;
  isHost: boolean;
  onVote: (optionIndex: number) => void;
  onEnd: () => void;
  onDismiss?: () => void;
}

export default function PollView({ poll, isHost, onVote, onEnd, onDismiss }: PollViewProps) {
  const hasVoted = poll.myVote !== null;
  const showResults = hasVoted || !poll.active;

  return (
    <div className="bg-slate-900 border border-violet-500/30 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          {poll.active ? (
            <span className="inline-block px-2 py-0.5 bg-violet-600/30 text-violet-300 text-xs font-semibold rounded mb-2">
              LIVE POLL
            </span>
          ) : (
            <span className="inline-block px-2 py-0.5 bg-slate-700/50 text-slate-400 text-xs font-semibold rounded mb-2">
              RESULTS
            </span>
          )}
          <h3 className="font-semibold text-lg">{poll.question}</h3>
        </div>
        <div className="flex gap-2">
          {isHost && poll.active && (
            <button
              onClick={onEnd}
              className="px-3 py-1.5 bg-red-900/40 hover:bg-red-800/40 text-red-300 rounded-lg text-sm transition-colors"
            >
              End poll
            </button>
          )}
          {isHost && !poll.active && onDismiss && (
            <button
              onClick={onDismiss}
              className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-semibold transition-colors"
            >
              Next
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {poll.options.map((opt, i) => {
          const pct = poll.totalVotes > 0 ? Math.round((poll.results[i] / poll.totalVotes) * 100) : 0;
          const isMyVote = poll.myVote === i;
          const isWinner = !poll.active && poll.results[i] === Math.max(...poll.results) && poll.totalVotes > 0;

          return (
            <button
              key={i}
              onClick={() => poll.active && onVote(i)}
              disabled={!poll.active}
              className={`w-full text-left rounded-xl p-3 transition-all relative overflow-hidden ${
                isMyVote
                  ? "border-2 border-violet-500 bg-violet-950/30"
                  : isWinner
                    ? "border border-green-500/50 bg-green-950/20"
                    : "border border-slate-700 bg-slate-800 hover:border-slate-600"
              } ${!poll.active ? "cursor-default" : "cursor-pointer"}`}
            >
              {showResults && (
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                    isWinner ? "bg-green-600/15" : "bg-violet-600/15"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex justify-between items-center">
                <span className={`font-medium ${isMyVote ? "text-violet-200" : isWinner ? "text-green-200" : ""}`}>
                  {opt}
                </span>
                {showResults && (
                  <span className="text-sm text-slate-400 ml-2">{pct}% ({poll.results[i]})</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-slate-500 text-xs text-center">
        {poll.totalVotes} vote{poll.totalVotes !== 1 ? "s" : ""}
        {!poll.active && " — Poll ended"}
      </p>
    </div>
  );
}
