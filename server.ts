import { createServer } from "http";
import next from "next";
import { Server } from "socket.io";
import { generateRoomCode } from "./src/lib/roomCode";
import type { ServerToClientEvents, ClientToServerEvents, RoomUser, Question, QuestionDTO, Poll, PollDTO } from "./src/types";

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

interface RoomState {
  users: Map<string, RoomUser>;
  hostId: string;
  questions: Map<string, Question>;
  activePoll: Poll | null;
  questionIdCounter: number;
  pollIdCounter: number;
  createdAt: Date;
}

const rooms = new Map<string, RoomState>();

function getActiveCodes(): Set<string> { return new Set(rooms.keys()); }

function questionsForClient(room: RoomState, socketId: string): QuestionDTO[] {
  return Array.from(room.questions.values())
    .filter(q => !q.answered) // hide answered by default
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.votes - a.votes; // most votes first
    })
    .map(q => ({
      id: q.id,
      text: q.text,
      authorName: q.authorName,
      votes: q.votes,
      myVote: q.votedBy.has(socketId),
      answered: q.answered,
      pinned: q.pinned,
      timestamp: q.timestamp,
    }));
}

function pollForClient(poll: Poll, socketId: string): PollDTO {
  const results = new Array(poll.options.length).fill(0);
  let myVote: number | null = null;
  for (const [sid, optIdx] of poll.votes) {
    results[optIdx]++;
    if (sid === socketId) myVote = optIdx;
  }
  return {
    id: poll.id,
    question: poll.question,
    options: poll.options,
    results,
    totalVotes: poll.votes.size,
    myVote,
    active: poll.active,
  };
}

function broadcastQuestions(io: Server, roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room) return;
  for (const [socketId] of room.users) {
    io.to(socketId).emit("questions:list", questionsForClient(room, socketId));
  }
}

function broadcastPoll(io: Server, roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room || !room.activePoll) return;
  for (const [socketId] of room.users) {
    io.to(socketId).emit("poll:update", pollForClient(room.activePoll, socketId));
  }
}

app.prepare().then(() => {
  const httpServer = createServer(handle);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: "*" },
    path: "/api/socketio",
  });

  io.on("connection", (socket) => {
    let currentRoom: string | null = null;

    socket.on("room:create", (nickname, callback) => {
      const code = generateRoomCode(getActiveCodes());
      const hostUser: RoomUser = { socketId: socket.id!, nickname, isHost: true };
      const room: RoomState = {
        users: new Map([[socket.id!, hostUser]]),
        hostId: socket.id!,
        questions: new Map(),
        activePoll: null,
        questionIdCounter: 0,
        pollIdCounter: 0,
        createdAt: new Date(),
      };
      rooms.set(code, room);
      socket.join(code);
      currentRoom = code;
      callback(code);
      socket.emit("room:joined", { code, isHost: true, users: [hostUser] });
    });

    socket.on("room:join", ({ code, nickname }) => {
      const room = rooms.get(code);
      if (!room) { socket.emit("room:not-found"); return; }

      const isHost = room.hostId === socket.id!;
      const user: RoomUser = { socketId: socket.id!, nickname, isHost };
      room.users.set(socket.id!, user);
      socket.join(code);
      currentRoom = code;

      const users = Array.from(room.users.values());
      socket.emit("room:joined", { code, isHost, users });
      if (!isHost) socket.to(code).emit("room:user-joined", user);
      io.to(code).emit("room:user-count", room.users.size);

      // Send current questions and poll
      socket.emit("questions:list", questionsForClient(room, socket.id!));
      if (room.activePoll) {
        socket.emit("poll:update", pollForClient(room.activePoll, socket.id!));
      }
    });

    // === Q&A ===
    socket.on("question:ask", (text) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room) return;
      const user = room.users.get(socket.id!);
      if (!user) return;

      const q: Question = {
        id: `q-${++room.questionIdCounter}`,
        text: text.trim(),
        authorName: "Anonymous",
        votes: 0,
        votedBy: new Set(),
        answered: false,
        pinned: false,
        timestamp: Date.now(),
      };
      room.questions.set(q.id, q);
      broadcastQuestions(io, currentRoom);
    });

    socket.on("question:vote", (questionId) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room) return;
      const q = room.questions.get(questionId);
      if (!q) return;

      if (q.votedBy.has(socket.id!)) {
        // Unvote
        q.votedBy.delete(socket.id!);
        q.votes--;
      } else {
        q.votedBy.add(socket.id!);
        q.votes++;
      }
      broadcastQuestions(io, currentRoom);
    });

    socket.on("question:answer", (questionId) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;
      const q = room.questions.get(questionId);
      if (q) { q.answered = true; broadcastQuestions(io, currentRoom); }
    });

    socket.on("question:pin", (questionId) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;
      const q = room.questions.get(questionId);
      if (q) { q.pinned = !q.pinned; broadcastQuestions(io, currentRoom); }
    });

    socket.on("question:delete", (questionId) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;
      room.questions.delete(questionId);
      broadcastQuestions(io, currentRoom);
    });

    // === Polls ===
    socket.on("poll:create", ({ question, options }) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;

      room.activePoll = {
        id: `poll-${++room.pollIdCounter}`,
        question,
        options,
        votes: new Map(),
        active: true,
        timestamp: Date.now(),
      };
      broadcastPoll(io, currentRoom);
    });

    socket.on("poll:vote", (optionIndex) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || !room.activePoll || !room.activePoll.active) return;
      if (optionIndex < 0 || optionIndex >= room.activePoll.options.length) return;

      room.activePoll.votes.set(socket.id!, optionIndex);
      broadcastPoll(io, currentRoom);
    });

    socket.on("poll:end", () => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id! || !room.activePoll) return;

      room.activePoll.active = false;
      // Send final results
      for (const [socketId] of room.users) {
        io.to(socketId).emit("poll:ended", pollForClient(room.activePoll, socketId));
      }
      room.activePoll = null;
    });

    // === Disconnect ===
    socket.on("disconnect", () => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room) return;
      room.users.delete(socket.id!);
      socket.to(currentRoom).emit("room:user-left", socket.id!);
      io.to(currentRoom).emit("room:user-count", room.users.size);
      if (room.users.size === 0) {
        rooms.delete(currentRoom);
      }
    });
  });

  httpServer.listen(port, () => {
    console.log(`> QuRoom running on http://localhost:${port}`);
  });
});
