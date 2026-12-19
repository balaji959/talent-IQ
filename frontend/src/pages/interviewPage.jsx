import { lazy, Suspense, useContext, useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Clock3,
  CloudCheck,
  CloudUpload,
  RotateCw,
  Wifi,
  WifiOff,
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
  UserPlus,
  Terminal,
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
            As host, you manage this room. Invite one person and approve their request to start collaborating.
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
            Share the room code or invite link and admit one guest by name. Keep your sign-in details private.{" "}
            Rooms last two hours. You can restore up to 30 minutes of lost connection time.
            Shared code and chat disappear when the room closes or the server restarts.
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

function GuestCard({ children }) {
  return (
    <main className="ti-home ti-lobby ti-guest">
      <section>
        <div className="ti-guest-brand"><span><Terminal size={22} /></span> Talent IQ</div>
        {children}
      </section>
    </main>
  );
}

export function GuestLobby({ id }) {
  const key = "talentiq:guest:" + id;
  const [name, setName] = useState(() => sessionStorage.getItem(key) || "");
  const [joining, setJoining] = useState(Boolean(name));
  const [notice, setNotice] = useState("");
  function leave(reason) {
    sessionStorage.removeItem(key);
    setJoining(false);
    setNotice(reason);
  }
  if (joining) return <Room id={id} guestName={name} onLeave={leave} />;
  return (
    <GuestCard>
      <div className="ti-label">GUEST INVITATION</div>
      <h1>Join an interview</h1>
      <p>Enter your name so the host can let you in.</p>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        sessionStorage.setItem(key, name.trim());
        setName(name.trim());
        setJoining(true);
      }}>
        <label>Your name
          <input autoComplete="name" required maxLength={48} placeholder="Full name"
            value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="ti-hint">Your camera and microphone start off. Audio and video connect directly between browsers.</div>
        {notice && <p role="status">{notice}</p>}
        <button type="submit" className="ti-primary" disabled={!name.trim()}>
          Join interview <ChevronRight size={18} />
        </button>
      </form>
    </GuestCard>
  );
}

