# Automated AI Code Review & Documentation Portal

A production-grade, local-first developer tool built to index workspaces, perform AST-driven static/AI code reviews, and render real-time file dependency architecture diagrams.

---

## 🚀 Getting Started

### Method 1: Using Docker Compose (Recommended)
You can build and spin up the entire application with a single command:
```bash
docker-compose up --build
```
- **Frontend Dashboard**: Open [http://localhost](http://localhost) in your browser.
- **Backend API Server**: Runs on [http://localhost:8000](http://localhost:8000) (Swagger Docs at `/docs`).

To run with a live Google Gemini API Key:
```bash
GEMINI_API_KEY="your_api_key_here" docker-compose up --build
```

---

### Method 2: Running Locally (Local Dev Mode)

#### 1. Start Backend (FastAPI)
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a virtual environment:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: .\venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. (Optional) Create a `.env` file and set your Gemini API Key:
   ```env
   GEMINI_API_KEY=your_google_gemini_key_here
   ```
5. Run the server:
   ```bash
   python app/main.py
   ```
   The backend will start on [http://localhost:8000](http://localhost:8000).

#### 2. Start Frontend (React + Vite)
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
   The frontend will start on [http://localhost:5173](http://localhost:5173) and proxy all `/api/*` requests to the FastAPI backend.

---

## 🛠️ Tech Stack & System Architecture

### Backend
- **Framework**: FastAPI (asynchronous, type-hinted, router-based)
- **Data Validation**: Pydantic v2
- **Database / ORM**: SQLite + SQLAlchemy ORM
- **AST Parsing**: Native `ast` module crawls local files, extracting structures (classes, functions, methods, parameters, docstrings).
- **AI Engine**: Google Gemini API wrapper supporting Structured JSON Output schemas.
- **Offline Fallback**: Intelligent, local rules-based analyzer checking for SQL injection vectors, hardcoded keys, print statements, console logs, and undocumented parameters.

### Frontend
- **Framework**: React (Vite-based SPA)
- **Styling**: Tailwind CSS with custom glassmorphism theme, premium typography, and glowing components.
- **Dependency Rendering**: Live dynamic rendering of code linkages using Mermaid.js.
- **Code Diff Viewer**: Side-by-side comparative views matching line indicators and rendering context-aligned suggestion cards.

---

## 📖 API Documentation Reference

- `POST /api/workspaces` - Register a local absolute disk path as a code workspace.
- `GET /api/workspaces` - List registered workspaces.
- `GET /api/workspaces/{id}/files` - Crawl workspace and return a recursive file directory tree.
- `GET /api/workspaces/{id}/file-content` - Safely read a file's content (defended against traversal attacks).
- `GET /api/workspaces/{id}/ast` - Retrieve parsed Python AST index of classes and functions.
- `POST /api/reviews/{workspace_id}` - Start a code review session.
- `GET /api/reviews/{review_id}/stream` - SSE endpoint streaming real-time AST, linting, and LLM review logging updates.
- `GET /api/reviews/{review_id}` - Retrieve review results, including issues feed and Mermaid code.
