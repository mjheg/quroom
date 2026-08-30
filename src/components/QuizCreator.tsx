"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetSocket } from "@/lib/socket";
import type { QuizQuestion } from "@/types";

const TIME_OPTIONS = [5, 10, 15, 20, 30, 60];
const ANSWER_COLORS = [
  { bg: "bg-red-600", hover: "hover:bg-red-500", border: "border-red-500" },
  { bg: "bg-blue-600", hover: "hover:bg-blue-500", border: "border-blue-500" },
  { bg: "bg-yellow-600", hover: "hover:bg-yellow-500", border: "border-yellow-500" },
  { bg: "bg-green-600", hover: "hover:bg-green-500", border: "border-green-500" },
];
const SHAPES = ["\u25B2", "\u25C6", "\u25CF", "\u25A0"]; // triangle, diamond, circle, square

interface QuestionDraft {
  text: string;
  options: string[];
  correctIndex: number;
  timeLimit: number;
}

function emptyQuestion(): QuestionDraft {
  return { text: "", options: ["", "", "", ""], correctIndex: 0, timeLimit: 20 };
}

export default function QuizCreator() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function updateQuestion(index: number, updates: Partial<QuestionDraft>) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...updates } : q))
    );
  }

  function updateOption(qIndex: number, optIndex: number, value: string) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const options = [...q.options];
        options[optIndex] = value;
        return { ...q, options };
      })
    );
  }

  function addQuestion() {
    setQuestions((prev) => [...prev, emptyQuestion()]);
  }

  function removeQuestion(index: number) {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      [next[index], next[newIndex]] = [next[newIndex], next[index]];
      return next;
    });
  }

  function validate(): string | null {
    if (!title.trim()) return "Enter a quiz title";
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.text.trim()) return `Question ${i + 1}: enter question text`;
      const filled = q.options.filter((o) => o.trim());
      if (filled.length < 2) return `Question ${i + 1}: need at least 2 options`;
      if (!q.options[q.correctIndex]?.trim())
        return `Question ${i + 1}: correct answer option is empty`;
    }
    return null;
  }

  function handleCreate() {
    const err = validate();
    if (err) { setError(err); return; }

    setLoading(true);
    setError("");

    const cleanedQuestions: QuizQuestion[] = questions.map((q) => {
      const validOptions = q.options.filter((o) => o.trim());
      let correctIndex = q.correctIndex;
      // Adjust if options were removed
      if (correctIndex >= validOptions.length) correctIndex = 0;
      // Map original correct to filtered position
      const originalCorrect = q.options[q.correctIndex]?.trim();
      const mappedIndex = validOptions.findIndex((o) => o.trim() === originalCorrect);
      if (mappedIndex >= 0) correctIndex = mappedIndex;

      return {
        text: q.text.trim(),
        options: validOptions.map((o) => o.trim()),
        correctIndex,
        timeLimit: q.timeLimit,
      };
    });

    const socket = resetSocket();
    socket.connect();
    socket.emit("game:create", { title: title.trim(), questions: cleanedQuestions }, (code) => {
      sessionStorage.setItem("quroom-host", "true");
      router.push(`/room/${code}`);
    });

    setTimeout(() => {
      setLoading(false);
      setError("Connection failed. Try again.");
    }, 10000);
  }

  return (
    <main className="min-h-screen p-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-black">
            Qu<span className="text-violet-400">Room</span>
            <span className="text-slate-500 text-lg font-normal ml-3">Create Quiz</span>
          </h1>
          <button
            onClick={() => router.push("/")}
            className="text-slate-500 hover:text-slate-300 text-sm transition-colors"
          >
            Cancel
          </button>
        </div>

        {/* Title */}
        <input
          type="text"
          placeholder="Quiz title (e.g. Science Test Chapter 3)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={100}
          className="w-full px-5 py-4 bg-slate-900 border border-slate-800 rounded-2xl
                     focus:outline-none focus:border-violet-500 text-xl font-semibold"
        />

        {/* Questions */}
        {questions.map((q, qi) => (
          <div key={qi} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-violet-400 font-bold text-sm">
                Question {qi + 1} of {questions.length}
              </span>
              <div className="flex items-center gap-2">
                {/* Time limit */}
                <select
                  value={q.timeLimit}
                  onChange={(e) => updateQuestion(qi, { timeLimit: Number(e.target.value) })}
                  className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-sm
                             focus:outline-none focus:border-violet-500"
                >
                  {TIME_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}s
                    </option>
                  ))}
                </select>
                {/* Move buttons */}
                <button
                  onClick={() => moveQuestion(qi, -1)}
                  disabled={qi === 0}
                  className="px-2 py-1 text-slate-500 hover:text-white disabled:opacity-30 text-sm"
                >
                  ↑
                </button>
                <button
                  onClick={() => moveQuestion(qi, 1)}
                  disabled={qi === questions.length - 1}
                  className="px-2 py-1 text-slate-500 hover:text-white disabled:opacity-30 text-sm"
                >
                  ↓
                </button>
                {questions.length > 1 && (
                  <button
                    onClick={() => removeQuestion(qi)}
                    className="px-2 py-1 text-red-400 hover:text-red-300 text-sm"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>

            {/* Question text */}
            <textarea
              placeholder="Type your question..."
              value={q.text}
              onChange={(e) => updateQuestion(qi, { text: e.target.value })}
              maxLength={500}
              rows={2}
              className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl
                         focus:outline-none focus:border-violet-500 resize-none"
            />

            {/* Options */}
            <div className="grid grid-cols-2 gap-3">
              {q.options.map((opt, oi) => (
                <div
                  key={oi}
                  className={`flex items-center gap-2 p-3 rounded-xl border-2 transition-all cursor-pointer ${
                    q.correctIndex === oi
                      ? `${ANSWER_COLORS[oi].border} bg-slate-800`
                      : "border-slate-700 bg-slate-800/50"
                  }`}
                  onClick={() => updateQuestion(qi, { correctIndex: oi })}
                >
                  <span className={`text-lg ${q.correctIndex === oi ? "opacity-100" : "opacity-40"}`}>
                    {q.correctIndex === oi ? "\u2713" : SHAPES[oi]}
                  </span>
                  <input
                    type="text"
                    placeholder={`Option ${oi + 1}`}
                    value={opt}
                    onChange={(e) => { e.stopPropagation(); updateOption(qi, oi, e.target.value); }}
                    onClick={(e) => e.stopPropagation()}
                    maxLength={200}
                    className="flex-1 bg-transparent focus:outline-none text-sm"
                  />
                </div>
              ))}
            </div>
            <p className="text-slate-600 text-xs">Click an option to mark it as correct</p>
          </div>
        ))}

        {/* Add question */}
        <button
          onClick={addQuestion}
          className="w-full px-4 py-4 bg-slate-900/50 border-2 border-dashed border-slate-700
                     hover:border-violet-500/50 rounded-2xl text-slate-400 hover:text-violet-300
                     transition-colors font-semibold"
        >
          + Add question
        </button>

        {/* Error */}
        {error && <p className="text-red-400 text-sm text-center">{error}</p>}

        {/* Create button */}
        <button
          onClick={handleCreate}
          disabled={loading}
          className="w-full px-6 py-4 bg-violet-600 hover:bg-violet-500 rounded-2xl font-bold
                     text-xl disabled:opacity-50 transition-colors"
        >
          {loading ? "Creating..." : `Start Game (${questions.length} question${questions.length !== 1 ? "s" : ""})`}
        </button>
      </div>
    </main>
  );
}
