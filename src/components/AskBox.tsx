"use client";

import { useState, type FormEvent } from "react";

interface AskBoxProps {
  onAsk: (text: string) => void;
}

export default function AskBox({ onAsk }: AskBoxProps) {
  const [text, setText] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onAsk(text.trim());
    setText("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2 p-4 bg-slate-900 border-t border-slate-800">
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ask a question anonymously..."
        maxLength={300}
        className="flex-1 px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl
                   focus:outline-none focus:border-violet-500"
      />
      <button
        type="submit"
        className="px-5 py-3 bg-violet-600 hover:bg-violet-500 rounded-xl font-semibold transition-colors"
      >
        Ask
      </button>
    </form>
  );
}
