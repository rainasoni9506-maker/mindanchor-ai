# 🌲 MindAnchor AI

> An enchanted forest mental wellness sanctuary — guided breathing, mood tracking, and a gentle AI companion you can talk to. Built as a Gemini-powered web app with user accounts and saved chat sessions.

<p align="center">
  <img alt="MindAnchor AI" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" width="800" />
</p>

---

## ✨ Features

- **Gentle AI companion** — three personalities (🐰 Lumi, 🐿️ Barnaby, 🐦 Pippin) powered by Gemini, with warm and non-judgmental conversation.
- **Chat without signing in** — anyone can start chatting anonymously. No account needed to talk.
- **Chat is saved only when you sign in** — anonymous chats are never stored. Log in and your conversations persist.
- **Multiple chat sessions (ChatGPT-style)** — each user can keep many separate conversations, switch between them, rename, and delete.
- **Authentication** — email + password sign up / sign in, with secure hashing and 30-day sessions.
- **Safety-first crisis handling** — messages that suggest immediate danger get an instant compassionate reply with real helpline numbers.
- **Comfort features** — guided breathing, mood tracking, and a calm, animated forest UI.

---

## 🧱 Tech Stack

| Layer     | Technology                                             |
| --------- | ------------------------------------------------------ |
| Frontend  | HTML + vanilla JavaScript + CSS (single-page app)      |
| Backend   | Node.js + Express (`server.ts`) via `tsx`              |
| AI        | Google Gemini via `@google/genai`                      |
| Database  | SQLite through Node's built-in `node:sqlite` (no extra deps) |
| Build     | Vite                                                   |

> Note: the SQLite database is created automatically at `data/mindanchor.db` on first run. No database server to install.

---

## 🚀 Run Locally

**Prerequisites:** Node.js 22+ (Node 24 recommended — built-in `node:sqlite` is required).

1. Install dependencies:

   ```bash
   bun install
   # or: npm install
   ```

2. Create a `.env` file (you can copy from [.env.example](.env.example)) and set your Gemini API key:

   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   APP_URL="http://localhost:3000"
   ```

3. Start the app:

   ```bash
   bun run dev
   # or: npm run dev
   ```

4. Open http://localhost:3000 in your browser.

> ⚠️ Without `GEMINI_API_KEY`, the app still runs and accounts/sessions work, but the AI companion cannot generate replies.

---

## 🔧 Scripts

| Command         | Description                              |
| --------------- | ---------------------------------------- |
| `bun run dev`   | Start the dev server (`tsx server.ts`)   |
| `bun run build` | Build the frontend with Vite             |
| `bun run start` | Run in production mode                   |
| `bun run lint`  | Type-check with `tsc --noEmit`           |

---

## 🏗️ Architecture

```mermaid
flowchart TD
    Browser["Browser (index.html + script.js + style.css)"]
    Express["Express server (server.ts)"]
    Gemini["Google Gemini API"]
    DB[("SQLite: data/mindanchor.db")]

    Browser -->|"fetch /api/* (Bearer token)"| Express
    Express -->|"POST /api/chat"| Gemini
    Gemini -->|"streamed reply"| Express
    Express -->|"users / auth_sessions / chat_sessions / chat_messages"| DB
    Express -->|"static files + JSON"| Browser
```

### Authentication & chat-save flow

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant S as Express server
    participant D as SQLite

    U->>S: Start chatting (no token)
    S-->>U: AI reply (NOT saved)
    Note over S,D: Anonymous chat is never persisted

    U->>S: POST /api/auth/signup (name, email, password)
    S->>D: Insert user (scrypt password hash)
    S->>D: Insert auth_sessions (token, 30-day TTL)
    S-->>U: token + user
    U->>U: Store token in localStorage

    U->>S: POST /api/chat/sessions (Bearer token)
    S->>D: Insert chat_sessions row
    S-->>U: session id

    U->>S: POST /api/chat (message + sessionId, Bearer token)
    S->>D: Save user + model messages (chat_messages)
    S-->>U: AI reply

    U->>S: GET /api/chat/sessions/:id
    S-->>U: Full conversation history
```

---

## 🔌 API Reference

### Health

| Method | Endpoint      | Description                        |
| ------ | ------------- | ---------------------------------- |
| GET    | `/api/health` | Server status + config check       |

### Authentication

| Method | Endpoint            | Auth | Description                          |
| ------ | ------------------- | ---- | ------------------------------------ |
| POST   | `/api/auth/signup`  | —    | Create an account, returns a token   |
| POST   | `/api/auth/signin`  | —    | Log in, returns a token              |
| POST   | `/api/auth/signout` | ✅   | Invalidate the current token         |
| GET    | `/api/auth/me`      | ✅   | Get the current logged-in user       |

### Chat sessions (all require `Authorization: Bearer <token>`)

| Method | Endpoint                  | Description                          |
| ------ | ------------------------- | ------------------------------------ |
| GET    | `/api/chat/sessions`      | List the user's chat sessions        |
| POST   | `/api/chat/sessions`      | Create a new chat session            |
| GET    | `/api/chat/sessions/:id`  | Get a session with its messages      |
| PATCH  | `/api/chat/sessions/:id`  | Rename a session                     |
| DELETE | `/api/chat/sessions/:id`  | Delete a session                     |
| POST   | `/api/chat`               | Send a message (saves it if signed in) |

---

## 📁 Project Structure

```
remix-remix-mindanchor-ai/
├── index.html      # Main HTML: landing sections, chat UI, auth modal, sessions sidebar
├── script.js       # Frontend logic: chat, auth flow, multi-session management
├── style.css       # Enchanted-forest styling, auth modal & sidebar styles
├── server.ts       # Express server: Gemini chat, auth, SQLite persistence
├── vite.config.ts  # Vite + React/Tailwind config
├── tsconfig.json   # TypeScript config
├── data/           # SQLite database (auto-created, git-ignored)
└── .env            # GEMINI_API_KEY and APP_URL
```

---

## 🔒 Security Notes

- Passwords are hashed with `scrypt` (salted) — raw passwords are never stored.
- Auth tokens are 32-byte random hex values with a 30-day expiry.
- Login/signup and chat endpoints are rate-limited to prevent abuse.
- User data (chats) is scoped per account — one user can never read another's sessions.

---

View the original app in AI Studio: https://ai.studio/apps/0a22c3c8-10d4-4a73-b9a6-357ef4b7b65b
