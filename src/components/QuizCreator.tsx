"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { resetSocket } from "@/lib/socket";
import { getSavedQuizzes, saveQuiz, deleteQuiz, getQuizById, type SavedQuiz } from "@/lib/quizStorage";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, ArrowUp, ArrowDown, Clock, Play, X, Triangle, Diamond, Circle, Square, ImagePlus, Save, FolderOpen, FileText } from "lucide-react";
import type { QuizQuestion, QuestionType } from "@/types";

const TIME_OPTIONS = [5, 10, 15, 20, 30, 60];
const ANSWER_STYLES = [
  { bg: "bg-[#E21B3C]", border: "border-[#E21B3C]", icon: Triangle, label: "A" },
  { bg: "bg-[#1368CE]", border: "border-[#1368CE]", icon: Diamond, label: "B" },
  { bg: "bg-[#D89E00]", border: "border-[#D89E00]", icon: Circle, label: "C" },
  { bg: "bg-[#26890C]", border: "border-[#26890C]", icon: Square, label: "D" },
];

interface QuestionDraft {
  text: string;
  type: QuestionType;
  imageUrl: string;
  options: string[];
  correctIndex: number;
  timeLimit: number;
  points: number; // 1 = normal, 2 = double
}

function emptyQuestion(type: QuestionType = "multiple"): QuestionDraft {
  if (type === "truefalse") {
    return { text: "", type: "truefalse", imageUrl: "", options: ["O", "X"], correctIndex: 0, timeLimit: 15, points: 1 };
  }
  if (type === "shortanswer") {
    return { text: "", type: "shortanswer", imageUrl: "", options: [""], correctIndex: 0, timeLimit: 30, points: 1 };
  }
  return { text: "", type: "multiple", imageUrl: "", options: ["", "", "", ""], correctIndex: 0, timeLimit: 20, points: 1 };
}