function Room({ id, getToken, guestName, onLeave }) {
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
        if (guestName) sessionStorage.removeItem("talentiq:guest:" + id);
        setEnded(reason);
      },
      guestName,
    );
    return close;
  }, [id, getToken, guestName]);
  const { role, controls, paired, online } = state;
  if (guestName && (ended || !controls)) {
    const closed = ended && /ended|expired|invalid/i.test(ended);
    return (
      <GuestCard>
        <div className="ti-label">{ended ? "GUEST INVITATION" : "WAITING ROOM"}</div>
        <h1>{closed ? "Interview closed" : ended ? "Unable to join" :
          state.waiting ? "Waiting for approval" : "Connecting…"}</h1>
        <p role="status">{ended || (state.waiting
          ? <>The host can see your request as <strong>{guestName}</strong>. Keep this tab open.</>
          : state.reconnecting ? "Retrying the connection. Please keep this tab open." : "Sending your request to the host.")}</p>
        {closed ? <p>You can close this tab.</p> : (
          <button className="ti-secondary" onClick={() => onLeave("")}>
            {ended ? "Back to invitation" : "Cancel request"}
          </button>
        )}
      </GuestCard>
    );
  }
  if (ended || !controls)
    return (
      <>
        <Navbar />
        <main className="ti-home ti-lobby">
          <section>
            <div className="ti-label">PAIR PROGRAMMING</div>
            <h1>{ended ? "Room closed" : "Connecting…"}</h1>
            <p role="status">{ended || (state.reconnecting ? "Retrying the connection. Keep this tab open." : "Opening the shared workspace.")}</p>
            <Link className="ti-primary" to="/dashboard">
              Back to dashboard
            </Link>
          </section>
        </main>
      </>
    );
  const host = role === "host";
  const invite = window.location.origin + "/join/" + id;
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
      if (onLeave) onLeave("You left the interview. You can rejoin from this tab.");
      else navigate("/dashboard", { replace: true });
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
              {!online ? "Reconnecting…" : paired ? "2 of 2 connected" :
                state.guestName ? "Waiting for partner to reconnect" : "Waiting for partner"}
            </small>
          </div>
        </div>
        <RoomVitals room={state} />
        <div className="ti-room-buttons">
          {host && !confirm && !state.guestName && state.code && (
            <span className="ti-share-code">Room code <strong>{state.code.slice(0,5)}-{state.code.slice(5)}</strong></span>
          )}
          {host && !state.guestName && !confirm && (
            <button className="ti-secondary" onClick={copy}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copied" : "Copy invite link"}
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
      <RecoveryNotice room={state} />
      {host && state.requests?.length > 0 && (
        <section className="ti-admit" aria-label="Waiting room" aria-live="polite">
          {state.requests.map((request) => (
            <div key={request.id}>
              <UserPlus size={20} />
              <p><strong><bdi>{request.name}</bdi></strong> wants to join</p>
              <div>
                <button className="ti-secondary" onClick={() => controls.decide(request.id, false)}>Decline</button>
                <button className="ti-primary" onClick={() => controls.decide(request.id, true)}>Admit</button>
              </div>
            </div>
          ))}
        </section>
      )}
      {showURL && !state.guestName && (
        <input aria-label="Invitation" readOnly value={invite} onFocus={(e) => e.target.select()} />
      )}
      <div className="ti-room-grid">
        <Workspace room={state} />
        <aside>
          <Call room={state} />
          {host && !state.guestName && !getToken && (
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

function duration(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const pad = (value) => String(value).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  return (minutes >= 60 ? Math.floor(minutes / 60) + ":" + pad(minutes % 60) : minutes)
    + ":" + pad(seconds % 60);
}

function RoomVitals({ room }) {
  const { clock, latency, online } = room;
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const quality = !online ? "Offline" : latency == null ? "Checking" :
    latency < 150 ? "Good" : latency < 400 ? "Fair" : "Slow";
  return (
    <div className="ti-vitals">
      <span className={quality === "Good" ? "ti-good" : "ti-warn"} title="Round trip to the room server">
        {online ? <Wifi size={15} /> : <WifiOff size={15} />}
        {quality}{online && latency != null && " · " + latency + " ms"}
      </span>
      <span role="timer" aria-label="Room time remaining">
        <Clock3 size={15} /> {duration(clock.until - now)} left
      </span>
    </div>
  );
}

function RecoveryNotice({ room }) {
  const { online, saved, unsent, role, paired, clock, controls, warning, reloadUnavailable } = room;
  if (!online || warning || !saved) {
    const message = !saved ? "Edits are in memory only. Copy your code before refreshing." :
      warning || (reloadUnavailable ? "Keep editing in this tab. Reconnect before refreshing." :
        unsent ? "Edits saved in this tab. They’ll sync when you reconnect." :
        "You can keep coding. Chat and calls will resume when connected.");
    return (
      <div className="ti-recovery ti-offline" role="status">
        <WifiOff size={18} />
        <p><strong>{online ? "Check your draft" : "Connection lost"}</strong> {message}</p>
        {!online && <button className="ti-secondary" onClick={controls.retry}>
          <RotateCw size={14} /> Retry now
        </button>}
      </div>
    );
  }
  if (!clock.available && !clock.credited) return null;
  const canRestore = role === "host" && paired && clock.available > 0;
  return (
    <div className="ti-recovery" role="status">
      <Clock3 size={17} />
      <p>
        {clock.credited > 0 && <strong>{duration(clock.credited)} restored</strong>}
        {clock.available > 0 && <>
          {duration(clock.available)} of connection time lost.{" "}
          {canRestore ? "Add it to the interview?" : paired ? "The host can restore it." : "Both people must reconnect first."}
        </>}
        {!clock.available && "The room timer includes the extra time."}
      </p>
      {canRestore && <button className="ti-primary" onClick={() =>
        controls.restoreTime(clock.credited + clock.available)}>Restore {duration(clock.available)}</button>}
    </div>
  );
}

function Workspace({ room }) {
  const { controls, online, unsent, saved } = room;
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
        <small className={"ti-sync " + (!online || unsent ? "ti-warn" : "ti-good")}>
          {unsent || !online ? <CloudUpload size={15} /> : <CloudCheck size={15} />}
          {!saved ? "In memory" : !online ? (unsent ? "Saved in tab" : "Offline") : unsent ? "Syncing…" : "Synced"}
        </small>
        <button className="ti-primary" disabled={running} onClick={run}>
          <Play size={15} />
          {running ? "Running…" : "Run code"}
        </button>
      </div>
      <div className="ti-editor">
        <Suspense fallback={<p className="p-5">Opening editor…</p>}>
          <SharedEditor text={text} />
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
              {m.role === role ? "You" : role === "host" ? room.guestName : "Host"} ·{" "}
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
          placeholder={online ? "Write a message…" : "Chat is offline"}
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
          label={paired ? (room.role === "host" ? room.guestName : "Host") : "Waiting"}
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
      {room.callFailed && <button className="ti-secondary ti-retry-call" onClick={controls.retryCall}>
        <RotateCw size={14} /> Retry call
      </button>}
    </section>
  );
}
