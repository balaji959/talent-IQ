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

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        {key ? (
          <ClerkProvider publishableKey={key} afterSignOutUrl="/">
            <AccountApp />
          </ClerkProvider>
        ) : (
          <PracticeApp />
        )}
        <Toaster />
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);
