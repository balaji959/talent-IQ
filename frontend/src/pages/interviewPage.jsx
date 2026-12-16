import { lazy, Suspense, useContext, useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CodeXml,
  Copy,
  ExternalLink,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Send,
  UserRound,
  Video,
  VideoOff,
} from "lucide-react";
import Navbar from "../components/Navbar";
import OutputPanel from "../components/outputPanel";
import { PracticeContext, checkExamples } from "../lib/practice";
import { runCode } from "../lib/runCode";
import { connectRoom, requestRoom, seatKey } from "../lib/roomClient";
import { PROBLEMS } from "../data/problems";
import "../interview.css";

const SharedEditor = lazy(() => import("../components/sharedEditor"));

export default function InterviewPage() {
  const { id } = useParams();
  return <Lobby key={id || "new"} id={id} />;
}

function Lobby({ id }) {
  const { getToken } = useContext(PracticeContext);
  const navigate = useNavigate();
  const [entered, setEntered] = useState(() => id && sessionStorage.getItem(seatKey(id)));
  const [problem, setProblem] = useState("two-sum");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    try {
      const room = id ? { id } : await requestRoom("", getToken, { problem });
      sessionStorage.setItem(seatKey(room.id), "joined");
      if (id) setEntered(true);
      else navigate("/interview/" + room.id, { replace: true });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  if (entered) return <Room id={id} getToken={getToken} />;
  return (
    <>
      <Navbar />
      <main className="ti-home ti-lobby">
        <Link className="ti-back" to="/dashboard">
          <ArrowLeft size={16} /> Dashboard
        </Link>
        <section>
          <div className="ti-label">PAIR PROGRAMMING</div>
          <h1>{id ? "Join an interview" : "Start an interview"}</h1>
          <p>
            Work on one JavaScript solution together. You can chat and run examples with your camera and
            microphone off.
          </p>
          {!id && (
            <label>
              Choose a problem
              <select value={problem} onChange={(e) => setProblem(e.target.value)}>
                {Object.values(PROBLEMS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} · {p.difficulty}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="ti-hint">
            {getToken
              ? "Share the link with one signed-in partner. Audio and video connect directly between browsers."
              : "This site is private. Use a second tab in your signed-in browser to try both seats."}{" "}
            Code and chat disappear when the room closes, after two hours, or if the server restarts.
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="ti-primary" disabled={busy} onClick={start}>
            {busy ? "Connecting…" : id ? "Join room" : "Create room"}
            <ChevronRight size={18} />
          </button>
        </section>
      </main>
    </>
  );
}

function Room({ id, getToken }) {
  const [state, setState] = useState({ messages: [] });
  const [ended, setEnded] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showURL, setShowURL] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const close = connectRoom(
      id,
      getToken,
      (patch) => setState((s) => ({ ...s, ...patch })),
      (message) => setState((s) => ({ ...s, messages: [...s.messages.slice(-99), message] })),
      (reason) => {
        sessionStorage.removeItem(seatKey(id));
        setEnded(reason);
      },
    );
    return close;
  }, [id, getToken]);
  const { role, controls, paired, online } = state;
  if (ended || !controls)
    return (
      <>
        <Navbar />
        <main className="ti-home ti-lobby">
          <section>
            <div className="ti-label">PAIR PROGRAMMING</div>
            <h1>{ended ? "Room closed" : "Connecting…"}</h1>
            <p role="status">{ended || "Opening the shared workspace."}</p>
            <Link className="ti-primary" to="/dashboard">
              Back to dashboard
            </Link>
          </section>
        </main>
      </>
    );
  const host = role === "host";
  const invite = window.location.origin + "/interview/" + id;
  async function copy() {
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowURL(true);
    }
  }
  function leave() {
    if (!host) {
      navigate("/dashboard", { replace: true });
      return;
    }
    if (!confirm) {
      setConfirm(true);
      return;
    }
    controls.end();
  }
  return (
    <main className="ti-home ti-room">
      <header className="ti-room-bar">
        <div className="ti-room-brand">
          <span>
            <CodeXml size={22} />
          </span>
          <div>
            <strong>Interview room</strong>
            <small className={paired ? "connected" : ""}>
              {!online ? "Reconnecting…" : paired ? "2 of 2 connected" : "Waiting for partner"}
            </small>
          </div>
        </div>
        <div className="ti-room-buttons">
          {host && !paired && !confirm && (
            <button className="ti-secondary" onClick={copy}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copied" : "Copy link"}
            </button>
          )}
          {confirm && (
            <button className="ti-secondary" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          )}
          <button className="ti-danger" disabled={host && !online} onClick={leave}>
            <PhoneOff size={16} />
            {!host ? "Leave" : confirm ? "End for both" : "End room"}
          </button>
        </div>
      </header>
      {showURL && (
        <input aria-label="Invitation" readOnly value={invite} onFocus={(e) => e.target.select()} />
      )}
      <div className="ti-room-grid">
        <Workspace room={state} />
        <aside>
          <Call room={state} />
          {host && !paired && !getToken && (
            <a className="ti-preview" href={invite} target="_blank" rel="noopener noreferrer">
              Open guest tab <ExternalLink size={14} />
            </a>
          )}
          <Chat room={state} />
        </aside>
      </div>
    </main>
  );
}

