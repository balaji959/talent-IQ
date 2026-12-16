function localRun(code) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./practice.worker.js", import.meta.url), { type: "module" });
    const finish = (result) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ success: false, error: "Time limit exceeded." }), 6500);
    worker.onmessage = (e) => finish(e.data);
    worker.onerror = () =>
      finish({ success: false, error: "Could not start the JavaScript runner. Reload and try again." });
    worker.postMessage(code);
  });
}

export async function runCode(language, code, getToken) {
  if (!code.trim()) return { success: false, error: "Write some code first." };
  if (language === "javascript") return localRun(code);
  if (!getToken) return { success: false, error: "Remote execution requires sign-in." };
  const token = await getToken();
  if (!token) return { success: false, error: "Sign in again to run code." };
  const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
  const response = await fetch(base + "/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ language, code }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok) return { success: false, error: data.error || "Execution unavailable." };
  return data;
}
