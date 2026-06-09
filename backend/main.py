import os
import json
import asyncio
import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")
TAVILY_API_KEY = os.environ.get("TAVILY_API_KEY", "")

TOOLS = [
    {
        "name": "web_search",
        "description": "Search the web for current information on a topic. Use this to find facts, news, papers, and data.",
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "The search query"},
                "max_results": {"type": "integer", "description": "Max results to return (1-5)", "default": 3}
            },
            "required": ["query"]
        }
    },
    {
        "name": "fetch_url",
        "description": "Fetch and read the content of a specific URL to get detailed information.",
        "input_schema": {
            "type": "object",
            "properties": {
                "url": {"type": "string", "description": "The URL to fetch"}
            },
            "required": ["url"]
        }
    }
]

async def tavily_search(query: str, max_results: int = 3):
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            "https://api.tavily.com/search",
            json={"api_key": TAVILY_API_KEY, "query": query, "max_results": max_results, "include_raw_content": False},
            timeout=15
        )
        data = resp.json()
        results = data.get("results", [])
        return [{"title": r["title"], "url": r["url"], "content": r["content"]} for r in results]

async def fetch_url(url: str):
    async with httpx.AsyncClient(follow_redirects=True) as client:
        try:
            resp = await client.get(url, timeout=10, headers={"User-Agent": "Mozilla/5.0"})
            text = resp.text[:3000]
            return {"url": url, "content": text}
        except Exception as e:
            return {"url": url, "error": str(e)}

async def run_tool(name: str, inputs: dict):
    if name == "web_search":
        return await tavily_search(inputs["query"], inputs.get("max_results", 3))
    elif name == "fetch_url":
        return await fetch_url(inputs["url"])
    return {"error": "Unknown tool"}

SYSTEM_PROMPT = """You are AutoResearch, an elite AI research agent. When given a research query, you:

1. PLAN: Break the query into 3-5 focused sub-questions
2. SEARCH: Use web_search for each sub-question. Search multiple angles.
3. DEEP DIVE: Use fetch_url on the most promising sources for details
4. REFLECT: Identify gaps and do follow-up searches if needed
5. SYNTHESIZE: Write a comprehensive, well-structured research report

Format your final report with:
- Executive Summary (2-3 sentences)
- Key Findings (bullet points with citations)
- Detailed Analysis (sections per sub-topic)
- Sources (numbered list)

Be thorough. Use at least 5-8 searches. Cite sources inline like [1], [2] etc."""

class ResearchRequest(BaseModel):
    query: str

@app.post("/research")
async def research(req: ResearchRequest):
    async def generate():
        messages = [{"role": "user", "content": req.query}]
        tool_calls_log = []

        while True:
            async with httpx.AsyncClient() as client:
                resp = await client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": ANTHROPIC_API_KEY,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json"
                    },
                    json={
                        "model": "claude-sonnet-4-20250514",
                        "max_tokens": 4096,
                        "system": SYSTEM_PROMPT,
                        "tools": TOOLS,
                        "messages": messages
                    },
                    timeout=60
                )
                data = resp.json()

            stop_reason = data.get("stop_reason")
            content = data.get("content", [])

            # Stream text blocks
            for block in content:
                if block["type"] == "text":
                    yield f"data: {json.dumps({'type': 'text', 'text': block['text']})}\n\n"
                elif block["type"] == "tool_use":
                    tool_name = block["name"]
                    tool_input = block["input"]
                    yield f"data: {json.dumps({'type': 'tool_call', 'tool': tool_name, 'input': tool_input})}\n\n"

            if stop_reason == "end_turn":
                yield f"data: {json.dumps({'type': 'done'})}\n\n"
                break

            if stop_reason == "tool_use":
                # Execute all tool calls
                tool_results = []
                for block in content:
                    if block["type"] == "tool_use":
                        result = await run_tool(block["name"], block["input"])
                        tool_calls_log.append({"tool": block["name"], "result": result})
                        yield f"data: {json.dumps({'type': 'tool_result', 'tool': block['name'], 'result': str(result)[:500]})}\n\n"
                        tool_results.append({
                            "type": "tool_result",
                            "tool_use_id": block["id"],
                            "content": json.dumps(result)
                        })

                messages.append({"role": "assistant", "content": content})
                messages.append({"role": "user", "content": tool_results})
            else:
                yield f"data: {json.dumps({'type': 'done'})}\n\n"
                break

    return StreamingResponse(generate(), media_type="text/event-stream")

@app.get("/health")
def health():
    return {"status": "ok"}
