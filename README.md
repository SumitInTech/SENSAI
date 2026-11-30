# SENSAI

SENSAI connects to your GitHub account, indexes your repositories into PostgreSQL using `pgvector` embeddings, and lets you decode and master your codebase using retrieval-augmented answers and precise file citations.

## Tech Stack

- **Backend**: Spring Boot 4.2, Spring AI 2.0, Java 25 LTS, Gradle
- **Database**: PostgreSQL 16 with PGVector (Docker)
- **Frontend**: Next.js 16 (Turbopack, React 19, Tailwind CSS v4)
- **AI Providers**: Decoupled routing supporting Google Gemini (`gemini-3.5-flash` / `gemini-2.5-flash`, `gemini-embedding-001`) and OpenAI

## Setup & Running

### 1. Database (Docker)
Ensure Docker Desktop is running, then from the project root:
```bash
docker compose up -d
```

### 2. Backend
Copy `backend/.env.example` to `backend/.env` and configure your GitHub OAuth, AI API key, and encryption credentials, then run:
```bash
cd backend
./gradlew bootRun        # macOS / Linux
.\gradlew.bat bootRun    # Windows PowerShell
```

### 3. Frontend
Copy `client/.env.example` to `client/.env.local` (or `client/.env`), then run:
```bash
cd client
npm install
npm run dev
```
