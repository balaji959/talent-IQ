import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowRight, Check, ListFilter, Video } from "lucide-react";
import Navbar from "../components/Navbar";
import RoomAdmin from "../components/RoomAdmin";
import { PracticeContext, readDraft } from "../lib/practice";
import { PROBLEMS } from "../data/problems";

const rows = Object.values(PROBLEMS);
export default function DashboardPage() {
  const { userId, displayName, getToken } = useContext(PracticeContext);
  const [level, setLevel] = useState("All");
  const items = rows.map((p) => ({ ...p, draft: readDraft(userId, p.id) }));
  const passed = items.filter((p) => p.draft?.passed).length;
  const next =
    items
      .filter((p) => !p.draft?.passed)
      .sort((a, b) => (b.draft?.updated || 0) - (a.draft?.updated || 0))[0] ?? items[0];
  const done = passed === items.length;
  const action = done ? "Review" : next.draft ? "Resume" : "Start";
  return (
    <>
      <Navbar />
      <main className="ti-home">
        <div className="ti-intro">
          <div>
            <div className="ti-label">{displayName ? <>ROOM ADMIN · <bdi>{displayName}</bdi></> : "INTERVIEW PREP"}</div>
            <h1>Practice dashboard</h1>
          </div>
          <div className="ti-progress">
            <span>
              <strong>
                {passed} / {rows.length}
              </strong>{" "}
              problems with matching output
            </span>
            <div>
              {items.map((item) => (
                <i key={item.id} className={item.draft?.passed ? "complete" : ""} />
              ))}
            </div>
          </div>
        </div>
        {!getToken && <RoomAdmin />}
        <section className="ti-focus" aria-label="Next practice problem">
          <div className="ti-teaser">
            <div className="ti-eyebrow">
              {done ? "All examples matched" : next.draft ? "Continue where you left off" : "Up next"}
              <span>/</span>
              {next.difficulty}
            </div>
            <h2>{next.title}</h2>
            <p>{next.description.text}</p>
            <div className="ti-actions">
              <Link className={getToken ? "ti-primary" : "ti-secondary"} to={"/problem/" + next.id}>
                {action} problem <ArrowRight size={18} />
              </Link>
              {getToken && <Link className="ti-secondary" to="/interview">
                <Video size={18} />
                Start interview
              </Link>}
            </div>
          </div>
          <svg viewBox="0 0 390 228" className="ti-art" aria-hidden="true" fill="none">
            <defs>
              <pattern id="dots" width="15" height="15" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="#80e2ba" opacity=".32" />
              </pattern>
              <linearGradient id="face" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#a0ffcb" />
                <stop offset="1" stopColor="#30c995" />
              </linearGradient>
              <g id="tile">
                <path
                  d="M-95 0v15q0 6 8 10l74 39q13 7 26 0l74-39q8-4 8-10V0"
                  fill="#154c40"
                  stroke="#47b992"
                />
                <path
                  d="M-87-9l74-39q13-7 26 0L87-9q16 9 0 18L13 48q-13 7-26 0L-87 9q-16-9 0-18Z"
                  fill="#163b34"
                  stroke="#6cd3ac"
                />
              </g>
            </defs>
            <rect width="390" height="228" fill="url(#dots)" />
            <path
              d="M1 183L363 0M76 226L389 67M11 51L338 228M123 6L390 148"
              stroke="#82eeb1"
              opacity=".24"
              strokeDasharray="4 6"
            />
            <g transform="translate(205 76)">
              <use href="#tile" y="66" />
              <use href="#tile" y="33" />
              <use href="#tile" />
              <path
                d="M-87-9l74-39q13-7 26 0L87-9q16 9 0 18L13 48q-13 7-26 0L-87 9q-16-9 0-18Z"
                fill="url(#face)"
              />
              <path
                d="M-18-11L-45 2l26 12m37-28L44-2 18 11M6-19L-6 19"
                stroke="#11382a"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            <g fill="#91fbbe">
              <circle cx="76" cy="87" r="4" />
              <circle cx="337" cy="42" r="4" />
              <circle cx="322" cy="192" r="4" />
            </g>
          </svg>
        </section>
        <section aria-label="Practice set">
          <div className="ti-list-head">
            <h2>Practice set</h2>
            <label>
              <ListFilter size={17} />
              <select aria-label="Difficulty" value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="All">All levels</option>
                <option>Easy</option>
                <option>Medium</option>
              </select>
            </label>
          </div>
          <div className="ti-list">
            {items.map((p, i) =>
              level !== "All" && p.difficulty !== level ? null : (
                <Link key={p.id} to={"/problem/" + p.id}>
                  <span className="ti-no">
                    {p.draft?.passed ? <Check size={19} /> : String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="ti-name">
                    {p.title}
                    <small>{p.category}</small>
                  </span>
                  <span className={"ti-level " + p.difficulty}>{p.difficulty}</span>
                  <span className="ti-status">
                    {p.draft?.passed ? "Matched" : p.draft ? "In progress" : "New"}
                  </span>
                  <ArrowUpRight size={18} />
                </Link>
              ),
            )}
          </div>
        </section>
        <p className="ti-caption">Drafts and results are saved in this browser.</p>
      </main>
    </>
  );
}
