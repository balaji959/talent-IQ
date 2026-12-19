import { lazy, Suspense } from "react";
import { useAuth } from "@clerk/clerk-react";
import { Routes, Route, Navigate, Link } from "react-router-dom";
import HomePage from "./pages/homepage";
import ProblemsPage from "./pages/problemsPage";
import ProblemPage from "./pages/problemPage";
import DashboardPage from "./pages/dashboardPage";
import { PracticeContext } from "./lib/practice";

const InterviewPage = lazy(() => import("./pages/interviewPage"));

export function AccountApp() {
  const { isSignedIn, isLoaded, userId, getToken } = useAuth();
  if (!isLoaded)
    return (
      <main className="p-8" role="status">
        Loading your account…
      </main>
    );
  if (!isSignedIn) return <HomePage />;
  return <PracticeApp key={userId} userId={userId} getToken={getToken} />;
}

export function PracticeApp({ userId = "local", displayName, getToken }) {
  return (
    <PracticeContext.Provider value={{ userId, displayName, getToken }}>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route
          path="/interview/:id?"
          element={
            <Suspense fallback={<p className="p-8">Opening interview…</p>}>
              <InterviewPage />
            </Suspense>
          }
        />
        <Route path="/problem" element={<ProblemsPage />} />
        <Route path="/problem/:id" element={<ProblemPage />} />
        <Route
          path="*"
          element={
            <main className="p-8">
              Page unavailable.{" "}
              <Link className="link" to="/dashboard">
                Go to dashboard
              </Link>
            </main>
          }
        />
      </Routes>
    </PracticeContext.Provider>
  );
}
