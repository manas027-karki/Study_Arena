import { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';

import { api, type AuthUser } from './api';

type Subject = {
  _id: string;
  name: string;
  slug: string;
  topics: Array<{ _id: string; name: string }>;
};
type Room = {
  code: string;
  status: string;
  hostId: string;
  members: Array<{ userId: string; displayNameSnapshot: string; isReady: boolean }>;
  config: { subjectName: string; questionCount: number; timePerQuestionSec: number };
};
type QuestionPayload = {
  questionId: string;
  position: number;
  total: number;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  deadlineAt: string;
};
type QuestionResult = {
  correctOptionId: string;
  explanation: string | null;
  leaderboard: Array<{ userId: string; displayName: string; score: number }>;
};

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:4000';

export function App() {
  const [token, setToken] = useState('');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [difficulty, setDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD' | 'MIXED'>('MIXED');
  const [questionCount, setQuestionCount] = useState(5);
  const [timePerQuestionSec, setTimePerQuestionSec] = useState(20);
  const [room, setRoom] = useState<Room | null>(null);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [question, setQuestion] = useState<QuestionPayload | null>(null);
  const [result, setResult] = useState<QuestionResult | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const socket = useMemo(() => {
    if (!token) return null;
    return io(SOCKET_URL, { auth: { token }, transports: ['websocket'] });
  }, [token]);

  useEffect(() => {
    if (!socket) return;
    socket.on('room:state', (payload: { data: { room: Room } }) => setRoom(payload.data.room));
    socket.on('game:question', (payload: { data: { question: QuestionPayload } }) => {
      setResult(null);
      setQuestion(payload.data.question);
      setMessage('');
    });
    socket.on('game:question:result', (payload: { data: QuestionResult }) =>
      setResult(payload.data),
    );
    socket.on('game:finished', () => {
      setQuestion(null);
      setMessage('Game finished.');
    });
    socket.on('game:error', (payload: { error?: { message?: string } }) =>
      setMessage(payload.error?.message ?? 'Game error.'),
    );
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, [socket]);

  useEffect(() => {
    if (!token) return;
    void api
      .listSubjects(token)
      .then((res) => {
        setSubjects(res.data.subjects);
        if (res.data.subjects[0]) setSubjectId(res.data.subjects[0]._id);
      })
      .catch(() => {});
  }, [token]);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, displayName });
      setToken(res.data.accessToken);
      setUser(res.data.user);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Auth failed.');
    } finally {
      setBusy(false);
    }
  }

  async function createRoom() {
    if (!token) return;
    const subject = subjects.find((s) => s._id === subjectId);
    if (!subject) {
      setMessage('Select a subject first (run seed if none exist).');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await api.createRoom(token, {
        subjectId: subject._id,
        subjectName: subject.name,
        topicIds: subject.topics.map((t) => t._id),
        topicNames: subject.topics.map((t) => t.name),
        difficulty,
        questionCount,
        timePerQuestionSec,
        maxPlayers: 10,
      });
      setRoom(res.data.room);
      socket?.emit('room:join', { code: res.data.room.code });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom() {
    if (!token || !roomCodeInput.trim()) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await api.joinRoom(token, roomCodeInput.trim());
      setRoom(res.data.room);
      socket?.emit('room:join', { code: res.data.room.code });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setBusy(false);
    }
  }

  function toggleReady() {
    if (socket && room) {
      const me = room.members.find((m) => m.userId === user?.id);
      socket.emit('room:ready', { code: room.code, isReady: !(me?.isReady ?? false) });
    }
  }
  function startGame() {
    if (socket && room) socket.emit('game:start', { code: room.code });
  }
  function submitAnswer(optionId: string) {
    if (socket && room) {
      socket.emit('game:answer:submit', { code: room.code, selectedOptionId: optionId });
      setMessage('Answer submitted.');
    }
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
        <div className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <p className="text-sm font-semibold tracking-[0.2em] text-cyan-400 uppercase">
            QuizArena
          </p>
          <h1 className="mt-2 text-2xl font-bold">
            {mode === 'login' ? 'Login' : 'Create account'}
          </h1>
          <form className="mt-6 space-y-3" onSubmit={handleAuth}>
            {mode === 'register' && (
              <input
                className="w-full rounded bg-slate-800 px-3 py-2"
                placeholder="Display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            )}
            <input
              className="w-full rounded bg-slate-800 px-3 py-2"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              className="w-full rounded bg-slate-800 px-3 py-2"
              placeholder="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              disabled={busy}
              className="w-full rounded bg-cyan-500 px-3 py-2 font-semibold text-slate-950 disabled:opacity-60"
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Login' : 'Register'}
            </button>
          </form>
          <button
            className="mt-4 text-sm text-cyan-300 underline"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? 'Need an account? Register' : 'Have an account? Login'}
          </button>
          {message && <p className="mt-4 text-sm text-rose-300">{message}</p>}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <p className="text-sm text-cyan-400">
            Signed in as {user.displayName} ({user.role})
          </p>
          {!room && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <select
                  className="rounded bg-slate-800 px-3 py-2"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  <option value="">Select subject</option>
                  {subjects.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  className="rounded bg-slate-800 px-3 py-2"
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED')
                  }
                >
                  <option value="MIXED">Mixed</option>
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
                <label className="text-sm text-slate-300">
                  Q
                  <input
                    className="ml-2 w-20 rounded bg-slate-800 px-2 py-2"
                    type="number"
                    min={1}
                    max={50}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                  />
                </label>
                <label className="text-sm text-slate-300">
                  Sec
                  <input
                    className="ml-2 w-24 rounded bg-slate-800 px-2 py-2"
                    type="number"
                    min={5}
                    max={300}
                    value={timePerQuestionSec}
                    onChange={(e) => setTimePerQuestionSec(Number(e.target.value))}
                  />
                </label>
                <button
                  className="rounded bg-cyan-500 px-4 py-2 font-semibold text-slate-950"
                  onClick={createRoom}
                  disabled={busy}
                >
                  Create room
                </button>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  className="rounded bg-slate-800 px-3 py-2"
                  placeholder="Room code"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value)}
                />
                <button
                  className="rounded bg-slate-700 px-4 py-2 font-semibold"
                  onClick={joinRoom}
                  disabled={busy}
                >
                  Join room
                </button>
              </div>
              {subjects.length === 0 && (
                <p className="text-xs text-amber-300">
                  No subjects found. Run{' '}
                  <code>npm.cmd run seed --workspace @quizarena/backend</code> after MongoDB is
                  running.
                </p>
              )}
            </div>
          )}
          {message && <p className="mt-3 text-sm text-amber-300">{message}</p>}
        </div>

        {room && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="text-xl font-bold">Room {room.code}</h2>
            <p className="text-slate-300">
              Status: {room.status} | Subject: {room.config.subjectName} | Questions:{' '}
              {room.config.questionCount}
            </p>
            <ul className="mt-3 space-y-1 text-sm text-slate-300">
              {room.members.map((m) => (
                <li key={m.userId}>
                  {m.displayNameSnapshot} {m.userId === room.hostId ? '(host)' : ''}{' '}
                  {m.isReady ? '✅ Ready' : '⏳ Not ready'}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex gap-3">
              <button className="rounded bg-slate-700 px-4 py-2" onClick={toggleReady}>
                Toggle ready
              </button>
              {user.id === room.hostId && room.status === 'WAITING' && (
                <button
                  className="rounded bg-emerald-500 px-4 py-2 font-semibold text-slate-950"
                  onClick={startGame}
                >
                  Start game
                </button>
              )}
            </div>
          </div>
        )}

        {question && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">
              Question {question.position}/{question.total}
            </p>
            <h3 className="mt-2 text-lg font-semibold">{question.prompt}</h3>
            <div className="mt-4 grid gap-2">
              {question.options.map((option) => (
                <button
                  key={option.id}
                  className="rounded border border-slate-700 bg-slate-800 px-3 py-2 text-left hover:bg-slate-700"
                  onClick={() => submitAnswer(option.id)}
                >
                  {option.text}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Deadline: {new Date(question.deadlineAt).toLocaleTimeString()}
            </p>
          </div>
        )}

        {result && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h3 className="font-semibold">Question result</h3>
            <p className="mt-2 text-sm text-emerald-300">
              Correct option: {result.correctOptionId}
            </p>
            {result.explanation && (
              <p className="mt-1 text-sm text-slate-300">{result.explanation}</p>
            )}
            <ul className="mt-3 text-sm text-slate-300">
              {result.leaderboard.map((p) => (
                <li key={p.userId}>
                  {p.displayName}: {p.score}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
