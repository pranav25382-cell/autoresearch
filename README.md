# AutoResearch 🔬

An agentic AI research assistant that autonomously searches the web, reads sources, and synthesizes comprehensive research reports.

## What it does

1. **Plans** — Breaks your query into focused sub-questions
2. **Searches** — Uses Tavily API to search the web (5–8 searches per query)
3. **Reads** — Fetches and reads the most relevant URLs
4. **Reflects** — Identifies gaps and does follow-up searches
5. **Reports** — Writes a structured report with inline citations

All streamed in real time so you watch the agent think.

## Stack

| Layer | Tech |
|-------|------|
| AI Brain | Claude claude-sonnet-4-20250514 (Anthropic) |
| Web Search | Tavily API |
| Backend | FastAPI + Python |
| Frontend | React + Vite |
| Deployment | Railway (backend) + Vercel (frontend) |

## Quick Start (Local)

### Prerequisites
- Python 3.12+
- Node.js 20+
- [Anthropic API key](https://console.anthropic.com)
- [Tavily API key](https://tavily.com) (free tier available)

### Backend
```bash
cd backend
pip install -r requirements.txt
export ANTHROPIC_API_KEY=your_key
export TAVILY_API_KEY=your_key
uvicorn main:app --reload
```

### Frontend
```bash
cd frontend
npm install
echo "VITE_BACKEND_URL=http://localhost:8000" > .env
npm run dev
```

Open http://localhost:5173

### Docker (full stack)
```bash
cp .env.example .env  # fill in your keys
docker compose up --build
```
Frontend: http://localhost:3000 | Backend: http://localhost:8000

## Deploy to Railway (Backend)

1. Push repo to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Set env vars: `ANTHROPIC_API_KEY`, `TAVILY_API_KEY`
4. Railway auto-detects `railway.json` and deploys

## Deploy Frontend to Vercel

1. Go to [vercel.com](https://vercel.com) → New Project → import repo
2. Set root directory to `frontend`
3. Add env var: `VITE_BACKEND_URL=https://your-railway-backend-url.railway.app`
4. Deploy

## Environment Variables

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | From console.anthropic.com |
| `TAVILY_API_KEY` | From tavily.com (free 1000 searches/month) |
| `VITE_BACKEND_URL` | Backend URL for frontend |

## API

```
POST /research
Body: { "query": "your research question" }
Returns: SSE stream of events

Event types:
- { type: "tool_call", tool: "web_search", input: {...} }
- { type: "tool_result", tool: "web_search", result: "..." }
- { type: "text", text: "..." }
- { type: "done" }
```
