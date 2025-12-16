import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import HistorySidebar from "@/components/HistorySidebar";

const navItems = [{ to: "/process", label: "Process" }];

interface HistoryItem {
  id: string;
  ts: string;
  productName: string | null;
  batchNumber: string | null;
  gaps: number;
  complianceReport: string;
  data: any;
}

interface OutletContextValue {
  selectedHistory: HistoryItem | null;
  setHistory: (history: HistoryItem[]) => void;
  onNewSession: () => void;
  triggerProcessReset: () => void;
}

export default function Layout() {
  const location = useLocation();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [selectedHistory, setSelectedHistory] =
    useState<HistoryItem | null>(null);
  const [resetTrigger, setResetTrigger] = useState<number>(0);

  /* ------------------------------------------------------------------------ */
  /*  Load history                                                            */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    try {
      const raw = localStorage.getItem("akta_history");
      if (raw) setHistory(JSON.parse(raw));
    } catch {}
  }, []);

  /* ------------------------------------------------------------------------ */
  /*  Handlers                                                                */
  /* ------------------------------------------------------------------------ */

  const handleSelectHistory = (item: HistoryItem) => {
    setSelectedHistory(item);
  };

  const handleClearHistory = () => {
    setHistory([]);
    localStorage.removeItem("akta_history");
    setSelectedHistory(null);
  };

  const handleNewSession = () => {
    setSelectedHistory(null);
    setResetTrigger((prev) => prev + 1);
  };

  const contextValue: OutletContextValue = {
    selectedHistory,
    setHistory,
    onNewSession: handleNewSession,
    triggerProcessReset: handleNewSession,
  };

  /* ------------------------------------------------------------------------ */
  /*  Render                                                                  */
  /* ------------------------------------------------------------------------ */

  return (
    <div className="min-h-screen bg-[radial-gradient(80rem_40rem_at_50%_-10%,hsl(var(--accent)/0.4),transparent),linear-gradient(to_bottom_right,hsl(var(--background)),hsl(var(--muted)))]">
      {/* Sidebar */}
      <HistorySidebar
        items={history}
        onSelect={handleSelectHistory}
        onClear={handleClearHistory}
        onNewSession={handleNewSession}
      />

      {/* Main content wrapper */}
      <div className="transition-all duration-300 md:ml-64">
        {/* Header */}
        <header className="sticky top-0 z-40 backdrop-blur supports-[backdrop-filter]:bg-background/70 border-b">
          <div className="mx-auto max-w-7xl px-6 flex h-16 items-center gap-6">
            <Link to="/" className="flex items-center gap-2">
              <div className="size-8 rounded-md bg-primary/10 ring-1 ring-primary/30 grid place-items-center">
                <svg
                  viewBox="0 0 24 24"
                  className="size-5 text-primary"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path d="M4 16c4-8 12-8 16 0" />
                  <path d="M4 12c4-6 12-6 16 0" />
                  <path d="M4 8c4-4 12-4 16 0" />
                </svg>
              </div>
              <span className="font-extrabold tracking-tight text-xl">
                AKTA CleanAI
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  className={({ isActive }) =>
                    cn(
                      "px-3 py-2 rounded-md text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors",
                      isActive && "bg-primary/10 text-primary",
                    )
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-2">
              {/* reserved for future actions */}
            </div>
          </div>
        </header>

        {/* Page content (FIXED WIDTH + CENTERED) */}
        <main className="mx-auto max-w-5xl px-6 py-12">
          <Outlet context={{ ...contextValue, resetTrigger }} />
        </main>

        {/* Footer */}
        <footer className="border-t">
          <div className="mx-auto max-w-7xl px-6 py-8 text-sm text-muted-foreground flex items-center justify-between">
            <p>© {new Date().getFullYear()} AKTA CleanAI</p>
            <p className="hidden sm:block">
              Automated AKTA cleaning report → batch record pipeline
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
