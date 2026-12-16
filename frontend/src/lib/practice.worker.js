import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  shouldInterruptAfterDeadline,
} from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import wasmLocation from "@jitl/quickjs-wasmfile-release-sync/wasm?url";

// Run each submission in a fresh WASM JS runtime with no browser, network or Node bindings.
self.onmessage = async ({ data: code }) => {
  try {
    const engine = await newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmLocation }));
    const prelude = `
      const __lines = [];
      let __length = 0;
      const console = { log(...values) {
        const line = values.map(v => typeof v === "object" ? JSON.stringify(v) : String(v)).join(" ");
        __length += line.length + 1;
        if (__length > 32768) throw Error("Output exceeds 32 KB.");
        __lines.push(line);
      }};
    `;
    const text = engine.evalCode(prelude + "\n{\n" + code + "\n}\n__lines.join('\\n')", {
      memoryLimitBytes: 24 * 1024 * 1024,
      shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 1800),
      maxStackSizeBytes: 512 * 1024,
    });
    self.postMessage({ success: true, output: String(text ?? "").slice(0, 32768) });
  } catch (e) {
    const msg = String(e?.message || e || "JavaScript execution failed");
    self.postMessage({
      success: false,
      error: msg.includes("interrupted") ? "Time limit exceeded." : msg.slice(0, 2000),
    });
  }
};
