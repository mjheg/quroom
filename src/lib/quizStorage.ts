"use client";

import type { QuestionType } from "@/types";

export interface SavedQuiz {
  id: string;
  title: string;
  questions: {
    text: string;
    type: QuestionType;
    imageUrl?: string;
    options: string[];
    correctIndex: number;
    timeLimit: number;
    points?: number;
  }[];
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "quroom-saved-quizzes";

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function getSavedQuizzes(): SavedQuiz[] {
  if (typeof window === "undefined") return [];
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return [];
    return JSON.parse(data) as SavedQuiz[];
  } catch {
    return [];
  }
}

export function saveQuiz(quiz: Omit<SavedQuiz, "id" | "createdAt" | "updatedAt">): SavedQuiz {
  const quizzes = getSavedQuizzes();
  const saved: SavedQuiz = {
    ...quiz,
    id: generateId(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  quizzes.unshift(saved);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(quizzes));
  return saved;
}

export function updateQuiz(id: string, quiz: Omit<SavedQuiz, "id" | "createdAt" | "updatedAt">): SavedQuiz | null {
  const quizzes = getSavedQuizzes();
  const idx = quizzes.findIndex((q) => q.id === id);
  if (idx === -1) return null;
  quizzes[idx] = { ...quizzes[idx], ...quiz, updatedAt: Date.now() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(quizzes));
  return quizzes[idx];
}

export function deleteQuiz(id: string): boolean {
  const quizzes = getSavedQuizzes();
  const filtered = quizzes.filter((q) => q.id !== id);
  if (filtered.length === quizzes.length) return false;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  return true;
}

export function getQuizById(id: string): SavedQuiz | null {
  return getSavedQuizzes().find((q) => q.id === id) || null;
}
