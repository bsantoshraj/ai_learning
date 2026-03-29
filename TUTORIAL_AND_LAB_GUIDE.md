# AI Development Tutorial & Lab Guide

A hands-on, progressive tutorial that takes you from your first LLM API call to building a full agentic workflow with human-in-the-loop approval. Each lab builds on concepts from the previous one.

---

## Prerequisites

- Node.js 18+ installed
- API keys configured in `/ai_learning/.env`:
  - **OPENAI_API_KEY** (required for Labs 1-5)
  - **GOOGLE_API_KEY** (optional, alternative provider)
  - **GROQ_API_KEY** (optional, alternative provider)
  - **TAVILY_API_KEY** (required for Labs 3-4, get one at https://app.tavily.com)
- All dependencies installed (`npm install` in each project folder)

### Setting PROVIDER

Each project reads `PROVIDER` from the environment. Set it to whichever provider you have a working key for:
- `openai` - uses `gpt-4o-mini`
- `gemini` - uses `gemini-2.0-flash-lite`
- `groq` - uses `llama-3.1-8b-instant`

---

## Lab 1: Hello Agent - Your First LLM API Call

**Folder:** `hello_agent_complete/`
**Concepts:** REST APIs, HTTP requests, multi-provider abstraction, environment variables

### What You'll Learn

This is the simplest possible LLM integration. No frameworks, no libraries -- just raw HTTP `fetch()` calls to LLM provider APIs. You'll understand what happens under the hood before any framework abstracts it away.

### Key Files to Study

| File | Purpose |
|------|---------|
| `src/index.ts` | Entry point -- loads env, calls the provider, prints result |
| `src/provider.ts` | Three functions that each call a different LLM API |
| `src/env.ts` | Loads `.env` file using dotenv |

### Architecture Diagram

```mermaid
graph LR
    A[Your Code<br/>index.ts] --> B{PROVIDER env var}
    B -->|openai| C[OpenAI API<br/>gpt-4o-mini]
    B -->|gemini| D[Gemini API<br/>gemini-2.0-flash-lite]
    B -->|groq| E[Groq API<br/>llama-3.1-8b-instant]
    C --> F[JSON Response]
    D --> F
    E --> F
    F --> G[Print to Console]

    style A fill:#e1f5fe
    style C fill:#fff3e0
    style D fill:#e8f5e9
    style E fill:#fce4ec
    style F fill:#f3e5f5
```

### How LLM API Calls Work

```mermaid
sequenceDiagram
    participant App as Your App
    participant API as LLM Provider API

    App->>API: POST /chat/completions
    Note right of App: Headers: Authorization Bearer KEY<br/>Body: {model, messages, temperature}
    API-->>API: Process prompt through model
    API-->>App: JSON Response
    Note left of API: {choices: [{message: {content: "Hello!"}}]}
```

### How It Works

Each LLM provider has a slightly different API format:

**OpenAI / Groq** (same format -- Groq is OpenAI-compatible):
```
POST https://api.openai.com/v1/chat/completions
Headers: Authorization: Bearer <key>
Body: { model: "gpt-4o-mini", messages: [{role: "user", content: "..."}] }
```

**Gemini** (different format):
```
POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent?key=<key>
Body: { contents: [{ parts: [{ text: "..." }] }] }
```

Notice how Groq uses the exact same format as OpenAI. Many LLM providers adopt the "OpenAI-compatible" API format so tools built for OpenAI work with them too.

### Run It

```bash
cd hello_agent_complete
PROVIDER=openai npx tsx src/index.ts
```

Expected output:
```json
{
  "ok": true,
  "provider": "openai",
  "model": "gpt-4o-mini",
  "message": "Hello! How can I assist you today?"
}
```

### Exercises

1. **Switch providers**: Run with `PROVIDER=gemini` and `PROVIDER=groq`. Compare the responses.
2. **Change the prompt**: In `provider.ts`, change `"Say a short hello"` to `"Tell me a fun fact about TypeScript"` and re-run.
3. **Add temperature**: In the OpenAI request body, change `temperature: 0` to `temperature: 1.0` and run it 3 times. Notice how responses vary.
4. **Auto-detection**: Remove the `PROVIDER` env var entirely and run. Read the `selectAndHello()` function to understand the fallback logic.
5. **Error handling**: Temporarily set `OPENAI_API_KEY=fake-key` and run. Observe the error format.

### Key Takeaways

- LLMs are just REST APIs -- you send a prompt, you get text back
- Different providers have different API shapes but the concept is the same
- `temperature` controls randomness (0 = deterministic, 1 = creative)
- Environment variables keep secrets out of code

---

## Lab 2: Structured Output - Getting JSON Instead of Free Text

**Folder:** `json_structured_output_complete/`
**Concepts:** LangChain, Zod schemas, structured output, client-server architecture

### What You'll Learn

In Lab 1, the LLM returned free-form text. But real applications need predictable, structured data. This lab shows how to force an LLM to return valid JSON that matches a schema you define.

### Key Files to Study

| File | Purpose |
|------|---------|
| `backend/src/schema.ts` | Zod schema defining the expected output shape |
| `backend/src/lc-model.ts` | Creates a LangChain model wrapper with provider selection |
| `backend/src/ask-core.ts` | Uses `model.withStructuredOutput()` to enforce JSON |
| `backend/src/server.ts` | Express server exposing the `/ask` endpoint |

### Architecture Diagram

```mermaid
graph TB
    subgraph Client ["Client (Browser / curl)"]
        A[POST /ask<br/>query: 'What is ML?']
    end

    subgraph Server ["Express Server (port 5000)"]
        B[server.ts<br/>Route Handler]
        C[lc-model.ts<br/>Provider Selection]
        D[ask-core.ts<br/>Structured Output]
        E[schema.ts<br/>Zod Schema]
    end

    subgraph LLM ["LLM Provider"]
        F[OpenAI / Gemini / Groq]
    end

    A -->|HTTP POST| B
    B --> D
    D --> C
    D --> E
    C --> F
    F -->|Validated JSON| D
    D -->|{summary, confidence}| B
    B -->|JSON Response| A

    style A fill:#e1f5fe
    style E fill:#fff9c4
    style F fill:#fff3e0
```

### How Structured Output Works

```mermaid
graph LR
    A["Free text prompt:<br/>'Summarize ML for a beginner'"] --> B[LangChain<br/>withStructuredOutput]
    B --> C["Zod Schema:<br/>{summary: string,<br/>confidence: number}"]
    C --> D[LLM receives schema<br/>+ prompt together]
    D --> E["Validated output:<br/>{summary: '...', confidence: 0.92}"]

    style A fill:#e1f5fe
    style C fill:#fff9c4
    style E fill:#e8f5e9
```

### How It Works

**Step 1: Define a schema with Zod**
```typescript
// schema.ts
const AskResultSchema = z.object({
  summary: z.string().min(1).max(1000),
  confidence: z.number().min(0).max(1),
});
```
This tells the LLM: "Your response MUST have a `summary` string and a `confidence` number between 0 and 1."

**Step 2: Create a LangChain model**
```typescript
// lc-model.ts
const model = new ChatOpenAI({ model: "gpt-4o-mini", temperature: 0 });
```
Instead of raw `fetch()` calls (Lab 1), LangChain wraps the API and adds features like structured output, chaining, and retries.

**Step 3: Bind the schema to the model**
```typescript
// ask-core.ts
const structured = model.withStructuredOutput(AskResultSchema);
const result = await structured.invoke([...messages]);
// result is guaranteed to match { summary: string, confidence: number }
```
LangChain handles the magic: it tells the LLM about the schema format, parses the response, and validates it.

### Run It

**Terminal 1 -- Start the backend:**
```bash
cd json_structured_output_complete/backend
PROVIDER=openai npm run dev:server
```

**Terminal 2 -- Test with curl:**
```bash
curl -s -X POST http://localhost:5000/ask \
  -H "Content-Type: application/json" \
  -d '{"query": "What is machine learning?"}' | jq
```

Expected output:
```json
{
  "summary": "Machine learning is a subset of artificial intelligence...",
  "confidence": 0.92
}
```

**Terminal 2 -- Start the frontend (optional):**
```bash
cd json_structured_output_complete/client
npm run dev
```
Open http://localhost:3000 in your browser.

### Exercises

1. **Change the schema**: Add a `difficulty` field (`z.enum(["beginner", "intermediate", "advanced"])`) to `schema.ts`. Update the prompt in `ask-core.ts` to request it. Test with different queries.
2. **Compare providers**: Switch `PROVIDER` between `openai`, `gemini`, and `groq`. Do confidence scores vary?
3. **Break the schema**: Change `confidence` to require `min(0.5)`. Ask a vague question like `"What is the meaning of life?"` -- does the model comply or does validation fail?
4. **Adjust the prompt**: In `ask-core.ts`, change `"Summarize for a beginner"` to `"Summarize for an expert engineer"`. Compare outputs.

### Key Takeaways

- **LangChain** abstracts provider differences -- same code works with OpenAI, Gemini, Groq
- **Structured output** forces the LLM to return valid, typed JSON
- **Zod schemas** serve double duty: they tell the LLM what shape to produce AND validate the response
- This pattern is essential for any app where you need to parse LLM responses programmatically

---

## Lab 3: Search Tool - Giving Your LLM Access to the Web

**Folder:** `search_tool_langchain_complete/`
**Concepts:** Tool use, web search (Tavily), LCEL pipelines, query routing, HTML processing

### What You'll Learn

LLMs have a knowledge cutoff -- they can't answer questions about recent events. This lab builds a system that decides whether to search the web or answer directly, then fetches real web pages, summarizes them, and composes an answer.

### Key Files to Study

| File | Purpose |
|------|---------|
| `agent/src/search_tool/routeStrategy.ts` | Decides "web" vs "direct" mode based on query patterns |
| `agent/src/search_tool/webPipeline.ts` | LCEL chain: search -> open pages -> summarize -> compose |
| `agent/src/search_tool/directPipeline.ts` | Simple direct LLM response (no web search) |
| `agent/src/utils/webSearch.ts` | Calls Tavily API for web search results |
| `agent/src/utils/openUrl.ts` | Fetches web pages and converts HTML to clean text |
| `agent/src/utils/summarize.ts` | LLM-based summarization of page content |

### Architecture Diagram

```mermaid
graph TB
    A["User Query"] --> B{"Query Router<br/>(routeStrategy.ts)"}

    B -->|"Simple factual query<br/>(What is Python?)"| C["DIRECT PATH<br/>directPipeline.ts"]
    B -->|"Needs web data<br/>(Best laptops 2025)"| D["WEB PATH<br/>webPipeline.ts"]

    C --> E[LLM answers directly]
    E --> K["Response:<br/>{answer, sources:[], mode:'direct'}"]

    D --> F["1. Tavily Web Search<br/>webSearch.ts"]
    F --> G["2. Open Top 5 URLs<br/>openUrl.ts"]
    G --> H["3. Strip HTML<br/>(remove nav, footer, scripts)"]
    H --> I["4. Summarize Each Page<br/>summarize.ts"]
    I --> J["5. Compose Final Answer<br/>LLM synthesizes summaries"]
    J --> L["Response:<br/>{answer, sources:[urls], mode:'web'}"]

    style A fill:#e1f5fe
    style B fill:#fff9c4
    style C fill:#e8f5e9
    style D fill:#fff3e0
    style K fill:#e8f5e9
    style L fill:#fff3e0
```

### How Query Routing Decides

```mermaid
graph LR
    Q[User Query] --> R{Route Decision}
    R -->|"Contains: best, top-10,<br/>vs, compare, pricing"| W[WEB mode]
    R -->|"Contains: 2024, 2025,<br/>latest, today, news"| W
    R -->|"Contains: prices, cost,<br/>$, under $1000"| W
    R -->|"Query > 70 chars"| W
    R -->|"Short factual question"| D[DIRECT mode]

    style W fill:#fff3e0
    style D fill:#e8f5e9
```

### How It Works

**The Pipeline (LCEL = LangChain Expression Language):**

**Query Routing** (`routeStrategy.ts`):
The router uses regex patterns to detect queries that need web search:
- Year mentions (2024, 2025...) --> web
- Comparison words ("vs", "better", "compare") --> web
- Price-related ("cost", "pricing", "$100") --> web
- Recency words ("latest", "today", "news") --> web
- Short factual queries --> direct (the LLM already knows)

**LCEL Chains** (`webPipeline.ts`):
```typescript
export const webPath = RunnableSequence.from([
  webSearchStep,        // Search Tavily
  openAndSummarizeStep, // Fetch & summarize each page
  ComposeStep,          // Compose final answer from summaries
]);
```
LCEL lets you compose steps into pipelines. Each step receives the output of the previous step.

### Run It

> **Note:** This lab requires a `TAVILY_API_KEY` for web search mode.

**Terminal 1 -- Start the backend:**
```bash
cd search_tool_langchain_complete/agent
PROVIDER=openai npm run dev
```

**Terminal 2 -- Test direct mode (no Tavily needed):**
```bash
curl -s -X POST http://localhost:5174/search \
  -H "Content-Type: application/json" \
  -d '{"q": "What is TypeScript?"}' | jq
```

**Terminal 2 -- Test web mode (Tavily needed):**
```bash
curl -s -X POST http://localhost:5174/search \
  -H "Content-Type: application/json" \
  -d '{"q": "Top 5 JavaScript frameworks in 2025"}' | jq
```

Expected web mode output:
```json
{
  "answer": "Based on current trends...",
  "sources": ["https://...", "https://..."],
  "mode": "web"
}
```

**Terminal 2 -- Start the frontend (optional):**
```bash
cd search_tool_langchain_complete/client
npm run dev
```

### Exercises

1. **Test the router**: Try these queries and predict whether they'll route to "web" or "direct":
   - `"What is Python?"` (direct -- simple factual question)
   - `"Best laptops under $1000 in 2025"` (web -- price + year + "best")
   - `"React vs Vue comparison"` (web -- "vs" + "comparison")
   - `"How does recursion work?"` (direct -- timeless concept)
2. **Add a routing pattern**: In `routeStrategy.ts`, add a pattern for `"how to"` queries (make them route to web). Test with `"How to deploy a Next.js app"`.
3. **Change result count**: In `webPipeline.ts`, change `setTopResults` from 5 to 2. Compare answer quality.
4. **Inspect raw pages**: Add a `console.log(opened.content.slice(0, 500))` in `openAndSummarizeStep` to see what the fetched pages look like after HTML stripping.
5. **No Tavily fallback**: Remove the `TAVILY_API_KEY` and send a web-routed query. Observe the error handling.

### Key Takeaways

- **Tool use** extends LLMs beyond their training data
- **Query routing** saves cost and latency by only searching the web when needed
- **LCEL pipelines** compose steps cleanly: search -> fetch -> summarize -> answer
- **HTML processing** is critical -- LLMs can't read raw HTML, you must extract clean text
- Real-world search tools need **fallback strategies** (snippets when page fetch fails)

---

## Lab 4: Light RAG - Building a Knowledge Base

**Folder:** `light_rag_complete/`
**Concepts:** RAG (Retrieval-Augmented Generation), embeddings, vector stores, chunking, similarity search

### What You'll Learn

RAG is the most important pattern in production AI. Instead of relying on the LLM's training data, you feed it YOUR documents. This lab builds a complete RAG system: ingest text, split it into chunks, embed chunks as vectors, store them, and retrieve relevant chunks to answer questions.

### Key Files to Study

| File | Purpose |
|------|---------|
| `agent/src/light_rag_kb/chunk.ts` | Splits text into overlapping chunks |
| `agent/src/light_rag_kb/store.ts` | In-memory vector store with embeddings |
| `agent/src/light_rag_kb/ingest.ts` | Ingestion pipeline: text -> chunks -> vectors |
| `agent/src/light_rag_kb/ask.ts` | Retrieval pipeline: query -> similar chunks -> LLM answer |
| `agent/src/routes/light_rag_kb.ts` | Express routes for `/kb/ingest`, `/kb/ask`, `/kb/reset` |

This project also includes the full search tool from Lab 3 (at `/search`).

### RAG Architecture Overview

```mermaid
graph TB
    subgraph Phase1 ["PHASE 1: INGESTION (indexing your documents)"]
        A["Your Text Document<br/>(refund-policy.md)"] --> B["Chunking<br/>(chunk.ts)"]
        B --> B1["Chunk #0:<br/>'Our company offers<br/>a 30-day guarantee...'"]
        B --> B2["Chunk #1:<br/>'...guarantee...Enterprise<br/>customers can request...'"]
        B --> B3["Chunk #2:<br/>'...Hardware purchases<br/>have a 14-day...'"]
        B1 --> C["Embedding Model<br/>(store.ts)"]
        B2 --> C
        B3 --> C
        C --> D["Vector Store<br/>(in-memory)"]
        D --> D1["[0.12, -0.45, 0.78, ...]"]
        D --> D2["[0.34, -0.12, 0.56, ...]"]
        D --> D3["[-0.23, 0.67, 0.11, ...]"]
    end

    style A fill:#e1f5fe
    style B fill:#fff9c4
    style C fill:#fff3e0
    style D fill:#e8f5e9
```

```mermaid
graph TB
    subgraph Phase2 ["PHASE 2: RETRIEVAL (answering questions)"]
        E["User Question:<br/>'What is the refund policy<br/>for software?'"] --> F["Embed Query<br/>(same model)"]
        F --> G["Similarity Search<br/>Find K closest chunks"]
        G --> H["Retrieved Chunks:<br/>[#1] refund-policy.md #0<br/>[#2] refund-policy.md #1"]
        H --> I["LLM + Context<br/>'Answer using ONLY<br/>these chunks...'"]
        I --> J["Answer + Sources<br/>+ Confidence Score"]
    end

    style E fill:#e1f5fe
    style G fill:#fff9c4
    style I fill:#fff3e0
    style J fill:#e8f5e9
```

### How Chunking Works

```mermaid
graph LR
    subgraph Chunking ["Text Chunking (1000 chars, 150 overlap)"]
        T["Full Document Text"]
        T --> C0["Chunk #0<br/>chars 0-1000"]
        T --> C1["Chunk #1<br/>chars 850-1850"]
        T --> C2["Chunk #2<br/>chars 1700-2700"]
    end

    C0 -.->|"150 char<br/>OVERLAP"| C1
    C1 -.->|"150 char<br/>OVERLAP"| C2

    style T fill:#e1f5fe
    style C0 fill:#e8f5e9
    style C1 fill:#e8f5e9
    style C2 fill:#e8f5e9
```

> Overlap ensures a sentence split across chunk boundaries still appears in at least one complete chunk.

### How It Works

**Chunking** (`chunk.ts`):
```
CHUNK_SIZE = 1000 characters
CHUNK_OVERLAP = 150 characters

Text: "ABCDEFGHIJKLMNOP..."
       |----chunk 0----|
                  |----chunk 1----|
                             |----chunk 2----|

Overlap ensures a sentence split across chunk boundaries still appears in at least one chunk.
```

**Embeddings** (`store.ts`):
Embedding models convert text into vectors (arrays of ~1500 numbers). Similar text produces similar vectors. This is what makes search possible without keyword matching.
- OpenAI: `text-embedding-3-small`
- Google: `gemini-embedding-001`

**Similarity Search** (`ask.ts`):
When you ask a question, it's embedded with the same model, then the vector store finds the K most similar chunks using cosine similarity.

### Run It

**Terminal 1 -- Start the backend:**
```bash
cd light_rag_complete/agent
PROVIDER=openai npm run dev
```

**Terminal 2 -- Ingest some text:**
```bash
curl -s -X POST http://localhost:5174/kb/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Our company offers a 30-day money-back guarantee on all software subscriptions. Refunds are processed within 5 business days. Enterprise customers with annual contracts can request prorated refunds. Hardware purchases have a 14-day return window and must be in original packaging. Digital downloads are non-refundable once the download link has been accessed. For subscription cancellations, service continues until the end of the current billing period.",
    "source": "refund-policy.md"
  }' | jq
```

**Terminal 2 -- Ask questions about the ingested text:**
```bash
curl -s -X POST http://localhost:5174/kb/ask \
  -H "Content-Type: application/json" \
  -d '{"query": "What is the refund policy for software?", "k": 2}' | jq
```

Expected output:
```json
{
  "answer": "The company offers a 30-day money-back guarantee on software subscriptions...",
  "sources": [{"source": "refund-policy.md", "chunkId": 0}],
  "confidence": 0.82
}
```

**Terminal 2 -- Ask something NOT in the knowledge base:**
```bash
curl -s -X POST http://localhost:5174/kb/ask \
  -H "Content-Type: application/json" \
  -d '{"query": "What are your shipping rates?"}' | jq
```
The answer should say it cannot find this information in the context.

**Terminal 2 -- Reset the knowledge base:**
```bash
curl -s -X POST http://localhost:5174/kb/reset | jq
```

### Exercises

1. **Ingest a larger document**: Find a Wikipedia article, copy its text, and ingest it. Then ask questions about it.
2. **Test chunk boundaries**: Ingest text where important info spans two sentences. Ask about it -- does overlap help?
3. **Vary K**: Try `"k": 1` vs `"k": 5`. More chunks = more context but also more noise.
4. **Compare embedding providers**: Change `RAG_MODEL_PROVIDER` between `gemini` and `openai`. Reset the store and re-ingest. Are answers different?
5. **Multiple sources**: Ingest 3 different documents with different `source` names. Ask a question that requires info from multiple sources. Check which sources are cited.
6. **Confidence scores**: Ask increasingly obscure questions. Watch how confidence drops when the knowledge base doesn't contain relevant information.
7. **Use the search endpoint too**: This project also has the `/search` endpoint from Lab 3. Compare answers from `/search` (web-sourced) vs `/kb/ask` (your documents).

### Key Takeaways

- **RAG** = Retrieval-Augmented Generation: ground LLM answers in YOUR data
- **Chunking** splits documents into searchable pieces with overlap to avoid losing context
- **Embeddings** convert text to vectors so "similar meaning" = "close vectors"
- **Vector stores** enable semantic search (meaning-based, not keyword-based)
- The LLM never sees your full document -- only the most relevant chunks
- **Confidence scores** help you gauge answer reliability
- This is in-memory only; production systems use persistent vector DBs (Pinecone, Weaviate, pgvector)

---

## Lab 5: LangGraph Task Manager - Agentic Workflow with Human-in-the-Loop

**Folder:** `04_langgraph_task_manager_agent_complete/`
**Concepts:** LangGraph, state machines, workflow nodes/edges, interrupts, human-in-the-loop, checkpointing

### What You'll Learn

This is the most advanced pattern: a multi-step agent that plans work, pauses for human approval, then executes. LangGraph models this as a state machine -- a graph of nodes (actions) and edges (transitions).

> **Note:** This project requires an OpenAI key specifically (it uses `ChatOpenAI` directly, not the multi-provider pattern from other labs).

### Key Files to Study

| File | Purpose |
|------|---------|
| `backend/src/graph/types.ts` | State schema -- the data that flows through the graph |
| `backend/src/graph/graph.ts` | Graph definition: nodes, edges, compile, start/resume |
| `backend/src/graph/nodes/02_plan.ts` | Plan node: LLM generates actionable steps |
| `backend/src/graph/nodes/04_execute.ts` | Execute node: LLM generates notes for each step |
| `backend/src/routes/graph.ts` | Express routes: POST `/` (start) and `/approve` (resume) |

### The LangGraph State Machine

```mermaid
graph LR
    S((START)) --> V["validate<br/>Check input"]
    V --> P["plan<br/>LLM generates<br/>3-5 steps"]
    P --> A{"approve<br/>INTERRUPT!<br/>Human reviews"}
    A -->|"approved: true"| E["execute<br/>LLM processes<br/>each step"]
    A -->|"approved: false"| F2["finalize<br/>status: cancelled"]
    E --> F1["finalize<br/>status: done"]
    F1 --> END1((END))
    F2 --> END2((END))

    style S fill:#e1f5fe
    style A fill:#fff9c4,stroke:#f57c00,stroke-width:3px
    style E fill:#e8f5e9
    style F1 fill:#e8f5e9
    style F2 fill:#ffcdd2
```

### The Interrupt Flow (Human-in-the-Loop)

```mermaid
sequenceDiagram
    participant U as User
    participant S as Server
    participant G as LangGraph

    U->>S: POST / {input: "Build a blog"}
    S->>G: startAgentRun("Build a blog")
    G->>G: validate -> plan -> approve
    Note over G: INTERRUPT! Graph pauses
    G-->>S: {threadId, steps: [...]}
    S-->>U: {kind: "needs_approval", steps, threadId}

    Note over U: User reviews the plan...

    U->>S: POST /approve {threadId, approve: true}
    S->>G: resumeAgentRun(threadId, true)
    Note over G: Graph RESUMES from approve
    G->>G: execute -> finalize
    G-->>S: {status: "done", results: [...]}
    S-->>U: {kind: "final", results}
```

### How It Works

**State** (`types.ts`):
Every node reads from and writes to a shared state object:
```typescript
{
  input: string,              // User's goal
  steps: string[],            // Generated plan steps
  approved: boolean,          // Human's decision
  results: [{step, note}],    // Execution results
  status: "planned" | "done" | "cancelled",
  message: string             // Status message
}
```

**The Interrupt Pattern** (`graph.ts`):
The `approve` node uses LangGraph's `interrupt()` to pause execution and return control to the human:

```
1. User sends: "Build a landing page"
2. Graph runs: validate -> plan -> approve (INTERRUPT!)
3. Server returns: { threadId: "t_abc", steps: ["Design layout", "Write HTML", ...] }
4. User reviews steps and sends: { threadId: "t_abc", approve: true }
5. Graph RESUMES from where it stopped: execute -> finalize
6. Server returns: { status: "done", results: [...] }
```

The `MemorySaver` checkpointer saves graph state between requests so the thread can be resumed.

**Conditional Edges:**
```typescript
builder.addConditionalEdges("approve", (state) => {
  return state.approved ? "execute" : "finalize";
});
```
If the user rejects, the graph skips execution and goes straight to finalize with status "cancelled".

### Run It

**Terminal 1 -- Start the backend:**
```bash
cd 04_langgraph_task_manager_agent_complete/backend
npm run dev
```

**Terminal 2 -- Start a task (this will pause at the approve step):**
```bash
curl -s -X POST http://localhost:5000 \
  -H "Content-Type: application/json" \
  -d '{"input": "Create a simple blog website"}' | jq
```

Expected output (the graph paused for approval):
```json
{
  "status": "ok",
  "data": {
    "kind": "needs_approval",
    "interrupt": {
      "threadId": "t_m1abc_xyz123",
      "steps": [
        "Design the blog layout with header, main content area, and footer",
        "Set up the HTML structure with semantic tags",
        "Style the blog using CSS for a clean, readable look",
        "Add sample blog post content",
        "Test responsiveness on mobile and desktop"
      ],
      "prompt": "Approve the generated plan to execute or reject to cancel"
    }
  }
}
```

**Terminal 2 -- Approve the plan (use the threadId from above):**
```bash
curl -s -X POST http://localhost:5000/approve \
  -H "Content-Type: application/json" \
  -d '{"threadId": "PASTE_THREAD_ID_HERE", "approve": true}' | jq
```

**Terminal 2 -- Or reject it:**
```bash
curl -s -X POST http://localhost:5000/approve \
  -H "Content-Type: application/json" \
  -d '{"threadId": "PASTE_THREAD_ID_HERE", "approve": false}' | jq
```

**Terminal 2 -- Start the frontend (optional):**
```bash
cd 04_langgraph_task_manager_agent_complete/client
npm run dev
```
Open http://localhost:3000 for the full UI experience.

### Exercises

1. **Approve vs Reject**: Start the same task twice. Approve one and reject the other. Compare the final state objects.
2. **Complex tasks**: Try increasingly complex inputs:
   - `"Make a to-do app"` (simple, 3-4 steps)
   - `"Build a real-time chat application with authentication"` (complex, should max at 5 steps)
   - `"Fix a bug"` (vague -- how does the planner handle it?)
3. **Study the state flow**: Add `console.log("STATE:", JSON.stringify(state, null, 2))` at the start of each node. Watch the state evolve through the pipeline.
4. **Change the step limit**: In `02_plan.ts`, the schema allows 1-10 steps but `takeFirstN` caps at 5. Change it to 3 and see how the plans change.
5. **Add a new node**: Create a `03b_estimate.ts` node that uses structured output to estimate time for each step. Insert it between `plan` and `approve`. Add the time estimates to the interrupt response.
6. **Thread persistence**: Start a task, note the threadId, restart the server, and try to approve. What happens? (Hint: `MemorySaver` is in-memory only.)

### Key Takeaways

- **LangGraph** models AI workflows as state machines (nodes + edges)
- **State** is a typed object that flows through and accumulates data at each node
- **Interrupts** pause the graph for human input -- essential for approval flows
- **Conditional edges** let the graph branch based on state (approved vs rejected)
- **Checkpointing** saves graph state so it can resume across HTTP requests
- **Structured output** (from Lab 2) is used in both plan and execute nodes
- This is the foundation for building complex agents: add more nodes, tools, and branching logic

---

## Concept Progression Map

```mermaid
graph TB
    L1["Lab 1: Hello Agent<br/>Raw HTTP calls to LLM APIs<br/><i>LLMs are REST APIs</i>"]
    L2["Lab 2: Structured Output<br/>LangChain + Zod schemas<br/><i>Force LLMs to return typed JSON</i>"]
    L3["Lab 3: Search Tool<br/>LCEL pipelines + web search<br/><i>Give LLMs access to external tools</i>"]
    L4["Lab 4: Light RAG<br/>Embeddings + vector store<br/><i>Ground LLMs in your own data</i>"]
    L5["Lab 5: LangGraph Agent<br/>State machines + interrupts<br/><i>Orchestrate workflows with human oversight</i>"]

    L1 ==>|"Add LangChain<br/>+ schemas"| L2
    L2 ==>|"Add web search<br/>+ pipelines"| L3
    L3 ==>|"Add embeddings<br/>+ vector store"| L4
    L4 ==>|"Add state machine<br/>+ interrupts"| L5

    style L1 fill:#e3f2fd
    style L2 fill:#e1f5fe
    style L3 fill:#e0f7fa
    style L4 fill:#e0f2f1
    style L5 fill:#e8f5e9
```

### What Each Lab Adds

```mermaid
graph LR
    subgraph "Lab 1"
        A1[fetch API]
    end
    subgraph "Lab 2"
        A1b[fetch API]
        B2[LangChain]
        C2[Zod]
    end
    subgraph "Lab 3"
        A1c[fetch API]
        B3[LangChain]
        C3[Zod]
        D3[LCEL Chains]
        E3[Tavily Search]
        F3[HTML Processing]
    end
    subgraph "Lab 4"
        A1d[fetch API]
        B4[LangChain]
        C4[Zod]
        D4[LCEL Chains]
        E4[Tavily Search]
        F4[HTML Processing]
        G4[Embeddings]
        H4[Vector Store]
    end
    subgraph "Lab 5"
        B5[LangChain]
        C5[Zod]
        I5[LangGraph]
        J5[State Machine]
        K5[Interrupts]
        L5[Checkpointing]
    end

    style A1 fill:#e3f2fd
    style B2 fill:#fff9c4
    style D3 fill:#fff3e0
    style G4 fill:#e8f5e9
    style I5 fill:#f3e5f5
```

### Core Technologies Used

| Technology | What It Does | Used In |
|-----------|-------------|---------|
| **dotenv** | Loads `.env` files into `process.env` | All labs |
| **Zod** | Runtime type validation / schema definition | Labs 2-5 |
| **LangChain** | LLM abstraction layer (models, chains, embeddings) | Labs 2-5 |
| **LCEL** | LangChain Expression Language for composing pipelines | Labs 3-4 |
| **Tavily** | Web search API | Labs 3-4 |
| **LangGraph** | State machine framework for agentic workflows | Lab 5 |
| **Express** | HTTP server framework | Labs 2-5 |
| **Next.js** | React frontend framework | Labs 2-5 (clients) |

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `GOOGLE_API_KEY` quota exhausted | Switch to `PROVIDER=openai` or `PROVIDER=groq` |
| `Invalid API Key` / 401 error | Regenerate your key at the provider's dashboard |
| `model does not exist` | Check that the model name matches the provider (e.g., `gpt-4o-mini` for OpenAI, not `llama-3.1-8b-instant`) |
| `TAVILY_API_KEY is missing` | Get a free key at https://app.tavily.com |
| Port already in use | Kill the previous process: `lsof -ti:5000 \| xargs kill` |
| `Cannot find module` | Run `npm install` in the project folder |
| Client can't reach backend | Check that the backend is running and the port in client `.env` matches |
