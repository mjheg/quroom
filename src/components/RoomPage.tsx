"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { getSocket, resetSocket } from "@/lib/socket";
import QuestionList from "./QuestionList";
import AskBox from "./AskBox";
import PollView from "./PollView";
import PollCreator from "./PollCreator";
import type { QuestionDTO, PollDTO, RoomUser } from "@/types";

interface RoomPageProps {
  code: string;
}

export default function RoomPage({ code }: RoomPageProps) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [userCount, setUserCount] = useState(0);
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [activePoll, setActivePoll] = useState<PollDTO | null>(null);
  const [pollHistory, setPollHistory] = useState<PollDTO[]>([]);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const name = sessionStorage.getItem("quroom-name") || "Participant";
    const socket = getSocket();

    function joinRoom() {
      socket.emit("room:join", { code, nickname: name });
    }

    function onJoined({ isHost: h, users }: { isHost: boolean; users: RoomUser[] }) {
      if (!mountedRef.current) return;
      setIsHost(h);
      setUserCount(users.length);
      setConnected(true);
      setReconnecting(false);
    }
    function onUserCount(count: number) { if (mountedRef.current) setUserCount(count); }
    function onNotFound() {
      if (!mountedRef.current) return;
      alert("Room not found");
      router.push("/");
    }
    function onQuestions(qs: QuestionDTO[]) { if (mountedRef.current) setQuestions(qs); }
    function onPollUpdate(poll: PollDTO) { if (mountedRef.current) setActivePoll(poll); }
    function onPollEnded(poll: PollDTO) {
      if (!mountedRef.current) return;
      setActivePoll(poll);
      setPollHistory(prev => [...prev, poll]);
    }
    function onHostTransferred() {
      if (!mountedRef.current) return;
      setIsHost(true);
    }
    function onDisconnect() {
      if (!mountedRef.current) return;
      setConnected(false);
      setReconnecting(true);
    }
    function onReconnect() {
      if (!mountedRef.current) return;
      // Rejoin room after reconnection
      joinRoom();
    }

    socket.on("room:joined", onJoined);
    socket.on("room:user-count", onUserCount);
    socket.on("room:not-found", onNotFound);
    socket.on("questions:list", onQuestions);
    socket.on("poll:update", onPollUpdate);
    socket.on("poll:ended", onPollEnded);
    socket.on("room:host-transferred", onHostTransferred);
    socket.on("disconnect", onDisconnect);
    socket.on("connect", onReconnect);

    if (socket.connected) {
      joinRoom();
    } else {
      socket.connect();
      // onReconnect (connect event) will call joinRoom
    }

    return () => {
      mountedRef.current = false;
      socket.off("room:joined", onJoined);
      socket.off("room:user-count", onUserCount);
      socket.off("room:not-found", onNotFound);
      socket.off("questions:list", onQuestions);
      socket.off("poll:update", onPollUpdate);
      socket.off("poll:ended", onPollEnded);
      socket.off("room:host-transferred", onHostTransferred);
      socket.off("disconnect", onDisconnect);
      socket.off("connect", onReconnect);
    };
  }, [code, router]);

  const handleAsk = useCallback((text: string) => {
    getSocket().emit("question:ask", text);
  }, []);

  const handleVote = useCallback((id: string) => {
    getSocket().emit("question:vote", id);
  }, []);

  const handleAnswer = useCallback((id: string) => {
    getSocket().emit("question:answer", id);
  }, []);

  const handlePin = useCallback((id: string) => {
    getSocket().emit("question:pin", id);
  }, []);

  const handleDelete = useCallback((id: string) => {
    getSocket().emit("question:delete", id);
  }, []);

  const handlePollVote = useCallback((optIdx: number) => {
    getSocket().emit("poll:vote", optIdx);
  }, []);

  const handleEndPoll = useCallback(() => {
    getSocket().emit("poll:end");
  }, []);

  const handleCreatePoll = useCallback((question: string, options: string[]) => {
    getSocket().emit("poll:create", { question, options });
    setShowPollCreator(false);
  }, []);

  const handleDismissPoll = useCallback(() => {
    setActivePoll(null);
  }, []);

  function copyLink() {
    navigator.clipboard.writeText(`${window.location.origin}/room/${code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleLeave() {
    getSocket().emit("room:leave");
    resetSocket();
    sessionStorage.removeItem("quroom-host");
    router.push("/");
  }

  if (!connected) {
    return (
      <div className="flex items-center justify-center h-dvh">
        <p className="text-slate-400">
          {reconnecting ? "Reconnecting..." : "Connecting..."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-dvh">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 gap-2">
        <div className="flex items-center gap-3">
          <h1 className="font-black text-lg">
            Qu<span className="text-violet-400">Room</span>
          </h1>
          <button
            onClick={copyLink}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700
                       rounded-lg transition-colors text-sm font-mono"
          >
            <span className="text-violet-400 font-semibold">{code}</span>
            <span className="text-slate-500 text-xs">{copied ? "Copied!" : "Share"}</span>
          </button>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-400 text-sm">{userCount} joined</span>
          {isHost && (
            <span className="px-2 py-0.5 bg-violet-600/30 text-violet-300 text-xs font-semibold rounded">HOST</span>
          )}
          <button onClick={handleLeave} className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
            Leave
          </button>
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto p-4 space-y-4">
          {/* Active poll */}
          {activePoll && (
            <PollView
              poll={activePoll}
              isHost={isHost}
              onVote={handlePollVote}
              onEnd={handleEndPoll}
              onDismiss={handleDismissPoll}
            />
          )}

          {/* Host controls — show when no active poll or poll ended */}
          {isHost && (!activePoll || !activePoll.active) && !showPollCreator && (
            <button
              onClick={() => setShowPollCreator(true)}
              className="w-full px-4 py-2.5 bg-slate-900 border border-slate-800 hover:border-violet-500/50
                         rounded-xl text-sm text-slate-400 hover:text-violet-300 transition-colors"
            >
              + Create a poll
            </button>
          )}

          {/* Poll creator */}
          {showPollCreator && (
            <PollCreator
              onCreate={handleCreatePoll}
              onCancel={() => setShowPollCreator(false)}
            />
          )}

          {/* Poll history */}
          {pollHistory.length > 0 && !activePoll && (
            <details className="group">
              <summary className="text-slate-500 text-sm cursor-pointer hover:text-slate-300 transition-colors">
                Past polls ({pollHistory.length})
              </summary>
              <div className="mt-3 space-y-3">
                {pollHistory.map((poll) => (
                  <PollView
                    key={poll.id}
                    poll={poll}
                    isHost={false}
                    onVote={() => {}}
                    onEnd={() => {}}
                  />
                ))}
              </div>
            </details>
          )}

          {/* Questions */}
          <QuestionList
            questions={questions}
            isHost={isHost}
            onVote={handleVote}
            onAnswer={handleAnswer}
            onPin={handlePin}
            onDelete={handleDelete}
          />

          {questions.length === 0 && !activePoll && (
            <div className="text-center py-12">
              <p className="text-slate-500 text-lg">No questions yet</p>
              <p className="text-slate-600 text-sm mt-1">Be the first to ask something!</p>
            </div>
          )}
        </div>
      </div>

      {/* Ask box — always at bottom */}
      <AskBox onAsk={handleAsk} />
    </div>
  );
}
