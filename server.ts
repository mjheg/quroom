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

const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

interface RoomState {
  users: Map<string, RoomUser>;
  hostId: string;
  questions: Map<string, Question>;
  activePoll: Poll | null;
  questionIdCounter: number;
  pollIdCounter: number;
  createdAt: Date;
  lastActivity: number;
}

const rooms = new Map<string, RoomState>();

function getActiveCodes(): Set<string> { return new Set(rooms.keys()); }

function touchRoom(room: RoomState) { room.lastActivity = Date.now(); }

function questionsForClient(room: RoomState, socketId: string): QuestionDTO[] {
  return Array.from(room.questions.values())
    .filter(q => !q.answered)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.votes - a.votes;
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

/** Transfer host to next available user, or delete room if empty */
function handleUserLeave(io: Server, socket: { id: string }, roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room) return;

  room.users.delete(socket.id);
  io.to(roomCode).emit("room:user-left", socket.id);

  if (room.users.size === 0) {
    rooms.delete(roomCode);
    return;
  }

  io.to(roomCode).emit("room:user-count", room.users.size);

  // Transfer host if needed
  if (room.hostId === socket.id) {
    const nextUser = room.users.values().next().value!;
    room.hostId = nextUser.socketId;
    nextUser.isHost = true;
    io.to(nextUser.socketId).emit("room:host-transferred");
    // Re-broadcast so new host gets updated UI
    for (const [sid] of room.users) {
      const u = room.users.get(sid)!;
      io.to(sid).emit("room:joined", {
        code: roomCode,
        isHost: u.isHost,
        users: Array.from(room.users.values()),
      });
    }
  }
}

app.prepare().then(() => {
  const httpServer = createServer(handle);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: "*" },
    path: "/api/socketio",
  });

  // Cleanup stale rooms every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (room.users.size === 0 || now - room.lastActivity > ROOM_TTL_MS) {
        // Notify remaining users
        for (const [sid] of room.users) {
          io.to(sid).emit("room:not-found");
        }
        rooms.delete(code);
      }
    }
  }, 5 * 60 * 1000);

  io.on("connection", (socket) => {
    let currentRoom: string | null = null;

    /** Leave current room if in one */
    function leaveCurrentRoom() {
      if (!currentRoom) return;
      socket.leave(currentRoom);
      handleUserLeave(io, { id: socket.id! }, currentRoom);
      currentRoom = null;
    }

    socket.on("room:create", (nickname, callback) => {
      if (!nickname || typeof nickname !== "string") return;
      leaveCurrentRoom();

      const code = generateRoomCode(getActiveCodes());
      const hostUser: RoomUser = { socketId: socket.id!, nickname: nickname.trim().slice(0, 30), isHost: true };
      const room: RoomState = {
        users: new Map([[socket.id!, hostUser]]),
        hostId: socket.id!,
        questions: new Map(),
        activePoll: null,
        questionIdCounter: 0,
        pollIdCounter: 0,
        createdAt: new Date(),
        lastActivity: Date.now(),
      };
      rooms.set(code, room);
      socket.join(code);
      currentRoom = code;
      callback(code);
      socket.emit("room:joined", { code, isHost: true, users: [hostUser] });
    });

    socket.on("room:join", ({ code, nickname }) => {
      if (!code || typeof code !== "string") return;
      const room = rooms.get(code);
      if (!room) { socket.emit("room:not-found"); return; }

      // Leave old room first (handles room switching)
      if (currentRoom && currentRoom !== code) {
        leaveCurrentRoom();
      }

      const isHost = room.hostId === socket.id!;
      const name = (nickname || "Participant").trim().slice(0, 30);
      const user: RoomUser = { socketId: socket.id!, nickname: name, isHost };
      room.users.set(socket.id!, user);
      socket.join(code);
      currentRoom = code;
      touchRoom(room);

      const users = Array.from(room.users.values());
      socket.emit("room:joined", { code, isHost, users });
      if (!isHost) socket.to(code).emit("room:user-joined", user);
      io.to(code).emit("room:user-count", room.users.size);

      socket.emit("questions:list", questionsForClient(room, socket.id!));
      if (room.activePoll) {
        socket.emit("poll:update", pollForClient(room.activePoll, socket.id!));
      }
    });

    socket.on("room:leave", () => {
      leaveCurrentRoom();
    });

    // === Q&A ===
    socket.on("question:ask", (text) => {
      if (!currentRoom || !text || typeof text !== "string") return;
      const room = rooms.get(currentRoom);
      if (!room || !room.users.has(socket.id!)) return;
      const trimmed = text.trim().slice(0, 300);
      if (!trimmed) return;

      const q: Question = {
        id: `q-${++room.questionIdCounter}`,
        text: trimmed,
        authorName: "Anonymous",
        votes: 0,
        votedBy: new Set(),
        answered: false,
        pinned: false,
        timestamp: Date.now(),
      };
      room.questions.set(q.id, q);
      touchRoom(room);
      broadcastQuestions(io, currentRoom);
    });

    socket.on("question:vote", (questionId) => {
      if (!currentRoom || typeof questionId !== "string") return;
      const room = rooms.get(currentRoom);
      if (!room) return;
      const q = room.questions.get(questionId);
      if (!q) return;

      if (q.votedBy.has(socket.id!)) {
        q.votedBy.delete(socket.id!);
        q.votes--;
      } else {
        q.votedBy.add(socket.id!);
        q.votes++;
      }
      touchRoom(room);
      broadcastQuestions(io, currentRoom);
    });

    socket.on("question:answer", (questionId) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;
      const q = room.questions.get(questionId);
      if (q) { q.answered = true; touchRoom(room); broadcastQuestions(io, currentRoom); }
    });

    socket.on("question:pin", (questionId) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;
      const q = room.questions.get(questionId);
      if (q) { q.pinned = !q.pinned; touchRoom(room); broadcastQuestions(io, currentRoom); }
    });

    socket.on("question:delete", (questionId) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;
      room.questions.delete(questionId);
      touchRoom(room);
      broadcastQuestions(io, currentRoom);
    });

    // === Polls ===
    socket.on("poll:create", ({ question, options }) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id!) return;
      if (!question || !options || options.length < 2 || options.length > 6) return;

      room.activePoll = {
        id: `poll-${++room.pollIdCounter}`,
        question: question.trim().slice(0, 200),
        options: options.map((o: string) => o.trim().slice(0, 100)),
        votes: new Map(),
        active: true,
        timestamp: Date.now(),
      };
      touchRoom(room);
      broadcastPoll(io, currentRoom);
    });

    socket.on("poll:vote", (optionIndex) => {
      if (!currentRoom || typeof optionIndex !== "number") return;
      const room = rooms.get(currentRoom);
      if (!room || !room.activePoll || !room.activePoll.active) return;
      if (optionIndex < 0 || optionIndex >= room.activePoll.options.length) return;

      room.activePoll.votes.set(socket.id!, optionIndex);
      touchRoom(room);
      broadcastPoll(io, currentRoom);
    });

    socket.on("poll:end", () => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || room.hostId !== socket.id! || !room.activePoll) return;

      room.activePoll.active = false;
      for (const [socketId] of room.users) {
        io.to(socketId).emit("poll:ended", pollForClient(room.activePoll, socketId));
      }
      room.activePoll = null;
      touchRoom(room);
    });

    // === Disconnect ===
    socket.on("disconnect", () => {
      leaveCurrentRoom();
    });
  });

  httpServer.listen(port, () => {
    console.log(`> QuRoom running on http://localhost:${port}`);
  });
});
