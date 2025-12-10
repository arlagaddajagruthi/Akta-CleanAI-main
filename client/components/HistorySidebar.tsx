import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Trash2, Plus, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface HistoryItem {
  id: string;
  ts: string;
  productName: string | null;
  batchNumber: string | null;
  gaps: number;
  complianceReport: string;
  data: any;
}

interface DeviationCount {
  operator_error: number;
  document_error: number;
  system_error: number;
  documentation_gap: number;
}

interface HistorySidebarProps {
  items: HistoryItem[];
  onSelect: (item: HistoryItem) => void;
  onClear: () => void;
  onNewSession: () => void;
}

export default function HistorySidebar({ items, onSelect, onClear, onNewSession }: HistorySidebarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday";
    } else {
      return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    }
  };

  const countDeviations = (item: HistoryItem): DeviationCount => {
    const count: DeviationCount = {
      operator_error: 0,
      document_error: 0,
      system_error: 0,
      documentation_gap: 0,
    };

    if (item.data?.compliance?.deviations && Array.isArray(item.data.compliance.deviations)) {
      for (const dev of item.data.compliance.deviations) {
        if (dev.category && count.hasOwnProperty(dev.category)) {
          count[dev.category as keyof DeviationCount]++;
        }
      }
    }

    return count;
  };

  const getDisplayLabel = (item: HistoryItem) => {
    if (item.productName && item.batchNumber) {
      return `${item.productName} - ${item.batchNumber}`;
    } else if (item.productName) {
      return item.productName;
    } else if (item.batchNumber) {
      return `Batch ${item.batchNumber}`;
    }
    return `Analysis - ${formatDate(item.ts)}`;
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <div className={cn(
        "hidden md:flex fixed left-0 top-0 h-screen bg-background border-r border-border transition-all duration-300 ease-in-out flex-col z-40",
        isOpen ? "w-64" : "w-16"
      )}>
        {/* Header */}
        <div className="flex items-center justify-between p-3 border-b border-border h-16">
          {isOpen ? (
            <>
              <h2 className="font-semibold text-sm">History</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsOpen(false)}
                className="h-6 w-6 p-0 ml-2"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsOpen(true)}
              className="h-8 w-8 p-0 mx-auto"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* New Session Button */}
        {isOpen && (
          <div className="p-3 border-b border-border">
            <Button
              onClick={onNewSession}
              className="w-full"
              size="sm"
              variant="outline"
            >
              <Plus className="w-4 h-4 mr-2" />
              New Session
            </Button>
          </div>
        )}

        {/* History List */}
        {isOpen && (
          <div className="flex-1 overflow-y-auto">
            {items.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                No history yet. Start a new analysis.
              </div>
            ) : (
              <div className="space-y-2 p-3">
                {items.map((item) => {
                  const deviations = countDeviations(item);
                  const totalGaps = item.gaps || 0;
                  return (
                    <div key={item.id} className="group relative">
                      <button
                        onClick={() => onSelect(item)}
                        className="w-full text-left px-3 py-2.5 rounded-md text-sm hover:bg-accent transition-colors"
                      >
                        <p className="font-medium text-sm truncate">{getDisplayLabel(item)}</p>
                        <div className="mt-1.5 space-y-1">
                          <p className="text-xs text-muted-foreground">{formatDate(item.ts)}</p>
                          {totalGaps > 0 && (
                            <div className="text-xs space-y-0.5">
                              <p className="font-medium text-amber-600 dark:text-amber-400">{totalGaps} gap{totalGaps !== 1 ? 's' : ''} found</p>
                              <div className="flex flex-wrap gap-1">
                                {deviations.operator_error > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 text-xs">
                                    👤 {deviations.operator_error}
                                  </span>
                                )}
                                {deviations.document_error > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-xs">
                                    📄 {deviations.document_error}
                                  </span>
                                )}
                                {deviations.system_error > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs">
                                    ⚙️ {deviations.system_error}
                                  </span>
                                )}
                                {deviations.documentation_gap > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-yellow-100 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-300 text-xs">
                                    📝 {deviations.documentation_gap}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                          {totalGaps === 0 && (
                            <p className="text-xs text-green-600 dark:text-green-400 font-medium">✓ All compliant</p>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        {isOpen && (
          <div className="border-t border-border p-3">
            <Button
              onClick={onClear}
              variant="outline"
              size="sm"
              className="w-full text-destructive hover:text-destructive"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Clear All
            </Button>
          </div>
        )}
      </div>

      {/* Mobile Overlay Sidebar */}
      {isMobile && isOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 z-30 md:hidden"
            onClick={() => setIsOpen(false)}
          />
          <div className="fixed left-0 top-0 h-screen w-64 bg-background border-r border-border flex flex-col z-40 md:hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-3 border-b border-border h-16">
              <h2 className="font-semibold text-sm">History</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsOpen(false)}
                className="h-6 w-6 p-0 ml-2"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
            </div>

            {/* New Session Button */}
            <div className="p-3 border-b border-border">
              <Button
                onClick={() => {
                  onNewSession();
                  setIsOpen(false);
                }}
                className="w-full"
                size="sm"
                variant="outline"
              >
                <Plus className="w-4 h-4 mr-2" />
                New Session
              </Button>
            </div>

            {/* History List */}
            <div className="flex-1 overflow-y-auto">
              {items.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  No history yet. Start a new analysis.
                </div>
              ) : (
                <div className="space-y-2 p-3">
                  {items.map((item) => {
                    const deviations = countDeviations(item);
                    const totalGaps = item.gaps || 0;
                    return (
                      <div key={item.id} className="group relative">
                        <button
                          onClick={() => {
                            onSelect(item);
                            setIsOpen(false);
                          }}
                          className="w-full text-left px-3 py-2.5 rounded-md text-sm hover:bg-accent transition-colors"
                        >
                          <p className="font-medium text-sm truncate">{getDisplayLabel(item)}</p>
                          <div className="mt-1.5 space-y-1">
                            <p className="text-xs text-muted-foreground">{formatDate(item.ts)}</p>
                            {totalGaps > 0 && (
                              <div className="text-xs space-y-0.5">
                                <p className="font-medium text-amber-600 dark:text-amber-400">{totalGaps} gap{totalGaps !== 1 ? 's' : ''} found</p>
                                <div className="flex flex-wrap gap-1">
                                  {deviations.operator_error > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 text-xs">
                                      👤 {deviations.operator_error}
                                    </span>
                                  )}
                                  {deviations.document_error > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-xs">
                                      📄 {deviations.document_error}
                                    </span>
                                  )}
                                  {deviations.system_error > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs">
                                      ⚙️ {deviations.system_error}
                                    </span>
                                  )}
                                  {deviations.documentation_gap > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-yellow-100 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-300 text-xs">
                                      📝 {deviations.documentation_gap}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                            {totalGaps === 0 && (
                              <p className="text-xs text-green-600 dark:text-green-400 font-medium">✓ All compliant</p>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-border p-3">
              <Button
                onClick={onClear}
                variant="outline"
                size="sm"
                className="w-full text-destructive hover:text-destructive"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear All
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Mobile Toggle Button */}
      {isMobile && !isOpen && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 left-6 h-10 w-10 p-0 z-40 md:hidden rounded-full shadow-lg bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Menu className="w-5 h-5" />
        </Button>
      )}
    </>
  );
}
