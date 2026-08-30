"use client";

import type { PollDTO } from "@/types";

interface PollViewProps {
  poll: PollDTO;
  isHost: boolean;
  onVote: (optionIndex: number) => void;
  onEnd: () => void;
}

export default function PollView({ poll, isHost, onVote, onEnd }: PollViewProps) {
  const hasVoted = poll.myVote !== null;
  const showResults = hasVoted || !poll.active;
  const maxVotes = Math.max(...poll.results, 1);

  return (
    <div className="bg-slate-900 border border-violet-500/30 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          {poll.active && (
            <span className="inline-block px-2 py-0.5 bg-violet-600/30 text-violet-300 text-xs font-semibold rounded mb-2">
              LIVE POLL
            </span>
          )}
          <h3 className="font-semibold text-lg">{poll.question}</h3>
        </div>
        {isHost && poll.active && (
          <button
            onClick={onEnd}
            className="px-3 py-1.5 bg-red-900/40 hover:bg-red-800/40 text-red-300 rounded-lg text-sm transition-colors"
          >
            End poll
          </button>
        )}
      </div>

      <div className="space-y-2">
        {poll.options.map((opt, i) => {
          const pct = poll.totalVotes > 0 ? Math.round((poll.results[i] / poll.totalVotes) * 100) : 0;
          const isMyVote = poll.myVote === i;

          return (
            <button
              key={i}
              onClick={() => poll.active && onVote(i)}
              disabled={!poll.active}
              className={`w-full text-left rounded-xl p-3 transition-all relative overflow-hidden ${
                isMyVote
                  ? "border-2 border-violet-500 bg-violet-950/30"
                  : "border border-slate-700 bg-slate-800 hover:border-slate-600"
              } ${!poll.active ? "cursor-default" : "cursor-pointer"}`}
            >
              {/* Progress bar */}
              {showResults && (
                <div
                  className="absolute inset-y-0 left-0 bg-violet-600/15 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex justify-between items-center">
                <span className={`font-medium ${isMyVote ? "text-violet-200" : ""}`}>{opt}</span>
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
