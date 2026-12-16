import { useContext, useEffect, useRef, useState, Suspense, lazy } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PanelGroup, Panel, PanelResizeHandle } from "react-resizable-panels";
import { Play, ChevronLeft } from "lucide-react";
import { LANGUAGE_CONFIG, PROBLEMS } from "../data/problems";
import Navbar from "../components/Navbar";
import ProblemDescription from "../components/problemDescription";
import OutputPanel from "../components/outputPanel";
import { runCode } from "../lib/runCode";
import { PracticeContext, checkExamples, readDraft, saveDraft } from "../lib/practice";

const CodeEditorPanel = lazy(() => import("../components/codeEditorPanel"));
export default function ProblemPage() {
  const { id } = useParams();
  if (!Object.hasOwn(PROBLEMS, id)) {
    return (
      <main className="p-8">
        Problem unavailable.{" "}
        <Link className="link" to="/problem">
          All problems
        </Link>
      </main>
    );
  }
  return <Workspace key={id} problem={PROBLEMS[id]} />;
}

function Workspace({ problem }) {
  const { userId, getToken } = useContext(PracticeContext);
  const navigate = useNavigate();
  const [draft, setDraft] = useState(
    () => readDraft(userId, problem.id) || { language: "javascript", drafts: {} },
  );
  const [saved, setSaved] = useState(true);
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const revision = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );
  const { language, drafts, matchedLanguages = [] } = draft;
  const code = drafts[language] ?? problem.starterCode[language];
  const remote = language !== "javascript";

  function changeSolution(value, matched = false) {
    const matches = matchedLanguages.filter((item) => item !== language);
    if (matched) matches.push(language);
    update({
      language,
      drafts: { ...drafts, [language]: value },
      matchedLanguages: matches,
      passed: matches.length > 0,
    });
  }

  function update(next) {
    revision.current++;
    setResult(null);
    setDraft(next);
    setSaved(saveDraft(userId, problem.id, next));
  }

  async function run() {
    const before = revision.current;
    setRunning(true);
    setResult(null);
    try {
      const response = await runCode(language, code, getToken);
      if (before !== revision.current) return;
      const matched = response.success && checkExamples(problem.id, language, response.output);
      changeSolution(code, matched);
      setResult({ ...response, matched });
    } catch {
      if (before === revision.current) setResult({ error: "Runner unavailable. Please try again." });
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="ti-work">
      <Navbar />
      <div className="ti-workbar">
        <Link to="/dashboard">
          <ChevronLeft size={16} />
          Dashboard
        </Link>
        <small role="status">
          {!saved
            ? "Storage unavailable · changes unsaved"
            : draft.updated || Object.keys(drafts).length
              ? "Saved in this browser"
              : "Starter code"}
        </small>
      </div>
      <main className="ti-columns">
        <PanelGroup direction="horizontal" className="ti-split">
          <Panel defaultSize={39} minSize={25} className="ti-question-panel">
            <section className="ti-question">
              <ProblemDescription
                problem={problem}
                currentProblemId={problem.id}
                onProblemChange={(id) => navigate("/problem/" + id)}
                allProblems={Object.values(PROBLEMS)}
              />
            </section>
          </Panel>
          <PanelResizeHandle className="ti-handle ti-across" />
          <Panel defaultSize={61} minSize={35} className="ti-code-panel">
            <section className="ti-code" aria-label="Code workspace">
              <div className="ti-controls">
                <select
                  aria-label="Language"
                  value={language}
                  onChange={(event) => update({ ...draft, language: event.target.value })}
                >
                  {Object.entries(LANGUAGE_CONFIG).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value.name}
                    </option>
                  ))}
                </select>
                <button
                  className="ti-primary"
                  disabled={running || (remote && !getToken)}
                  onClick={run}
                >
                  <Play size={15} />
                  {running ? "Running…" : "Run code"}
                </button>
              </div>
              {remote && (
                <p className="ti-remote">
                  {getToken
                    ? "Run code sends this solution to Judge0 for execution." +
                      (language === "java" ? " Use a class named Main." : "")
                    : "Run JavaScript here. Python and Java are available for editing only."}
                </p>
              )}
              <PanelGroup direction="vertical" className="ti-vertical">
                <Panel minSize={28} defaultSize={70}>
                  <div className="ti-editor">
                    <Suspense fallback={<p className="p-5">Opening editor…</p>}>
                      <CodeEditorPanel
                        key={language}
                        language={language}
                        code={code}
                        onEdit={(value) => changeSolution(value)}
                      />
                    </Suspense>
                  </div>
                </Panel>
                <PanelResizeHandle className="ti-handle ti-down" />
                <Panel minSize={16} defaultSize={30}>
                  <OutputPanel
                    result={result}
                    expected={problem.expectedOutput[language]}
                    running={running}
                  />
                </Panel>
              </PanelGroup>
            </section>
          </Panel>
        </PanelGroup>
      </main>
    </div>
  );
}
