"use client";

import type { QuestionDTO } from "@/types";

interface QuestionListProps {
  questions: QuestionDTO[];
  isHost: boolean;
  onVote: (id: string) => void;
  onAnswer: (id: string) => void;
  onPin: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function QuestionList({ questions, isHost, onVote, onAnswer, onPin, onDelete }: QuestionListProps) {
  return (
    <div className="space-y-3">
      {questions.map((q) => (
        <div
          key={q.id}
          className={`flex gap-3 p-4 rounded-xl border transition-colors ${
            q.pinned
              ? "bg-violet-950/30 border-violet-500/30"
              : "bg-slate-900 border-slate-800"
          }`}
        >
          {/* Vote button */}
          <button
            onClick={() => onVote(q.id)}
            className={`flex flex-col items-center gap-0.5 shrink-0 pt-0.5 transition-colors ${
              q.myVote ? "text-violet-400" : "text-slate-500 hover:text-violet-300"
            }`}
          >
            <svg width="20" height="12" viewBox="0 0 20 12" fill="currentColor">
              <path d="M10 0L20 12H0L10 0Z" />
            </svg>
            <span className="text-sm font-bold">{q.votes}</span>
          </button>

          {/* Content */}
          <div className="flex-1 min-w-0">
            {q.pinned && (
              <span className="text-violet-400 text-xs font-semibold mb-1 block">PINNED</span>
            )}
            <p className="text-slate-200 leading-relaxed">{q.text}</p>
            <span className="text-slate-600 text-xs mt-1 block">
              {new Date(q.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>

          {/* Host controls */}
          {isHost && (
            <div className="flex flex-col gap-1 shrink-0">
              <button
                onClick={() => onAnswer(q.id)}
                className="px-2 py-1 text-xs bg-green-900/40 hover:bg-green-800/40 text-green-300
                           rounded transition-colors"
                title="Mark as answered"
              >
                Done
              </button>
              <button
                onClick={() => onPin(q.id)}
                className="px-2 py-1 text-xs bg-violet-900/40 hover:bg-violet-800/40 text-violet-300
                           rounded transition-colors"
                title="Pin/unpin"
              >
                {q.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                onClick={() => onDelete(q.id)}
                className="px-2 py-1 text-xs bg-red-900/40 hover:bg-red-800/40 text-red-300
                           rounded transition-colors"
                title="Delete"
              >
                Del
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