export default function QuizCreator() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);
  const [loading, setLoading] = useState(false);
  const [maxPlayers, setMaxPlayers] = useState(0);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [error, setError] = useState("");
  const [savedQuizzes, setSavedQuizzes] = useState<SavedQuiz[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    setSavedQuizzes(getSavedQuizzes());
    // Load quiz if editing
    const loadId = searchParams.get("load");
    if (loadId) {
      const quiz = getQuizById(loadId);
      if (quiz) {
        setTitle(quiz.title);
        setQuestions(quiz.questions.map((q) => ({
          text: q.text,
          type: q.type,
          imageUrl: q.imageUrl || "",
          options: q.type === "truefalse" ? ["O", "X"] : [...q.options, ...Array(4 - q.options.length).fill("")].slice(0, 4),
          correctIndex: q.correctIndex,
          timeLimit: q.timeLimit, points: q.points || 1,
        })));
        setEditingId(loadId);
      }
    }
  }, [searchParams]);

  function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    const quizData = {
      title: title.trim(),
      questions: buildCleanedQuestions(),
    };
    if (editingId) {
      updateQuizInStorage(editingId, quizData);
    } else {
      const saved = saveQuiz(quizData);
      setEditingId(saved.id);
    }
    setSavedQuizzes(getSavedQuizzes());
    setError("");
    // Brief success feedback
    setError("저장됨!");
    setTimeout(() => setError(""), 1500);
  }

  function updateQuizInStorage(id: string, data: { title: string; questions: QuizQuestion[] }) {
    const quizzes = getSavedQuizzes();
    const idx = quizzes.findIndex((q) => q.id === id);
    if (idx >= 0) {
      quizzes[idx] = { ...quizzes[idx], ...data, updatedAt: Date.now() };
      localStorage.setItem("quroom-saved-quizzes", JSON.stringify(quizzes));
    }
  }

  function loadQuiz(quiz: SavedQuiz) {
    setTitle(quiz.title);
    setQuestions(quiz.questions.map((q) => ({
      text: q.text,
      type: q.type,
      imageUrl: q.imageUrl || "",
      options: q.type === "truefalse" ? ["O", "X"] : [...q.options, ...Array(4 - q.options.length).fill("")].slice(0, 4),
      correctIndex: q.correctIndex,
      timeLimit: q.timeLimit, points: q.points || 1,
    })));
    setEditingId(quiz.id);
    setShowLibrary(false);
  }

  function handleDeleteSaved(id: string) {
    deleteQuiz(id);
    setSavedQuizzes(getSavedQuizzes());
    if (editingId === id) setEditingId(null);
  }

  function updateQuestion(index: number, updates: Partial<QuestionDraft>) {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...updates } : q)));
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

  function addQuestion() { setQuestions((prev) => [...prev, emptyQuestion()]); }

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
    if (!title.trim()) return "퀴즈 제목을 입력하세요";
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.text.trim()) return `${i + 1}번 문제: 질문을 입력하세요`;
      const filled = q.options.filter((o) => o.trim());
      if (filled.length < 2) return `${i + 1}번 문제: 최소 2개의 보기가 필요합니다`;
      if (!q.options[q.correctIndex]?.trim())
        return `${i + 1}번 문제: 정답 보기가 비어있습니다`;
    }
    return null;
  }

  function buildCleanedQuestions(): QuizQuestion[] {
    return questions.map((q) => {
      if (q.type === "truefalse") {
        return {
          text: q.text.trim(),
          type: "truefalse" as const,
          imageUrl: q.imageUrl.trim() || undefined,
          options: ["O", "X"],
          correctIndex: q.correctIndex,
          timeLimit: q.timeLimit, points: q.points,
        };
      }
      const validOptions = q.options.filter((o) => o.trim());
      const originalCorrect = q.options[q.correctIndex]?.trim();
      const mappedIndex = validOptions.findIndex((o) => o.trim() === originalCorrect);
      return {
        text: q.text.trim(),
        type: "multiple" as const,
        imageUrl: q.imageUrl.trim() || undefined,
        options: validOptions.map((o) => o.trim()),
        correctIndex: mappedIndex >= 0 ? mappedIndex : 0,
        timeLimit: q.timeLimit, points: q.points,
      };
    });
  }

  function handleCreate() {
    const err = validate();
    if (err) { setError(err); return; }
    setLoading(true);
    setError("");

    const cleanedQuestions = buildCleanedQuestions();

    // Auto-save before starting
    if (editingId) {
      updateQuizInStorage(editingId, { title: title.trim(), questions: cleanedQuestions });
    } else {
      saveQuiz({ title: title.trim(), questions: cleanedQuestions });
    }

    const socket = resetSocket();
    socket.connect();
    socket.emit("game:create", { title: title.trim(), questions: cleanedQuestions, maxPlayers, shuffleQuestions, shuffleOptions }, (code) => {
      sessionStorage.setItem("quroom-host", "true");
      router.push(`/room/${code}`);
    });
    setTimeout(() => { setLoading(false); setError("연결 실패. 다시 시도하세요."); }, 10000);
  }

  return (
    <main className="min-h-dvh overflow-auto relative">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-violet-600/15 rounded-full blur-[120px]" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-fuchsia-600/10 rounded-full blur-[120px]" />
      </div>

      <div className="max-w-2xl mx-auto p-4 pb-32 relative z-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between mb-6"
        >
          <h1 className="text-2xl font-black">
            Qu<span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-fuchsia-400">Room</span>
            <span className="text-white/30 text-base font-semibold ml-3">
              {editingId ? "퀴즈 수정" : "퀴즈 만들기"}
            </span>
          </h1>
          <div className="flex items-center gap-2">
            <button onClick={handleSave} title="퀴즈 저장"
              className="p-2 hover:bg-white/10 rounded-xl transition-colors text-white/40 hover:text-violet-400">
              <Save className="w-5 h-5" />
            </button>
            <button onClick={() => setShowLibrary(!showLibrary)} title="내 퀴즈"
              className={`p-2 rounded-xl transition-colors ${showLibrary ? "bg-violet-500/20 text-violet-400" : "hover:bg-white/10 text-white/40"}`}>
              <FolderOpen className="w-5 h-5" />
            </button>
            <button onClick={() => router.push("/")}
              className="p-2 hover:bg-white/10 rounded-xl transition-colors">
              <X className="w-5 h-5 text-white/40" />
            </button>
          </div>
        </motion.div>

        {/* Quiz Library */}
        <AnimatePresence>
          {showLibrary && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden mb-6"
            >
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-bold text-white/40 flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" /> 저장된 퀴즈
                </h3>
                {savedQuizzes.length === 0 ? (
                  <p className="text-white/20 text-sm text-center py-4">저장된 퀴즈가 없습니다</p>
                ) : (
                  savedQuizzes.map((quiz) => (
                    <div key={quiz.id}
                      className={`flex items-center gap-3 p-3 rounded-xl transition-all ${
                        editingId === quiz.id ? "bg-violet-500/15 border border-violet-500/30" : "bg-white/5 hover:bg-white/8"
                      }`}
                    >
                      <FileText className="w-4 h-4 text-white/30 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{quiz.title}</p>
                        <p className="text-white/30 text-xs">
                          {quiz.questions.length} question{quiz.questions.length !== 1 ? "s" : ""}
                          {" · "}
                          {new Date(quiz.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <button onClick={() => loadQuiz(quiz)}
                        className="px-3 py-1.5 bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 rounded-lg text-xs font-bold transition-colors">
                        Load
                      </button>
                      <button onClick={() => handleDeleteSaved(quiz.id)}
                        className="p-1.5 hover:bg-red-500/20 text-red-400/50 hover:text-red-400 rounded-lg transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Title */}
        <motion.input
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          type="text"
          placeholder="퀴즈 제목..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={100}
          className="w-full px-5 py-4 bg-white/5 border border-white/10 rounded-2xl
                     focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20
                     text-xl font-bold placeholder:text-white/20 transition-all mb-6"
        />

        {/* Questions */}
        <AnimatePresence mode="popLayout">
          {questions.map((q, qi) => (
            <motion.div
              key={qi}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="bg-white/5 border border-white/10 rounded-3xl p-5 space-y-4 mb-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-violet-400 font-extrabold text-sm tracking-wide">
                    Q{qi + 1} / {questions.length}
                  </span>
                  <button
                    onClick={() => {
                      const cycle: QuestionType[] = ["multiple", "truefalse", "shortanswer"];
                      const idx = cycle.indexOf(q.type);
                      const newType = cycle[(idx + 1) % cycle.length];
                      const draft = emptyQuestion(newType);
                      updateQuestion(qi, { type: newType, options: draft.options, correctIndex: 0, timeLimit: draft.timeLimit });
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      q.type === "truefalse"
                        ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                        : q.type === "shortanswer"
                          ? "bg-green-500/20 text-green-400 border border-green-500/30"
                          : "bg-white/5 text-white/40 border border-white/10 hover:text-white/60"
                    }`}
                  >
                    {q.type === "truefalse" ? "O/X" : q.type === "shortanswer" ? "단답형" : "ABC"}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1 px-3 py-1.5 bg-white/5 rounded-xl">
                    <Clock className="w-3.5 h-3.5 text-white/40" />
                    <select
                      value={q.timeLimit}
                      onChange={(e) => updateQuestion(qi, { timeLimit: Number(e.target.value) })}
                      className="bg-transparent text-sm font-semibold focus:outline-none cursor-pointer"
                    >
                      {TIME_OPTIONS.map((t) => (
                        <option key={t} value={t} className="bg-slate-900">{t}s</option>
                      ))}
                    </select>
                  </div>
                  <button onClick={() => updateQuestion(qi, { points: q.points === 2 ? 1 : 2 })}
                    className={`px-2 py-1.5 rounded-lg text-xs font-black transition-all ${
                      q.points === 2 ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30" : "bg-white/5 text-white/20 hover:text-white/40"
                    }`}>
                    2x
                  </button>
                  <button onClick={() => moveQuestion(qi, -1)} disabled={qi === 0}
                    className="p-1.5 hover:bg-white/10 rounded-lg disabled:opacity-20 transition-all">
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button onClick={() => moveQuestion(qi, 1)} disabled={qi === questions.length - 1}
                    className="p-1.5 hover:bg-white/10 rounded-lg disabled:opacity-20 transition-all">
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  {questions.length > 1 && (
                    <button onClick={() => removeQuestion(qi)}
                      className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-lg transition-all">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <textarea
                placeholder="질문을 입력하세요..."
                value={q.text}
                onChange={(e) => updateQuestion(qi, { text: e.target.value })}
                maxLength={500}
                rows={2}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-2xl
                           focus:outline-none focus:border-violet-500 resize-none text-lg
                           placeholder:text-white/20 transition-all"
              />

              {/* Image URL */}
              <div className="flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-white/30 shrink-0" />
                <input
                  type="url"
                  placeholder="이미지 URL (선택사항)"
                  value={q.imageUrl}
                  onChange={(e) => updateQuestion(qi, { imageUrl: e.target.value })}
                  className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-xl
                             focus:outline-none focus:border-violet-500 text-sm
                             placeholder:text-white/15 transition-all"
                />
              </div>
              {q.imageUrl && (
                <div className="rounded-xl overflow-hidden bg-white/5 border border-white/10 max-h-40 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={q.imageUrl}
                    alt="Question image preview"
                    className="max-h-40 object-contain"
                  />
                </div>
              )}

              {q.type === "shortanswer" ? (
                /* Short answer */
                <div className="space-y-2">
                  {q.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={oi === 0 ? "정답 (필수)" : "대체 정답 (선택)"}
                        value={opt}
                        onChange={(e) => updateOption(qi, oi, e.target.value)}
                        className="flex-1 px-4 py-3 bg-white/5 border border-green-500/30 rounded-xl
                                   focus:outline-none focus:border-green-500 text-sm font-medium
                                   placeholder:text-white/20"
                      />
                      {oi > 0 && (
                        <button onClick={() => {
                          const newOpts = q.options.filter((_, i) => i !== oi);
                          setQuestions((prev) => prev.map((qq, i) => i === qi ? { ...qq, options: newOpts } : qq));
                        }} className="p-1.5 text-red-400/50 hover:text-red-400">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  {q.options.length < 5 && (
                    <button onClick={() => {
                      const newOpts = [...q.options, ""];
                      setQuestions((prev) => prev.map((qq, i) => i === qi ? { ...qq, options: newOpts } : qq));
                    }} className="text-green-400/60 hover:text-green-400 text-xs font-bold">
                      + 대체 정답 추가
                    </button>
                  )}
                </div>
              ) : q.type === "truefalse" ? (
                /* O/X options */
                <div className="grid grid-cols-2 gap-3">
                  {[{ label: "O", color: "bg-blue-600", border: "border-blue-500" }, { label: "X", color: "bg-red-600", border: "border-red-500" }].map((opt, oi) => {
                    const isCorrect = q.correctIndex === oi;
                    return (
                      <motion.div
                        key={oi}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => updateQuestion(qi, { correctIndex: oi })}
                        className={`flex items-center justify-center gap-3 p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                          isCorrect ? `${opt.border} bg-white/10` : "border-white/10 bg-white/5"
                        }`}
                      >
                        <span className={`w-10 h-10 rounded-full flex items-center justify-center text-xl font-black ${
                          isCorrect ? opt.color : "bg-white/10"
                        }`}>
                          {opt.label}
                        </span>
                        {isCorrect && <span className="text-green-400 font-bold text-sm">✓ 정답</span>}
                      </motion.div>
                    );
                  })}
                </div>
              ) : (
                /* Multiple choice options */
                <div className="grid grid-cols-2 gap-3">
                  {q.options.map((opt, oi) => {
                    const style = ANSWER_STYLES[oi];
                    const isCorrect = q.correctIndex === oi;
                    const Icon = style.icon;
                    return (
                      <motion.div
                        key={oi}
                        whileTap={{ scale: 0.97 }}
                        className={`flex items-center gap-2 p-3 rounded-2xl border-2 transition-all cursor-pointer ${
                          isCorrect
                            ? `${style.border} bg-white/10`
                            : "border-white/10 bg-white/5 hover:bg-white/8"
                        }`}
                        onClick={() => updateQuestion(qi, { correctIndex: oi })}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isCorrect ? style.bg : "bg-white/10"
                        }`}>
                          <Icon className="w-4 h-4 text-white" fill={isCorrect ? "white" : "none"} />
                        </div>
                        <input
                          type="text"
                          placeholder={`보기 ${style.label}`}
                          value={opt}
                          onChange={(e) => { e.stopPropagation(); updateOption(qi, oi, e.target.value); }}
                          onClick={(e) => e.stopPropagation()}
                          maxLength={200}
                          className="flex-1 bg-transparent focus:outline-none text-sm font-medium
                                     placeholder:text-white/20"
                        />
                        {isCorrect && (
                          <span className="text-xs font-bold text-green-400 shrink-0">✓</span>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              )}
              <p className="text-white/20 text-xs font-medium">
                {q.type === "shortanswer" ? "정답과 대체 정답을 입력하세요" : q.type === "truefalse" ? "O 또는 X를 탭하여 정답 설정" : "보기를 탭하여 정답으로 설정"}
              </p>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* 질문 추가 */}
        <motion.button
          onClick={addQuestion}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          className="w-full px-4 py-4 border-2 border-dashed border-white/10
                     hover:border-violet-500/50 rounded-3xl text-white/30 hover:text-violet-300
                     transition-all font-bold flex items-center justify-center gap-2 mb-6"
        >
          <Plus className="w-5 h-5" />
          질문 추가
        </motion.button>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-red-400 text-sm text-center font-medium mb-4"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Sticky bottom bar */}
      <div className="fixed bottom-0 inset-x-0 p-4 bg-gradient-to-t from-[#0a0015] via-[#0a0015] to-transparent z-20">
        <div className="max-w-2xl mx-auto space-y-3">
          {/* Game settings */}
          <div className="flex items-center justify-center gap-4 flex-wrap">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={shuffleQuestions} onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="accent-violet-500" />
              <span className="text-white/30 text-xs font-medium">문제 셔플</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={shuffleOptions} onChange={(e) => setShuffleOptions(e.target.checked)}
                className="accent-violet-500" />
              <span className="text-white/30 text-xs font-medium">보기 셔플</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-white/30 text-xs font-medium">최대 인원</span>
              <select value={maxPlayers} onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="px-2 py-1 bg-white/10 border border-white/10 rounded-lg text-xs font-semibold
                           focus:outline-none cursor-pointer">
                <option value={0} className="bg-slate-900">무제한</option>
                {[10, 20, 30, 50, 100].map((n) => (
                  <option key={n} value={n} className="bg-slate-900">{n}명</option>
                ))}
              </select>
            </div>
          </div>
          <motion.button
            onClick={handleCreate}
            disabled={loading}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="btn-3d w-full px-6 py-4 bg-gradient-to-r from-violet-600 to-fuchsia-600
                       rounded-2xl font-extrabold text-xl disabled:opacity-50 transition-colors
                       flex items-center justify-center gap-3"
          >
            <Play className="w-5 h-5" fill="white" />
            {loading ? "생성 중..." : `게임 시작 · ${questions.length}문제`}
          </motion.button>
        </div>
      </div>
    </main>
  );
}