function Workspace({ room }) {
  const { controls, online } = room;
  const problem = PROBLEMS[room.problem];
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const text = controls.doc.getText("code");
  useEffect(() => {
    const clear = () => setResult(null);
    text.observe(clear);
    return () => text.unobserve(clear);
  }, [text]);
  async function run() {
    const code = text.toString();
    setRunning(true);
    try {
      const response = await runCode("javascript", code);
      if (text.toString() === code)
        setResult({
          ...response,
          matched: response.success && checkExamples(problem.id, "javascript", response.output),
        });
    } catch {
      setResult({ error: "Runner unavailable. Please retry." });
    } finally {
      setRunning(false);
    }
  }
  return (
    <section className="ti-room-main">
      <div className="ti-prompt">
        <div className="ti-room-title">
          <h1>{problem.title}</h1>
          <span className="ti-level">{problem.difficulty}</span>
        </div>
        <p>{problem.description.text}</p>
        <details>
          <summary>Examples & constraints</summary>
          <div>
            {problem.examples.map(({ input, output }) => (
              <pre key={input}>
                {input} → {output}
              </pre>
            ))}
            {problem.constraints.map((c) => (
              <p key={c}>{c}</p>
            ))}
          </div>
        </details>
      </div>
      <div className="ti-controls">
        <span>
          <CodeXml size={17} /> Shared JavaScript
        </span>
        <button className="ti-primary" disabled={running} onClick={run}>
          <Play size={15} />
          {running ? "Running…" : "Run code"}
        </button>
      </div>
      <div className="ti-editor">
        <Suspense fallback={<p className="p-5">Opening editor…</p>}>
          <SharedEditor text={text} readOnly={!online} />
        </Suspense>
      </div>
      <OutputPanel result={result} expected={problem.expectedOutput.javascript} running={running} />
    </section>
  );
}

function Chat({ room }) {
  const [text, setText] = useState("");
  const list = useRef(null);
  const { messages, role, online, controls } = room;
  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);
  return (
    <section className="ti-chat">
      <h2>
        <MessageSquare size={17} /> Room chat
      </h2>
      <div ref={list} role="log">
        {!messages.length && <p>Share an approach or ask a question here.</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.role === role ? "mine" : ""}>
            <small>
              {m.role === role ? "You" : "Partner"} ·{" "}
              {new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </small>
            <p>{m.text}</p>
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (online && text.trim()) {
            controls.send(text);
            setText("");
          }
        }}
      >
        <input
          aria-label="Message"
          maxLength={1000}
          placeholder="Write a message…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button aria-label="Send message" disabled={!online || !text.trim()}>
          <Send size={17} />
        </button>
      </form>
    </section>
  );
}

function Feed({ stream, me, video, audio, label }) {
  const ref = useRef(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (element.srcObject !== stream) element.srcObject = stream || null;
    if (stream) {
      const play = () =>
        element
          .play()
          .then(() => setBlocked(false))
          .catch((e) => {
            if (e.name === "NotAllowedError") setBlocked(true);
          });
      stream.addEventListener("addtrack", play);
      if (stream.getTracks().length) play();
      return () => stream.removeEventListener("addtrack", play);
    }
  }, [stream, video, audio]);
  return (
    <div className={"ti-feed" + (me ? " self" : "")}>
      {!video && <UserRound size={28} />}
      <video
        ref={ref}
        muted={me}
        autoPlay
        playsInline
        aria-label={label}
        style={{ opacity: video ? 1 : 0 }}
      />
      <small>
        {audio ? <Mic size={13} /> : <MicOff size={13} />}
        {label}
      </small>
      {blocked && (
        <button onClick={() => ref.current.play().then(() => setBlocked(false))}>Play audio</button>
      )}
    </div>
  );
}

function Call({ room }) {
  const {
    paired,
    remote,
    audio,
    video,
    remoteVideo,
    remoteAudio,
    pending,
    mediaError,
    controls,
    connection,
  } = room;
  return (
    <section className="ti-call" aria-label="Audio and video">
      <div className="ti-feeds">
        <Feed stream={controls.local} me={true} video={video} audio={audio} label="You" />
        <Feed
          stream={remote}
          me={false}
          video={remoteVideo}
          audio={remoteAudio}
          label={paired ? "Partner" : "Waiting"}
        />
      </div>
      <div className="ti-media-actions">
        <button
          className="ti-secondary"
          aria-pressed={!!audio}
          disabled={pending}
          onClick={() => controls.toggle("audio")}
        >
          {audio ? <Mic size={17} /> : <MicOff size={17} />}
          {audio ? "Mute" : "Unmute"}
        </button>
        <button
          className="ti-secondary"
          aria-pressed={!!video}
          disabled={pending}
          onClick={() => controls.toggle("video")}
        >
          {video ? <Video size={17} /> : <VideoOff size={17} />}
          {video ? "Stop video" : "Start video"}
        </button>
      </div>
      {(mediaError || connection) && <p role="status">{mediaError || connection}</p>}
    </section>
  );
}
