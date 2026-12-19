import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, LogIn, Plus, RotateCw } from "lucide-react";
import { requestRoom, seatKey } from "../lib/roomClient";
import { PROBLEMS } from "../data/problems";

export default function RoomAdmin() {
  const [rooms, setRooms] = useState(null);
  const [revision, setRevision] = useState(0);
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      requestRoom("/mine").then((data) => {
        if (!active) return;
        setRooms(data.rooms);
        setError("");
      }).catch((e) => { if (active) setError(e.message); });
    };
    refresh();
    const timer = setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [revision]);
  async function close(id) {
    setClosing(true);
    try {
      await requestRoom("/" + id + "/close");
      sessionStorage.removeItem(seatKey(id));
      setRooms((prev) => prev.filter((room) => room.id !== id));
      setRevision((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setConfirm(null);
      setClosing(false);
    }
  }
  async function copy(id) {
    try {
      await navigator.clipboard.writeText(location.origin + "/join/" + id);
      setCopied(id);
      setTimeout(() => setCopied(""), 2200);
    } catch {
      setError("Clipboard unavailable. Share the room code instead.");
    }
  }
  return (
    <section className="ti-admin" aria-label="Room administration">
      <div className="ti-admin-row">
        <div>
          <h2>Your rooms</h2>
          <p>{rooms?.length ? rooms.length + " of 4 rooms active" :
            "Host a coding interview or join another host as a guest."}</p>
        </div>
        <div className="ti-actions">
          <Link className="ti-primary" to="/interview"><Plus size={18} />Create room</Link>
          <a className="ti-secondary" href="/join"><LogIn size={17} />Join room</a>
        </div>
      </div>
      {error && <p role="alert">{error} <button onClick={() => setRevision((n) => n + 1)}>
        <RotateCw size={14} />Retry</button></p>}
      {rooms?.map(({ id, code, problem, connected }) => (
        <div className="ti-admin-row" key={id}>
          <div>
            <strong>{PROBLEMS[problem].title}</strong>
            <p><code>{code.slice(0, 5)}-{code.slice(5)}</code> · {connected ? "Guest connected" : "No guest online"}</p>
          </div>
          <div className="ti-actions">
            {confirm === id ? <>
              <button className="ti-secondary" disabled={closing} onClick={() => setConfirm(null)}>Cancel</button>
              <button className="ti-danger" disabled={closing} onClick={() => close(id)}>End for both</button>
            </> : <>
              <Link className="ti-secondary" to={"/interview/" + id}
                onClick={() => sessionStorage.setItem(seatKey(id), "joined")}>Open</Link>
              <button className="ti-secondary" onClick={() => copy(id)}>
                <Copy size={15} />{copied === id ? "Copied" : "Copy invite"}
              </button>
              <button className="ti-danger" onClick={() => setConfirm(id)}>End room</button>
            </>}
          </div>
        </div>
      ))}
    </section>
  );
}
