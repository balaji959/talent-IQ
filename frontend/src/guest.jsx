import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import "./practice.css";
import { GuestLobby } from "./pages/interviewPage";

// Guests have a dedicated entry point with no dashboard or owner routes.
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <GuestLobby id={window.location.pathname.split("/")[2]} />
  </BrowserRouter>,
);
