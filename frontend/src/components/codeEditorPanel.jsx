import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api.js";
import "monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js";
import "monaco-editor/esm/vs/basic-languages/python/python.contribution.js";
import "monaco-editor/esm/vs/basic-languages/java/java.contribution.js";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker.js?worker";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

export default function CodeEditorPanel({ language, code, onEdit, onMount, readOnly = false }) {
  return (
    <Editor
      language={language}
      value={code}
      onMount={onMount}
      onChange={onEdit ? (value) => onEdit(value ?? "") : undefined}
      theme="vs-dark"
      loading="Opening editor…"
      options={{
        ariaLabel: "Solution code",
        readOnly,
        fontSize: 14,
        lineHeight: 23,
        tabSize: 2,
        minimap: { enabled: false },
        automaticLayout: true,
        scrollBeyondLastLine: false,
        wordWrap: "on",
        padding: { top: 15 },
        lineNumbersMinChars: 3,
        fontFamily: "Consolas, monospace",
      }}
    />
  );
}
