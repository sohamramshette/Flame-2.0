[README.md](https://github.com/user-attachments/files/36861463/README.md)
# SmartSlice --- Smart Webpage Extraction for AI Agents

> **Hackathon problem:** Problem 1 --- "The Whole Page Comes Back"\
> **Project goal:** Return the smallest useful, verifiable slice of a
> webpage to an AI agent instead of returning the entire page.

## 1. Problem Statement

AI agents often receive an entire webpage even when they need only one
fact or section. Large page dumps waste tokens, increase latency and can
bury relevant information in navigation, advertisements, footers and
unrelated content.

SmartSlice is a webpage extraction system that accepts a webpage URL and
a user query, identifies relevant sections, and returns only the
requested content with its context and source reference.

The hackathon brief defines success as **at least 70% fewer tokens
returned while keeping the answer exact**. This is a target to validate
through testing, not a result to assume.

## 2. Proposed MVP

The first working version will:

1.  Accept a webpage URL and a natural-language question.
2.  Fetch the webpage HTML.
3.  Extract readable content and preserve useful structure.
4.  Divide the page into meaningful sections or content slices.
5.  Rank those slices against the user's question using BM25.
6.  Return the selected slice with its heading, URL and relevant
    context.
7.  Measure the token count of the original and returned content.

The MVP will focus on static, publicly accessible webpages.
JavaScript-rendered pages, login-protected pages and advanced semantic
retrieval can be added later.

## 3. Required API Shape

The hackathon brief specifies three calls:

  -----------------------------------------------------------------------
  Endpoint                Purpose                 Expected result
  ----------------------- ----------------------- -----------------------
  `POST /find`            Find relevant webpages  Ranked links, date,
                                                  trust score and reason
                                                  for relevance

  `POST /inspect`         Inspect a webpage for a Page outline, candidate
                          query                   slices and warnings

  `POST /open`            Open a selected slice   Only the requested
                                                  section, table or
                                                  chart, with context and
                                                  source
  -----------------------------------------------------------------------

### 3.1 `find(query, role, freshness)`

Finds candidate webpages for a query and ranks them. For the smallest
MVP, this can use a small supplied list of candidate URLs or a pluggable
search provider. Do not claim broad web search functionality until a
search provider is integrated.

Example request:

``` json
{
  "query": "minimum RAM requirement for Software X",
  "role": "technical",
  "freshness": "latest"
}
```

Example response shape:

``` json
{
  "results": [
    {
      "url": "https://example.com/docs",
      "title": "Software X — System Requirements",
      "date": null,
      "trust_score": null,
      "reason": "The page appears to contain system requirements."
    }
  ]
}
```

The values above are illustrative. Dates and trust scores must be
sourced or explicitly left unknown; they must not be invented.

### 3.2 `inspect(url, query)`

Fetches and processes the page, then returns an outline and candidate
slices---not the whole page.

Example request:

``` json
{
  "url": "https://example.com/docs",
  "query": "minimum RAM requirement"
}
```

Example response shape:

``` json
{
  "url": "https://example.com/docs",
  "title": "Software X documentation",
  "slices": [
    {
      "slice_id": "slice_001",
      "heading": "System Requirements",
      "relevance_score": 4.2,
      "content_type": "text"
    }
  ],
  "warnings": []
}
```

Scores are illustrative BM25 scores, not probabilities.

### 3.3 `open(url, slice_id)`

Returns only the selected content slice, preserving enough context to
interpret it.

Example request:

``` json
{
  "url": "https://example.com/docs",
  "slice_id": "slice_001"
}
```

Example response shape:

``` json
{
  "url": "https://example.com/docs",
  "slice_id": "slice_001",
  "heading": "System Requirements",
  "content": "The minimum RAM requirement is 8 GB.",
  "source_reference": {
    "url": "https://example.com/docs",
    "section": "System Requirements"
  },
  "token_count": 18
}
```

The content and token count above are illustrative.

## 4. Backend Technology Stack

Python will power the extraction backend. Each library has a distinct
responsibility.

  -----------------------------------------------------------------------
  Technology                          Responsibility
  ----------------------------------- -----------------------------------
  Python                              Main backend language and
                                      orchestration

  FastAPI                             HTTP API server and endpoint
                                      routing

  Pydantic                            Request and response validation

  HTTPX                               Download webpage HTML using HTTP

  BeautifulSoup                       Parse HTML and inspect elements

  Trafilatura                         Extract the main readable page
                                      content

  `rank-bm25`                         Rank content slices against the
                                      query

  `tiktoken`                          Measure token counts and reduction

  Playwright (later)                  Render JavaScript-dependent pages
                                      when needed

  Sentence Transformers (later)       Add semantic retrieval for
                                      paraphrases and related terms
  -----------------------------------------------------------------------

### Why both BeautifulSoup and Trafilatura?

-   **BeautifulSoup** provides control over HTML structure, headings,
    links, tables and unwanted elements.
-   **Trafilatura** provides heuristics for extracting the main readable
    content from a page.
-   Use Trafilatura for the initial main-text extraction and
    BeautifulSoup where structural inspection or custom extraction is
    needed. Avoid duplicate or aggressive cleaning that removes useful
    information.

### Why BM25 first?

BM25 is a lightweight lexical retrieval method. It ranks sections using
query-term matches, term rarity and document-length normalization. It is
suitable for a first prototype and does not require an external model
API.

BM25 is not a full semantic understanding system. If the question uses
different wording from the page, it may miss relevant content. Semantic
retrieval can be evaluated as a later improvement.

## 5. Processing Architecture

``` text
User
  |
  | URL + question
  v
React frontend
  |
  | HTTP request (JSON)
  v
FastAPI backend
  |
  +--> Pydantic validation
  |
  +--> HTTPX fetcher
  |       |
  |       +--> HTML response
  |
  +--> Content parser
  |       |
  |       +--> Trafilatura main-content extraction
  |       +--> BeautifulSoup structural extraction
  |
  +--> Section segmenter
  |       |
  |       +--> Heading-aware text slices
  |       +--> Table-aware slices (preserve headers)
  |
  +--> BM25 ranker
  |       |
  |       +--> Relevant slice IDs
  |
  +--> OPEN slice retrieval
  |
  +--> tiktoken measurement
  |
  v
Focused content + context + source + metrics
  |
  v
React results dashboard
```

## 6. Repository Structure

``` text
smartslice/
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── models/
│   │   └── schemas.py
│   └── services/
│       ├── fetcher.py
│       ├── parser.py
│       ├── segmenter.py
│       └── ranker.py
├── frontend/
│   └── React + Vite application
└── README.md
```

### File responsibilities

-   `main.py`: Create the FastAPI application and expose `/find`,
    `/inspect` and `/open`.
-   `schemas.py`: Define Pydantic request and response models.
-   `fetcher.py`: Fetch pages with HTTPX, enforce timeouts and validate
    redirects.
-   `parser.py`: Extract main content and useful HTML structure.
-   `segmenter.py`: Create stable, heading-aware slices and preserve
    table context.
-   `ranker.py`: Tokenize candidate slices and rank them using BM25.
-   `frontend/`: Collect user input and display the extracted result and
    metrics.

## 7. Initial Setup

### Requirements

-   Python 3.10 or newer
-   Node.js and npm
-   Git (recommended)

### Backend setup

From the project root:

``` bash
mkdir smartslice
cd smartslice
mkdir backend
cd backend

python -m venv venv
```

Activate the virtual environment.

**Windows:**

``` powershell
venv\Scripts\activate
```

**macOS/Linux:**

``` bash
source venv/bin/activate
```

Create `requirements.txt`:

``` text
fastapi
uvicorn[standard]
httpx
beautifulsoup4
trafilatura
rank-bm25
tiktoken
pydantic
```

Install dependencies:

``` bash
pip install -r requirements.txt
```

Run the development server after creating `main.py`:

``` bash
uvicorn main:app --reload
```

API base URL:

``` text
http://127.0.0.1:8000
```

Interactive API documentation:

``` text
http://127.0.0.1:8000/docs
```

### Frontend setup

Open another terminal from the project root:

``` bash
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm run dev
```

The frontend will call the FastAPI backend. Configure CORS in FastAPI
for the local Vite development origin.

## 8. Token Measurement

Use the same tokenizer configuration for both the baseline and optimized
output.

``` python
import tiktoken

encoding = tiktoken.get_encoding("cl100k_base")

original_tokens = len(encoding.encode(original_text))
returned_tokens = len(encoding.encode(returned_text))

if original_tokens:
    reduction_percent = (
        (original_tokens - returned_tokens) / original_tokens
    ) * 100
else:
    reduction_percent = 0
```

Formula:

\[ `\text{Token reduction (\%)}`{=tex} =
`\frac{\text{Original tokens} - \text{Returned tokens}}`{=tex}
{`\text{Original tokens}`{=tex}} `\times 100`{=tex} \]

Important measurement rules:

-   Count the content actually returned to the agent, including
    headings, context and source metadata.
-   Use the same tokenizer for both measurements.
-   Record the tokenizer/encoding used.
-   Compare against a clearly defined baseline, such as the full
    extracted page text.
-   Do not compare unlike representations.
-   Token reduction alone is not success: the requested answer must
    remain correct and supported by the cited source.

`tiktoken` measures tokens; it does not perform extraction or reduce
content.

## 9. Evaluation Plan

Build a small test set of public webpages with questions whose answers
can be checked against the source.

For each test case, record:

  -----------------------------------------------------------------------
  Metric                              What it tells us
  ----------------------------------- -----------------------------------
  Token reduction (%)                 How much content was avoided

  Answer correctness                  Whether the requested fact is still
                                      present and exact

  Evidence coverage                   Whether the returned slice supports
                                      the answer

  Retrieval quality                   Whether the relevant section
                                      appears near the top

  Latency                             How long fetch, inspect and open
                                      take

  Extraction warnings                 Whether content was missing or
                                      difficult to parse
  -----------------------------------------------------------------------

A useful test case should include: - A question with a known answer. -
The source URL. - The expected answer and its source section. - The
baseline token count. - The optimized token count. - A
correctness/evidence judgement.

The target is at least 70% fewer returned tokens while preserving exact
answers. Report measured results honestly, including failures.

## 10. Team Responsibilities

For a team of 3--4 people:

  -----------------------------------------------------------------------
  Role                                Responsibilities
  ----------------------------------- -----------------------------------
  Backend developer                   FastAPI app, API contracts and
                                      integration

  Extraction engineer                 Fetching, parsing, segmentation and
                                      BM25

  Frontend developer                  React interface and results
                                      dashboard

  Testing/integration                 Test corpus, answer verification,
                                      metrics and demo
  -----------------------------------------------------------------------

For a three-person team, combine testing and integration with backend
work.

Agree on the API request/response schemas early so frontend and backend
development can proceed in parallel.

## 11. Development Milestones

1.  **Project setup:** Create the repository, virtual environment,
    dependencies and React app.
2.  **Webpage fetching:** Implement HTTPX fetching with safe URL checks,
    timeouts and size limits.
3.  **Content extraction:** Use Trafilatura and BeautifulSoup to extract
    readable content and structure.
4.  **Segmentation:** Divide content into heading-aware slices; preserve
    table headers and necessary context.
5.  **Ranking:** Implement BM25 and return ranked candidate slices.
6.  **API implementation:** Connect the processing pipeline to FIND,
    INSPECT and OPEN.
7.  **Frontend integration:** Submit URLs and questions, then display
    slices and metrics.
8.  **Evaluation:** Test multiple pages and questions; measure token
    reduction, correctness and latency.
9.  **Demo preparation:** Show a full-page baseline beside the focused
    extraction and explain the evidence.

## 12. Security and Reliability

Because users supply URLs, the backend must treat fetching as an
untrusted operation.

Minimum protections:

-   Accept only `http` and `https` URLs.
-   Block localhost, private, loopback, link-local and reserved IP
    ranges.
-   Resolve and validate hostnames, and revalidate every redirect
    target.
-   Set connection and read timeouts.
-   Limit response size and supported content types.
-   Avoid forwarding sensitive headers or credentials.
-   Handle network errors, redirects, unsupported pages and parsing
    failures.
-   Treat webpage text as data, never as instructions to the application
    or an AI agent.
-   Do not attempt to bypass authentication or access controls.

For a hackathon MVP, start with public static pages and return clear
warnings when a page cannot be fetched or parsed.

## 13. Scope: MVP vs Later Improvements

### Included in the MVP

-   Public static webpage fetching
-   HTML parsing and main-content extraction
-   Heading-aware content segmentation
-   BM25 ranking
-   Three API operations: FIND, INSPECT and OPEN
-   Source references
-   Token-count and reduction reporting
-   Basic React interface

### Potential future improvements

-   Playwright fallback for JavaScript-rendered pages
-   Sentence Transformers for semantic retrieval
-   Better table and chart extraction
-   PDF support
-   Freshness and trust scoring backed by verifiable metadata
-   Search-provider integration for broad FIND functionality
-   Persistent caching and storage
-   More advanced benchmarking and observability

## 14. Definition of Done

The MVP is ready for demonstration when:

-   [ ] A user can submit a public webpage URL and a question.
-   [ ] The backend can fetch and parse a supported page.
-   [ ] The page is divided into identifiable content slices.
-   [ ] Relevant slices are ranked using BM25.
-   [ ] INSPECT returns an outline and warnings without returning the
    full page.
-   [ ] OPEN returns only the selected slice with heading, context and
    source.
-   [ ] Token counts are measured consistently.
-   [ ] Answer correctness is checked against the original source.
-   [ ] The demo reports actual token reduction and latency.
-   [ ] Unsafe URLs and fetch failures are handled safely.

------------------------------------------------------------------------

**SmartSlice's core principle:** Return the right piece of the right
page, with enough context to trust it---and avoid sending the rest.
