"use client";

import { useState } from "react";

interface PollCreatorProps {
  onCreate: (question: string, options: string[]) => void;
  onCancel: () => void;
}

export default function PollCreator({ onCreate, onCancel }: PollCreatorProps) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);

  function addOption() {
    if (options.length < 6) setOptions([...options, ""]);
  }

  function updateOption(index: number, value: string) {
    const next = [...options];
    next[index] = value;
    setOptions(next);
  }

  function removeOption(index: number) {
    if (options.length <= 2) return;
    setOptions(options.filter((_, i) => i !== index));
  }

  function handleCreate() {
    if (!question.trim()) return;
    const validOptions = options.filter((o) => o.trim());
    if (validOptions.length < 2) return;
    onCreate(question.trim(), validOptions.map((o) => o.trim()));
  }

  return (
    <div className="bg-slate-900 border border-violet-500/30 rounded-2xl p-5 space-y-4">
      <h3 className="font-semibold text-lg">Create a poll</h3>

      <input
        type="text"
        placeholder="Your question"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        maxLength={200}
        className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl
                   focus:outline-none focus:border-violet-500"
        autoFocus
      />

      <div className="space-y-2">
        {options.map((opt, i) => (
          <div key={i} className="flex gap-2">
            <input
              type="text"
              placeholder={`Option ${i + 1}`}
              value={opt}
              onChange={(e) => updateOption(i, e.target.value)}
              maxLength={100}
              className="flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl
                         focus:outline-none focus:border-violet-500 text-sm"
            />
            {options.length > 2 && (
              <button
                onClick={() => removeOption(i)}
                className="px-3 text-slate-500 hover:text-red-400 transition-colors"
              >
                x
              </button>
            )}
          </div>
        ))}
      </div>

      {options.length < 6 && (
        <button
          onClick={addOption}
          className="text-sm text-slate-500 hover:text-violet-300 transition-colors"
        >
          + Add option
        </button>
      )}

      <div className="flex gap-2">
        <button
          onClick={onCancel}
          className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl font-semibold transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleCreate}
          className="flex-1 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 rounded-xl font-semibold transition-colors"
        >
          Start poll
        </button>
      </div>
    </div>
  );
}
