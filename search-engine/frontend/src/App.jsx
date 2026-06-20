import { useState, useCallback } from "react";

const API = "http://localhost:5000";

function useSearch() {
  const [results, setResults]   = useState([]);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [stats, setStats]       = useState(null);
  const [cached, setCached]     = useState(false);
  const [timeTaken, setTimeTaken] = useState(null);

  const search = useCallback(async (query, mode = "ranked") => {
    if (!query.trim()) return;
    setLoading(true); setError(""); setResults([]);
    const t0 = performance.now();

    try {
      let url;
      if (mode === "AND" || mode === "OR") {
        const terms = query.trim().split(/\s+/).join(",");
        url = `${API}/bool?type=${mode}&terms=${encodeURIComponent(terms)}`;
      } else if (mode === "NOT") {
        url = `${API}/bool?type=NOT&term=${encodeURIComponent(query.trim())}`;
      } else {
        url = `${API}/search?q=${encodeURIComponent(query)}`;
      }

      const res  = await fetch(url);
      const data = await res.json();
      const t1   = performance.now();

      setTimeTaken(((t1 - t0) / 1000).toFixed(3));
      setCached(data.cached || false);

      if (data.results) setResults(data.results);
      else if (data.doc_ids) setResults(data.doc_ids.map(id => ({ doc_id: id, title: `Doc #${id}`, url: "", snippet: "" })));
      else setResults([]);
    } catch (e) {
      setError("Could not connect to search backend. Is the server running?");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res  = await fetch(`${API}/stats`);
      const data = await res.json();
      setStats(data);
    } catch {}
  }, []);

  return { results, loading, error, stats, cached, timeTaken, search, fetchStats };
}

export default function App() {
  const [query, setQuery]   = useState("");
  const [mode, setMode]     = useState("ranked");
  const { results, loading, error, stats, cached, timeTaken, search, fetchStats } = useSearch();

  const handleSearch = (e) => {
    e.preventDefault();
    search(query, mode);
    fetchStats();
  };

  return (
    <div style={{ fontFamily: "Arial, sans-serif", maxWidth: 800, margin: "0 auto", padding: "20px" }}>

      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <h1 style={{ fontSize: 36, color: "#1a6b3a", marginBottom: 4 }}>
          🔍 MiniSearch
        </h1>
        <p style={{ color: "#555", fontSize: 14 }}>
          Inverted Index · TF-IDF Ranking · Boolean Queries · Built from Scratch
        </p>
      </div>

      {/* Search bar */}
      <form onSubmit={handleSearch}>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search anything..."
            style={{
              flex: 1, padding: "12px 16px", fontSize: 16,
              border: "2px solid #1a6b3a", borderRadius: 8, outline: "none"
            }}
          />
          <button
            type="submit"
            style={{
              padding: "12px 24px", background: "#1a6b3a", color: "#fff",
              border: "none", borderRadius: 8, fontSize: 16, cursor: "pointer"
            }}
          >
            {loading ? "..." : "Search"}
          </button>
        </div>

        {/* Mode selector */}
        <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
          {["ranked", "AND", "OR", "NOT"].map(m => (
            <label key={m} style={{ cursor: "pointer", fontSize: 14, color: mode === m ? "#1a6b3a" : "#555" }}>
              <input
                type="radio" name="mode" value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
                style={{ marginRight: 4 }}
              />
              {m === "ranked" ? "Ranked (TF-IDF)" : `Boolean ${m}`}
            </label>
          ))}
        </div>
      </form>

      {/* Stats bar */}
      {stats && (
        <div style={{ fontSize: 13, color: "#888", marginBottom: 12 }}>
          Index: <b>{stats.total_docs}</b> docs · <b>{stats.unique_terms}</b> unique terms
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ background: "#fff3f3", border: "1px solid #f00", padding: 12, borderRadius: 8, color: "#c00", marginBottom: 16 }}>
          {error}
        </div>
      )}

      {/* Results meta */}
      {results.length > 0 && (
        <div style={{ fontSize: 13, color: "#888", marginBottom: 16 }}>
          {results.length} result{results.length !== 1 ? "s" : ""} in {timeTaken}s
          {cached && <span style={{ marginLeft: 8, background: "#e8f5e9", color: "#1a6b3a", padding: "2px 8px", borderRadius: 10, fontSize: 12 }}>⚡ Cached</span>}
        </div>
      )}

      {/* Results list */}
      {results.map((r, i) => (
        <div key={i} style={{ marginBottom: 24, borderBottom: "1px solid #eee", paddingBottom: 16 }}>
          <div style={{ fontSize: 12, color: "#188038", marginBottom: 2 }}>{r.url}</div>
          <a
            href={r.url || "#"}
            target="_blank"
            rel="noreferrer"
            style={{ fontSize: 18, color: "#1a0dab", textDecoration: "none", fontWeight: "bold" }}
          >
            {r.title || `Document #${r.doc_id}`}
          </a>
          {r.score != null && (
            <span style={{ fontSize: 12, color: "#aaa", marginLeft: 8 }}>
              score: {Number(r.score).toFixed(4)}
            </span>
          )}
          {r.snippet && (
            <p style={{ color: "#333", fontSize: 14, margin: "6px 0 0", lineHeight: 1.5 }}>
              {r.snippet}
            </p>
          )}
        </div>
      ))}

      {!loading && results.length === 0 && query && (
        <div style={{ textAlign: "center", color: "#aaa", marginTop: 40, fontSize: 16 }}>
          No results found for "<b>{query}</b>"
        </div>
      )}
    </div>
  );
}
