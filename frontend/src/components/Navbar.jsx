import { useContext } from "react";
import { UserButton } from "@clerk/clerk-react";
import { NavLink, Link } from "react-router-dom";
import { Terminal, LogOut, LayoutGrid, CodeXml } from "lucide-react";
import { PracticeContext } from "../lib/practice";

export default function Navbar() {
  const { getToken } = useContext(PracticeContext);
  return (
    <header className="ti-nav">
      <nav aria-label="Main">
        <Link className="ti-brand" to="/dashboard">
          <span>
            <Terminal size={22} strokeWidth={2.8} />
          </span>
          Talent IQ
        </Link>
        <div className="ti-menu">
          <NavLink to="/dashboard">
            <LayoutGrid size={16} />
            Dashboard
          </NavLink>
          <NavLink to="/problem">
            <CodeXml size={18} />
            Problems
          </NavLink>
        </div>
        {getToken ? (
          <UserButton />
        ) : (
          <form method="post" action="/sign-out" className="ti-account">
            <button aria-label="Sign out">
              <LogOut size={17} />
              <span>Sign out</span>
            </button>
          </form>
        )}
      </nav>
    </header>
  );
}
