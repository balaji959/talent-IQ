import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClerkProvider } from "@clerk/clerk-react";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { AccountApp, PracticeApp } from "./App";
import "./index.css";
import "./practice.css";

const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const queryClient = new QueryClient();

const root = createRoot(document.getElementById("root"));
async function loadProfile() {
  const response = await fetch("/api/me", { cache: "no-store", signal: AbortSignal.timeout(12000) });
  if (response.status === 401) {
    location.replace("/");
    return null;
  }
  if (!response.ok) throw Error("Account unavailable");
  return response.json();
}

async function boot() {
  let profile;
  if (!key) {
    profile = await loadProfile();
    if (!profile) return;
    // A different tab may have signed out or switched the active account.
    const refresh = async () => {
      const current = await loadProfile().catch(() => null);
      if (current && profile.userId !== current.userId) location.reload();
    };
    window.addEventListener("pageshow", (event) => { if (event.persisted) refresh(); });
    window.addEventListener("focus", refresh);
  }
  root.render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        {key ? (
          <ClerkProvider publishableKey={key} afterSignOutUrl="/">
            <AccountApp />
          </ClerkProvider>
        ) : (
          <PracticeApp {...profile} />
        )}
        <Toaster />
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
  );
}

boot().catch(() => root.render(
  <main className="p-8" role="alert">
    Couldn’t load your account. <button className="link" onClick={() => location.reload()}>Retry</button>
  </main>,
));
