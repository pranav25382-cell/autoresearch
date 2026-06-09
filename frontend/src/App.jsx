import { useState, useRef, useEffect } from "react";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8000";

const TOOL_ICONS = {
  web_search: "🔍",
  fetch_url: "📄",
};

function ToolCallBadge({ tool, input }) {
  const icon = TOOL_ICONS[tool] || "⚙️";
  const label = tool === "web_search" ? input?.query : input?.url;
  return (
    <div className="tool-badge">
      <span className="tool-icon">{icon}</span>
      <span className="tool-label">{tool === "web_search" ? "Searching" : "Reading"}</span>
      <span className="tool-query">{label}</span>
    </div>
  );
}

function parseMarkdown(text) {
  return text
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`)
    .replace(/\[(\d+)\]/g, '<sup class="cite">[$1]</sup>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/^(?!<[hul])(.+)$/gm, (m) => m ? `<p>${m}</p>` : m);
}

export default function App() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("idle"); // idle | running | done | error
  const [toolCalls, setToolCalls] = useState([]);
  const [report, setReport] = useState("");
  const [currentAction, setCurrentAction] = useState("");
  const reportRef = useRef("");
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [toolCalls, report]);

  async function runResearch() {
    if (!query.trim() || status === "running") return;
    setStatus("running");
    setToolCalls([]);
    setReport("");
    reportRef.current = "";
    setCurrentAction("Planning research strategy...");

    try {
      const resp = await fetch(`${BACKEND_URL}/research`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;
          const event = JSON.parse(raw);

          if (event.type === "text") {
            reportRef.current += event.text;
            setReport(reportRef.current);
            setCurrentAction("Writing report...");
          } else if (event.type === "tool_call") {
            setCurrentAction(
              event.tool === "web_search"
                ? `Searching: "${event.input?.query}"`
                : `Reading: ${event.input?.url}`
            );
            setToolCalls((prev) => [
              ...prev,
              { tool: event.tool, input: event.input },
            ]);
          } else if (event.type === "done") {
            setStatus("done");
            setCurrentAction("");
          }
        }
      }
      setStatus("done");
    } catch (e) {
      setStatus("error");
      setCurrentAction("Error: " + e.message);
    }
  }

  const exampleQueries = [
    "What are the latest breakthroughs in quantum computing in 2025?",
    "Compare transformer vs Mamba architectures for LLMs",
    "What is the current state of fusion energy research?",
  ];

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-mark">AR</span>
            <span className="logo-text">AutoResearch</span>
          </div>
          <p className="tagline">Agentic AI that searches, reads, and synthesizes the web for you</p>
        </div>
      </header>

      <main className="main">
        <section className="search-section">
          <div className="search-box">
            <textarea
              className="search-input"
              placeholder="Ask anything that needs deep research..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  runResearch();
                }
              }}
              rows={2}
              disabled={status === "running"}
            />
            <button
              className={`search-btn ${status === "running" ? "running" : ""}`}
              onClick={runResearch}
              disabled={status === "running" || !query.trim()}
            >
              {status === "running" ? (
                <span className="spinner" />
              ) : (
                "Research →"
              )}
            </button>
          </div>

          {status === "idle" && (
            <div className="examples">
              {exampleQueries.map((q) => (
                <button key={q} className="example-chip" onClick={() => setQuery(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
        </section>

        {status !== "idle" && (
          <section className="results" ref={scrollRef}>
            {/* Agent activity panel */}
            <div className="activity-panel">
              <div className="activity-header">
                <span className="activity-dot" data-running={status === "running"} />
                <span className="activity-title">
                  {status === "running" ? "Agent working" : status === "done" ? "Research complete" : "Error"}
                </span>
                {toolCalls.length > 0 && (
                  <span className="search-count">{toolCalls.length} actions</span>
                )}
              </div>

              {currentAction && (
                <div className="current-action">{currentAction}</div>
              )}

              {toolCalls.length > 0 && (
                <div className="tool-calls">
                  {toolCalls.map((tc, i) => (
                    <ToolCallBadge key={i} tool={tc.tool} input={tc.input} />
                  ))}
                </div>
              )}
            </div>

            {/* Report */}
            {report && (
              <div className="report">
                <div
                  className="report-body"
                  dangerouslySetInnerHTML={{ __html: parseMarkdown(report) }}
                />
              </div>
            )}
          </section>
        )}
      </main>

      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }

        body {
          background: #0a0a0f;
          color: #e2e2e8;
          font-family: 'Inter', 'SF Pro Text', system-ui, sans-serif;
          min-height: 100vh;
        }

        .app { min-height: 100vh; display: flex; flex-direction: column; }

        .header {
          border-bottom: 1px solid #1e1e2e;
          padding: 24px 0 20px;
          background: linear-gradient(180deg, #0d0d18 0%, #0a0a0f 100%);
        }

        .header-inner {
          max-width: 860px;
          margin: 0 auto;
          padding: 0 24px;
        }

        .logo {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 6px;
        }

        .logo-mark {
          background: linear-gradient(135deg, #6366f1, #a78bfa);
          color: white;
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.05em;
          padding: 4px 8px;
          border-radius: 6px;
        }

        .logo-text {
          font-size: 20px;
          font-weight: 600;
          letter-spacing: -0.02em;
          color: #f0f0f5;
        }

        .tagline {
          font-size: 13px;
          color: #6b6b80;
          margin-left: 46px;
        }

        .main {
          max-width: 860px;
          margin: 0 auto;
          padding: 32px 24px;
          width: 100%;
          flex: 1;
        }

        .search-box {
          display: flex;
          gap: 10px;
          align-items: flex-start;
        }

        .search-input {
          flex: 1;
          background: #12121e;
          border: 1px solid #2a2a3e;
          border-radius: 10px;
          padding: 14px 16px;
          color: #e2e2e8;
          font-size: 15px;
          font-family: inherit;
          resize: none;
          outline: none;
          line-height: 1.5;
          transition: border-color 0.15s;
        }

        .search-input:focus {
          border-color: #6366f1;
        }

        .search-input::placeholder { color: #44445a; }

        .search-btn {
          background: linear-gradient(135deg, #6366f1, #7c3aed);
          color: white;
          border: none;
          border-radius: 10px;
          padding: 14px 22px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.15s, transform 0.1s;
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: 110px;
          height: 52px;
        }

        .search-btn:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); }
        .search-btn:disabled { opacity: 0.5; cursor: not-allowed; }

        .spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        .examples {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 16px;
        }

        .example-chip {
          background: #12121e;
          border: 1px solid #2a2a3e;
          border-radius: 20px;
          padding: 6px 14px;
          color: #8888a8;
          font-size: 12px;
          cursor: pointer;
          transition: all 0.15s;
          font-family: inherit;
        }

        .example-chip:hover {
          border-color: #6366f1;
          color: #a5a5c8;
        }

        .results { margin-top: 28px; display: flex; flex-direction: column; gap: 16px; }

        .activity-panel {
          background: #0e0e1a;
          border: 1px solid #1e1e2e;
          border-radius: 12px;
          padding: 16px 20px;
        }

        .activity-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }

        .activity-dot {
          width: 8px; height: 8px;
          border-radius: 50%;
          background: #44445a;
          transition: background 0.3s;
        }

        .activity-dot[data-running="true"] {
          background: #22c55e;
          box-shadow: 0 0 8px #22c55e88;
          animation: pulse 1.2s ease-in-out infinite;
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }

        .activity-title {
          font-size: 13px;
          font-weight: 600;
          color: #a0a0c0;
        }

        .search-count {
          margin-left: auto;
          font-size: 11px;
          color: #55557a;
          background: #1a1a2e;
          padding: 2px 8px;
          border-radius: 10px;
        }

        .current-action {
          font-size: 12px;
          color: #6366f1;
          margin-bottom: 12px;
          font-style: italic;
        }

        .tool-calls {
          display: flex;
          flex-direction: column;
          gap: 4px;
          max-height: 180px;
          overflow-y: auto;
        }

        .tool-badge {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 5px 10px;
          background: #141420;
          border-radius: 6px;
          font-size: 12px;
        }

        .tool-icon { font-size: 13px; }

        .tool-label {
          color: #55557a;
          font-weight: 500;
          min-width: 60px;
        }

        .tool-query {
          color: #8888a8;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex: 1;
        }

        .report {
          background: #0e0e1a;
          border: 1px solid #1e1e2e;
          border-radius: 12px;
          padding: 28px 32px;
        }

        .report-body { line-height: 1.75; color: #c8c8e0; }

        .report-body h1 { font-size: 22px; font-weight: 700; color: #f0f0f5; margin: 0 0 16px; }
        .report-body h2 { font-size: 17px; font-weight: 600; color: #d0d0e8; margin: 24px 0 10px; border-bottom: 1px solid #1e1e2e; padding-bottom: 6px; }
        .report-body h3 { font-size: 14px; font-weight: 600; color: #b0b0d0; margin: 18px 0 8px; }
        .report-body p { margin: 10px 0; font-size: 14px; }
        .report-body ul { padding-left: 20px; margin: 8px 0; }
        .report-body li { margin: 5px 0; font-size: 14px; }
        .report-body strong { color: #e0e0f0; font-weight: 600; }

        sup.cite {
          color: #6366f1;
          font-size: 11px;
          cursor: default;
          font-weight: 600;
        }

        @media (max-width: 600px) {
          .report { padding: 18px; }
          .search-btn { min-width: 80px; padding: 14px 14px; font-size: 13px; }
        }
      `}</style>
    </div>
  );
}
