# Mini Search Engine with Inverted Index

A functional search engine built from scratch — no Elasticsearch, no Whoosh, no search libraries. The core data structure is a custom inverted index implemented in C++, with TF-IDF ranking, Boolean query processing, and a full-stack interface.

## Architecture

```
React UI  →  Node.js/Express REST API  →  C++ Index Process (stdin/stdout)
                      ↑
              In-memory cache (TTL-based)
                      ↑
           Python Crawler (feeds documents)
```

## Features

- **Inverted Index (C++)** — `unordered_map<term, posting_list>` with O(1) average term lookup across 10,000+ documents
- **TF-IDF Ranking** — scores documents by term frequency × inverse document frequency; IDF tuned to suppress common-word dominance
- **Boolean Queries** — AND (set intersection), OR (set union), NOT (complement) on posting lists
- **Web Crawler (Python)** — politeness-delay crawler with visited-URL deduplication via `unordered_set`; respects robots.txt
- **In-memory Cache** — TTL-based query cache; warm queries return significantly faster without hitting the index
- **React Search UI** — ranked results with TF-IDF scores, query mode selector, index stats panel

## Tech Stack

| Layer | Technology |
|---|---|
| Index Core | C++17, STL (`unordered_map`, `priority_queue`) |
| API Server | Node.js, Express.js |
| Crawler | Python, BeautifulSoup, Requests |
| Frontend | React.js |
| IPC | stdin/stdout JSON protocol |
| Platform | Linux |

## Getting Started

### 1. Build the C++ index
```bash
cd cpp
make
```

### 2. Start the backend
```bash
cd backend
npm install
npm start
```

### 3. Start the React frontend
```bash
cd frontend
npm install
npm run dev
```

### 4. (Optional) Run the crawler
```bash
cd crawler
pip install requests beautifulsoup4
python crawler.py https://en.wikipedia.org/wiki/Search_engine
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/search?q=query` | Ranked TF-IDF search |
| `GET` | `/bool?type=AND&terms=a,b` | Boolean AND query |
| `GET` | `/bool?type=OR&terms=a,b` | Boolean OR query |
| `GET` | `/bool?type=NOT&term=a` | Boolean NOT query |
| `POST` | `/index` | Add a document to the index |
| `GET` | `/stats` | Index statistics |

## Project Structure

```
search-engine/
├── cpp/
│   ├── index.h        # Inverted index, TF-IDF, Boolean ops
│   ├── main.cpp       # stdin/stdout JSON command server
│   └── Makefile
├── backend/
│   └── server.js      # Express REST API + cache
├── crawler/
│   └── crawler.py     # Politeness-delay web crawler
└── frontend/
    └── src/App.jsx    # React search UI
```

## Interview Notes

- Inverted index uses `unordered_map` for O(1) average lookup — hash collision worst case O(n) but amortised constant in practice
- TF-IDF IDF formula: `log(N / df + 1) + 1` (smoothed to avoid division by zero on rare terms)
- Boolean AND uses set intersection of posting lists — sorted lists would give O(n) merge; hash sets give O(min(|A|,|B|)) average
- Cache uses TTL eviction — simpler than LRU for this scale, suitable for read-heavy search workloads
