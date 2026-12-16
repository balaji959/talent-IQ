import { MonacoBinding } from "y-monaco";
import CodeEditorPanel from "./codeEditorPanel";

export default function SharedEditor({ text, readOnly }) {
  return (
    <CodeEditorPanel
      language="javascript"
      readOnly={readOnly}
      onMount={(editor) => {
        // MonacoBinding releases its observers when the model is disposed.
        new MonacoBinding(text, editor.getModel(), new Set([editor]));
      }}
    />
  );
}
