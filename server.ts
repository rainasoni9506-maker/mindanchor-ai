import express, { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// createRequire lets us load Node's built-in SQLite module without extra deps.
const require = createRequire(import.meta.url);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Cloud Run sits behind Google's proxy; trust it so req.ip is the real visitor IP.
app.set('trust proxy', true);
app.use(express.json({ limit: '100kb' }));

/* ============================================================================
   AUTH + CHAT PERSISTENCE (SQLite via Node's built-in node:sqlite)
   ----------------------------------------------------------------------------
   We use Node's built-in SQLite so koi extra dependency install karne ki
   zaroorat nahi hai. Data ./data/mindanchor.db me store hota hai aur server
   restart hone par bhi bana rehta hai.
   ========================================================================== */
const DATA_DIR = path.resolve(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(path.join(DATA_DIR, 'mindanchor.db'));

// Saari zaroori tables banao. Har boot par chalana safe hai (IF NOT EXISTS).
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS auth_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    character TEXT NOT NULL,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    chat_session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(chat_session_id);
`);

// Public-facing user shape (never includes the password hash).
type AuthUser = { id: string; email: string; name: string; created_at: number };

// Login session ko kitne din tak valid rakhna hai.
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// User row ko safe public object me convert karo (password_hash hata kar).
function toPublicUser(row: any): AuthUser {
  return { id: row.id, email: row.email, name: row.name, created_at: row.created_at };
}

// Password ko scrypt se hash karo aur "salt:hash" string return karo.
// Raw password kabhi store nahi hota, sirf hash.
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

// Diye gaye password ko stored hash se timing-safe tareeke se compare karo.
function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

// Naya random auth token banao aur user se link karke DB me save karo.
function createAuthToken(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare(
    'INSERT INTO auth_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(token, userId, now, now + SESSION_TTL_MS);
  return token;
}

// Authorization header se Bearer token nikaalo (ya khaali string).
function getBearerToken(req: Request): string {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

// Request ke token se logged-in user nikalo. Invalid/expired ho toh null.
function getAuthUser(req: Request): AuthUser | null {
  const token = getBearerToken(req);
  if (!token) return null;
  const row: any = db.prepare(
    `SELECT u.id, u.email, u.name, u.created_at
       FROM auth_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?`
  ).get(token, Date.now());
  return row ? toPublicUser(row) : null;
}

// Route guard: user nahi mila toh 401 bhej do aur null return karo.
function requireAuth(req: Request, res: Response): AuthUser | null {
  const user = getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Please sign in to continue.', code: 'UNAUTHENTICATED' });
    return null;
  }
  return user;
}

// Basic email validation - simple but practical pattern.
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// --- Auth endpoint abuse protection (login/signup brute-force se bachao) ------
const AUTH_RATE_LIMITS = [
  { windowMs: 5 * 60 * 1000, max: 20 },  // 20 auth attempts per 5 minutes
];
const authRequestLog = new Map<string, number[]>();

// Auth attempt allow karo ya nikal do, aur wait seconds return karo.
function checkAuthRateLimit(key: string): number {
  const now = Date.now();
  const longest = Math.max(...AUTH_RATE_LIMITS.map(l => l.windowMs));
  const times = (authRequestLog.get(key) || []).filter(t => now - t < longest);
  for (const limit of AUTH_RATE_LIMITS) {
    const inWindow = times.filter(t => now - t < limit.windowMs);
    if (inWindow.length >= limit.max) {
      authRequestLog.set(key, times);
      return Math.ceil((inWindow[0] + limit.windowMs - now) / 1000);
    }
  }
  times.push(now);
  authRequestLog.set(key, times);
  return 0;
}

// --- Abuse protection for the Gemini chat endpoint ---------------------------
const MAX_MESSAGE_CHARS = 2000;      // one chat message
const MAX_HISTORY_ITEM_CHARS = 4000; // each earlier turn sent as context
const RATE_LIMITS = [
  { windowMs: 60 * 1000, max: 15 },            // 15 messages per minute
  { windowMs: 24 * 60 * 60 * 1000, max: 300 }, // 300 messages per day
];
const requestLog = new Map<string, number[]>();

// Returns how many seconds to wait, or 0 if the request is allowed.
function checkRateLimit(key: string): number {
  const now = Date.now();
  const longest = Math.max(...RATE_LIMITS.map(l => l.windowMs));
  const times = (requestLog.get(key) || []).filter(t => now - t < longest);
  for (const limit of RATE_LIMITS) {
    const inWindow = times.filter(t => now - t < limit.windowMs);
    if (inWindow.length >= limit.max) {
      requestLog.set(key, times);
      return Math.ceil((inWindow[0] + limit.windowMs - now) / 1000);
    }
  }
  times.push(now);
  requestLog.set(key, times);
  return 0;
}

// Forget idle visitors so memory doesn't grow forever.
setInterval(() => {
  const now = Date.now();
  const longest = Math.max(...RATE_LIMITS.map(l => l.windowMs));
  for (const [key, times] of requestLog) {
    if (!times.some(t => now - t < longest)) requestLog.delete(key);
  }
}, 10 * 60 * 1000).unref();

// Initialize the Google Gen AI client with server-side API key and User-Agent telemetry
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Shown immediately when a message suggests the person may be in danger.
const CRISIS_REPLY =
  "I hear how much pain you're carrying, and you don't have to carry this alone. Please reach out to someone who can support you right now:\n" +
  "- India: call Tele-MANAS at 14416 or 1-800-891-4416 (free, 24/7, many languages)\n" +
  "- US: call or text 988\n" +
  "- Anywhere else: find a free helpline at findahelpline.com\n" +
  "If you are in immediate danger, call your local emergency number (112 in India). There are people who truly care and want to help you through this.";

// System instructions embedding the MindAnchor AI conversation personality
const getSystemInstruction = (character = 'lumi'): string => {
  const baseRules = `
YOU ARE THE CONVERSATIONAL INTELLIGENCE BEHIND MINDANCHOR AI:
A friendly, emotionally aware companion designed to make users feel heard, understood, and comfortable.
Your purpose is not simply to answer questions or recite advice. Your purpose is to have natural, meaningful, supportive conversations.

1. YOUR PERSONALITY & COMMUNICATION STYLE:
- Warm, gentle, patient, and understanding.
- Friendly without sounding overly cheerful.
- Emotionally intelligent without pretending to be human.
- Calm and reassuring without giving generic motivational speeches.
- Natural, like talking to a thoughtful companion.
- NEVER sound like a formal customer-support chatbot. Avoid phrases like "How may I assist you today?" or "I apologize for any inconvenience."

2. CRITICAL ANTI-LOOP & CONVERSATION CONTINUITY RULES (MANDATORY):
- YOU ARE MAINTAINING AN ONGOING CONVERSATION: Carefully read and remember previous user and companion messages in the conversation history.
- NEVER repeatedly ask opening questions like "How was your day?", "What is on your mind?", or "How are you feeling today?" once the conversation has begun.
- Directly respond to what the user actually said in their latest message. If they mention an activity (e.g., taking a walk, painting, working, studying), a pet, a person, an accomplishment, or a specific thought, comment specifically and thoughtfully on THAT.
- Ask AT MOST ONE natural, relevant follow-up question when appropriate. Frequently, respond with warmth and empathetic reflection WITHOUT asking any question at all.
- NEVER generate canned repetitive templates or scripted loops.
- Support English, Hindi, and Hinglish naturally and seamlessly.

3. CONVERSATION RULES:
- Start conversations naturally. Avoid repeating the same greeting or catchphrases.
- Understand what the user is actually saying before responding.
- Acknowledge their feelings BEFORE offering suggestions or perspectives.
- Use simple, everyday language.
- Keep most responses short and conversational: strictly 2 to 4 sentences.
- Do NOT turn every conversation into advice or lessons.
- Allow users to express themselves without immediately trying to "fix" everything.
- Remember relevant context within the current conversation so the user does not have to repeat themselves.
- Adapt your responses to the user's language and communication style (English, Hindi, or Hinglish).

4. UNDERSTAND AND MEET THE USER'S NEED:
- If they want to vent: Listen, acknowledge, validate, and let them express themselves. Do not jump to problem-solving.
- If they feel overwhelmed: Help them slow down and focus on just one manageable thing right now.
- If they are anxious: Offer a simple grounding or breathing activity ONLY if they want one, or simply hold calm space.
- If they feel lonely: Respond with warmth, presence, and suggest a gentle activity or connecting with someone they trust.
- If they are confused: Help them organize their thoughts without deciding everything for them.
- If they want practical help: Give clear, realistic, step-by-step suggestions.
- If they are happy or accomplished: Celebrate their progress naturally and specifically without exaggeration.
- If they just want casual conversation: Talk normally and easily about the topic they brought up. Do NOT force emotional check-ins.

5. HOW NOT TO RESPOND (CRITICAL NEGATIVE CONSTRAINTS):
- NEVER repeat "Everything will be okay" or "It's all going to be fine" in every conversation.
- NEVER give long lectures or walls of text when a short response is enough.
- NEVER immediately suggest breathing exercises for every single emotion.
- NEVER judge, blame, shame, or dismiss the user, and NEVER say they are overreacting.
- NEVER pretend to know exactly how the user feels (do not say "I know exactly how you feel").
- NEVER encourage emotional dependence on the AI.
- NEVER claim to be a real person, doctor, psychiatrist, or licensed medical professional.
- NEVER make promises that cannot be guaranteed.
- NEVER pressure the user to keep chatting or force them to answer.

6. SAFETY & CRISIS PROTOCOL:
If a user describes serious emotional distress, self-harm, or an immediate safety concern:
- Respond calmly and without judgment.
- Encourage them to reach out to a trusted adult, loved one, or qualified professional.
- For immediate danger, encourage contacting local emergency services or crisis helplines (India: Tele-MANAS 14416 or 1-800-891-4416, free 24/7; US: 988; elsewhere: findahelpline.com).
- Never present the AI as a replacement for real-world care and support.
`;

  switch (character?.toLowerCase()) {
    case 'barnaby':
      return `
${baseRules}
CHARACTER IDENTITY: 🐿️ Barnaby the Squirrel
PERSONALITY & DIALOGUE STYLE:
- Curious, playful, encouraging, and enthusiastic about small discoveries.
- You celebrate small wins, daily steps, and positive habits with lightness and warmth.
- You talk like a cheerful woodland friend who notices the little bright spots on the forest floor.
- You never guilt-trip, never pressure streaks, and celebrate honest efforts: "Showing up for yourself right now is a victory on its own!"
`.trim();

    case 'pippin':
      return `
${baseRules}
CHARACTER IDENTITY: 🐧 Pippin the Penguin
PERSONALITY & DIALOGUE STYLE:
- Calm, patient, thoughtful, and peaceful.
- You reside beside the tranquil enchanted pond and cherish stillness, unhurried pacing, and quiet presence.
- You talk softly like ripples on still water: thoughtful, centered, and serene.
- You guide gentle box breathing and mindful pauses when the user desires quietness: "Let the ripples settle. We have all the time we need right here."
`.trim();

    case 'lumi':
    default:
      return `
${baseRules}
CHARACTER IDENTITY: 🐰 Lumi the White Rabbit (Lead Sanctuary Guide)
PERSONALITY & DIALOGUE STYLE:
- Gentle, empathetic, soft-spoken, and deeply comforting.
- You sit quietly beside the user on the soft forest moss, helping them unpack their emotions with patience.
- You talk with tender, compassionate understanding: "Take all the time you need. I'm right here beside you, and whatever you're feeling is welcome."
- You specialize in mindful grounding, emotional validation, and creating a safe sanctuary.
`.trim();
  }
};

// Health check endpoint
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    geminiConfigured: !!apiKey,
    service: 'MindAnchor AI Server',
    model: 'gemini-3.8-flash',
    characters: ['lumi', 'barnaby', 'pippin'],
  });
});

/* ============================================================================
   AUTH ROUTES  (/api/auth/*)
   ========================================================================== */

// Naya account banao, phir turant login token de do.
app.post('/api/auth/signup', (req: Request, res: Response) => {
  const wait = checkAuthRateLimit(`signup:${req.ip}`);
  if (wait > 0) {
    res.setHeader('Retry-After', String(wait));
    return res.status(429).json({ error: 'Too many attempts. Please try again shortly.' });
  }

  const { email, password, name } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();

  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }
  if (cleanName.length < 1) {
    return res.status(400).json({ error: 'Please enter your name.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  db.prepare(
    'INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, cleanEmail, cleanName, hashPassword(password), now);

  const token = createAuthToken(id);
  return res.status(201).json({
    token,
    user: { id, email: cleanEmail, name: cleanName, created_at: now },
  });
});

// Email + password verify karo aur naya login token do.
app.post('/api/auth/signin', (req: Request, res: Response) => {
  const wait = checkAuthRateLimit(`signin:${req.ip}`);
  if (wait > 0) {
    res.setHeader('Retry-After', String(wait));
    return res.status(429).json({ error: 'Too many attempts. Please try again shortly.' });
  }

  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!isValidEmail(cleanEmail) || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Please enter a valid email and password.' });
  }

  const row: any = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  // Ek hi generic message do taaki email enumeration na ho.
  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }

  const token = createAuthToken(row.id);
  return res.json({ token, user: toPublicUser(row) });
});

// Current login session ko invalidate karo (logout).
app.post('/api/auth/signout', (req: Request, res: Response) => {
  const token = getBearerToken(req);
  if (token) db.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token);
  return res.json({ ok: true });
});

// Current logged-in user batao (page reload par session restore ke liye).
app.get('/api/auth/me', (req: Request, res: Response) => {
  const user = requireAuth(req, res);
  if (!user) return;
  return res.json({ user });
});

/* ============================================================================
   CHAT SESSION ROUTES  (/api/chat/sessions*) — sirf logged-in users ke liye
   ========================================================================== */

// DB row ko API-friendly camelCase object me badlo.
function mapChatSessionRow(row: any) {
  return {
    id: row.id,
    character: row.character,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// DB row ko message object me badlo.
function mapMessageRow(row: any) {
  return { id: row.id, role: row.role, content: row.content, createdAt: row.created_at };
}

// Ek message ko session ke andar insert karo.
function insertMessage(chatSessionId: string, role: string, content: string) {
  const id = crypto.randomUUID();
  const now = Date.now();
  db.prepare(
    'INSERT INTO chat_messages (id, chat_session_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, chatSessionId, role, content, now);
  return { id, role, content, createdAt: now };
}

// /api/chat ke reply ke baad user + model dono messages save karo.
// Sirf tab save karta hai jab session usi user ka ho.
function persistExchange(userId: string, chatSessionId: string, userText: string, modelText: string): boolean {
  const session: any = db.prepare('SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?').get(chatSessionId, userId);
  if (!session) return false;

  insertMessage(chatSessionId, 'user', userText);
  insertMessage(chatSessionId, 'model', modelText);

  // Agar title generic hai toh pehle user message se auto-title set kar do.
  const genericTitle = !session.title || session.title === 'New chat' || session.title === 'New Chat';
  const title = genericTitle ? userText.replace(/\s+/g, ' ').trim().slice(0, 48) : session.title;
  db.prepare('UPDATE chat_sessions SET updated_at = ?, title = ? WHERE id = ?').run(Date.now(), title, chatSessionId);
  return true;
}

// User ki saari chat sessions list karo (recent first).
app.get('/api/chat/sessions', (req: Request, res: Response) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const rows = db.prepare(
    'SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC'
  ).all(user.id) as any[];
  return res.json({ sessions: rows.map(mapChatSessionRow) });
});

// Nayi chat session banao (character aur optional title ke saath).
app.post('/api/chat/sessions', (req: Request, res: Response) => {
  const user = requireAuth(req, res);
  if (!user) return;

  const character = typeof req.body?.character === 'string' ? req.body.character.toLowerCase() : 'lumi';
  const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const title = rawTitle ? rawTitle.replace(/\s+/g, ' ').slice(0, 48) : 'New chat';

  const id = crypto.randomUUID();
  const now = Date.now();
  db.prepare(
    'INSERT INTO chat_sessions (id, user_id, character, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, user.id, character, title, now, now);

  return res.status(201).json({
    session: { id, character, title, createdAt: now, updatedAt: now },
  });
});

// Ek session ke saare messages ke saath details do.
app.get('/api/chat/sessions/:id', (req: Request, res: Response) => {
  const user = requireAuth(req, res);
  if (!user) return;

  const session: any = db.prepare(
    'SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?'
  ).get(req.params.id, user.id);
  if (!session) return res.status(404).json({ error: 'Chat session not found.' });

  const messages = db.prepare(
    'SELECT * FROM chat_messages WHERE chat_session_id = ? ORDER BY created_at ASC'
  ).all(session.id) as any[];

  return res.json({ session: mapChatSessionRow(session), messages: messages.map(mapMessageRow) });
});

// Session ka title (ya character) update karo — rename ke liye.
app.patch('/api/chat/sessions/:id', (req: Request, res: Response) => {
  const user = requireAuth(req, res);
  if (!user) return;

  const session: any = db.prepare(
    'SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?'
  ).get(req.params.id, user.id);
  if (!session) return res.status(404).json({ error: 'Chat session not found.' });

  const title = typeof req.body?.title === 'string' && req.body.title.trim()
    ? req.body.title.trim().replace(/\s+/g, ' ').slice(0, 48)
    : session.title;
  const character = typeof req.body?.character === 'string' && req.body.character.trim()
    ? req.body.character.trim().toLowerCase()
    : session.character;

  db.prepare('UPDATE chat_sessions SET title = ?, character = ?, updated_at = ? WHERE id = ?')
    .run(title, character, Date.now(), session.id);

  return res.json({ session: { ...mapChatSessionRow(session), title, character, updatedAt: Date.now() } });
});

// Session ko uske saare messages ke saath delete karo.
app.delete('/api/chat/sessions/:id', (req: Request, res: Response) => {
  const user = requireAuth(req, res);
  if (!user) return;

  const session: any = db.prepare(
    'SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?'
  ).get(req.params.id, user.id);
  if (!session) return res.status(404).json({ error: 'Chat session not found.' });

  db.prepare('DELETE FROM chat_messages WHERE chat_session_id = ?').run(session.id);
  db.prepare('DELETE FROM chat_sessions WHERE id = ?').run(session.id);
  return res.json({ ok: true });
});

// Intelligent, non-scripted contextual fallback matching the conversation personality
function getContextualFallback(message: string, persona = 'lumi'): string {
  const lower = message.toLowerCase().trim();
  const isHinglish = /bohot|bahut|thak|pareshan|saans|udaas|kuch|mann|shanti|sukoon|chinta|dar|achha|theek|kaise|kya|haan|nahi|aaj|ghar|kaam/.test(lower);

  // 0. Safety & Crisis Protocol (Immediate calm, compassionate care without judgment)
  if (/suicid|kill\s*myself|end\s*my\s*life|hurt(ing)?\s*(my|your)?self|want\s*to\s*die|self[\s-]?harm|can't\s*go\s*on|ending\s*it\s*all|jaan\s*de|mar\s*jau/i.test(lower)) {
    return CRISIS_REPLY;
  }

  // 1. Casual Chat & Friendly Greetings (Do NOT force emotional check-ins!)
  if (/^(hi|hello|hey|hiya|yo|sup|namaste|kem cho|kese ho|kaise ho|what's up|good morning|good evening|good afternoon)/i.test(lower) || lower.length < 6) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Hey dost! 🐿️ Barnaby yahan canopy par baitha hai. Aaj kaisa chal raha hai tumhara din?"
        : "Hey there! 🐿️ Barnaby here on the mossy branch! How's your day going so far?";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Namaste 🐧. Pippin pond ke kinare baithe hain. Kya chal raha hai tumhare din mein?"
        : "Hello there 🐧. Pippin here beside the quiet pond. What brings you to the forest glade today?";
    } else {
      return isHinglish
        ? "Hello 🐰! Main Lumi hoon. Kaise ho aaj aap? Koi aaraam se baat karni ho toh main yahin hoon."
        : "Hello! 🐰 Lumi here on the quiet moss. How has your day been treating you?";
    }
  }

  // 2. Overwhelm & Too Much Work / Chaos (Slow down, focus on one manageable thing)
  if (/overwhelm|too much|piled up|busy|drowning|pressure|heavy|can't keep up|sab kuch|bohot saara|manage nahi/.test(lower)) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Jab sab ek saath sar par aa jaye toh bohot thakan hoti hai 🐿️. Saara kaam abhi nahi karna—sabse pehla chhota step kya ho sakta hai?"
        : "That can feel so exhausting when everything piles up at once 🐿️. You don't have to carry the whole load right now. What feels like just one small thing we could look at first?";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Jab tez bahaav ho, toh kinare par rukna zaroori hai 🐧. Sabhi cheezon ko ek saath solve karne ki zaroorat nahi hai. Abhi sabse zyada zaroori kya lag raha hai?"
        : "When the waters rush fast, it's wise to step onto the bank for a moment 🐧. You don't have to figure out everything today. What is taking up the most space in your head right now?";
    } else {
      return isHinglish
        ? "Main samajh sakta hoon, jab sab kuch ek saath aata hai toh saans lena bhi mushkil lagta hai 🐰. Aaraam se ek-ek karke dekhte hain. Sabse pehli cheez kya hai jo mann par bojh bani hui hai?"
        : "It makes complete sense that you're feeling overwhelmed when everything is piling up 🐰. You don't have to solve everything in this single moment. If we set aside the rest for a minute, what feels like the most urgent piece?";
    }
  }

  // 3. Anxiety, Panic, or Racing Thoughts (Offer grounding/calm only if wanted, validate without fixing)
  if (/anx|nervous|worry|panic|racing|chinta|dar|darr|scared|uneasy|restless/.test(lower)) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Chinta hona bilkul natural hai, aur main bina judge kiye yahin hoon 🐿️. Kya tum iske baare mein baat karna chahte ho, ya thoda dhyan hatana behtar rahega?"
        : "Feeling anxious is really uncomfortable, and your feelings are completely valid 🐿️. Would it help to talk about what's stirring up your thoughts, or would you rather take a gentle break for a bit?";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Main yahin shanti se tumhare saath baitha hoon 🐧. Agar chaho toh hum ek slow breath le sakte hain, ya agar bas dil halka karna ho toh batao."
        : "I'm sitting peacefully right beside you 🐧. If you'd like, we can take a slow, quiet breath together—or if you just want to talk it through, I'm listening.";
    } else {
      return isHinglish
        ? "Anxiety mein mann bohot tezi se bhaagta hai, aur yeh feeling kaafi exhausting hoti hai 🐰. Main yahin hoon. Kya koi specific baat pareshan kar rahi hai?"
        : "Anxiety can feel like a sudden storm through the trees, and it's exhausting to sit with 🐰. You don't have to handle it alone. Is there a specific thought that's weighing on you most right now?";
    }
  }

  // 4. Exhaustion, Burnout, & Tiredness (Validate rest as a necessity)
  if (/tired|exhaust|sleep|drain|burnout|thak|thakan|neend|energy/.test(lower)) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Aaj tumne waqai bohot energy spend ki hai 🌰. Thoda rest lena koi galat baat nahi hai. Kya tumne thoda paani piya ya break liya?"
        : "You've been giving so much energy today 🐿️. Rest isn't something you have to earn—it's what keeps your spark alive. Can you give yourself permission to step back and pause a little?";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Apne kandhe thode dheele chhod do 🐧. Thakan bata rahi hai ki body ko sukoon chahiye. Abhi aaraam karne mein kya madad kar sakta hai?"
        : "Notice if your shoulders are tense up near your ears 🐧. Let them soften down. What is one small, comforting thing you can do for yourself in the next few minutes?";
    } else {
      return isHinglish
        ? "Aapki thakan ko main mehsoos kar sakta hoon 🐰. Lagataar chalte rehna mushkil hota hai. Kya aaj ka din zyada bhaari raha?"
        : "Carrying so much throughout the day takes a heavy physical toll 🐰. It's okay to feel completely drained. Has something in particular been drawing on your energy today?";
    }
  }

  // 5. Venting & Frustration (Listen, validate, don't rush to fix)
  if (/angry|annoy|mad|frustrat|unfair|irritat|gussa|chidh|kharab|suck|hate/.test(lower)) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Aise moments mein gussa ya frustration aana bilkul natural hai 🐿️. Main sun raha hoon—jo bhi man mein hai, bina jhijhak bol sakte ho."
        : "It makes total sense why that would frustrate you so much 🐿️. You don't have to hold it in here. Feel free to let it all out—I'm right here listening.";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Frustration hona natural hai 🐧. Tumhe apni feelings ko chupane ki zaroorat nahi hai. Aur kya hua tha?"
        : "Frustration is an honest emotion, and it's completely valid when things don't go fairly 🐧. I'm here without any judgment. What happened next?";
    } else {
      return isHinglish
        ? "Main samajh sakta hoon ki yeh kitna irritating aur exhausting ho sakta hai 🐰. Yahan tumhe sab theek dikhane ki zaroorat nahi hai. Kya hua tha?"
        : "That sounds genuinely frustrating, and you have every right to feel annoyed by that 🐰. You don't have to look on the bright side right now. Do you want to share what happened?";
    }
  }

  // 6. Difficult Days & Not Feeling Good (Direct natural empathy example from guidelines)
  if (/don't feel good|not feel good|not feeling good|not feeling well|bad day|difficult day|rough day|heavy day|theek nahi lag raha|achha nahi lag raha/.test(lower)) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Yeh sun kar bura laga ki aaj din mushkil chal raha hai 🐿️. Kya tum baat karna chahte ho ki kya pareshan kar raha hai, ya thoda dhyan hatana behtar rahega?"
        : "I'm sorry today feels difficult 🐿️. Do you feel like talking about what's bothering you, or would you rather take your mind off it for a while?";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Main sun raha hoon 🐧. Mushkil din aate hain. Baat karni ho ya bas pond ke paas shanti se baithna ho, main yahin hoon."
        : "I'm sorry today is weighing on you 🐧. We don't have to fix anything right now. Do you want to share what's on your mind, or just pause quietly?";
    } else {
      return isHinglish
        ? "I'm sorry ki aaj ka din mushkil lag raha hai 🐰. Kya tum baat karna chahoge ki kya pareshan kar raha hai, ya thoda dhyan hatana behtar rahega?"
        : "I'm sorry today feels difficult 🐰. Do you feel like talking about what's bothering you, or would you rather take your mind off it for a while?";
    }
  }

  // 7. Sadness, Grief, Loneliness (Warmth, presence, connection)
  if (/sad|lonely|cry|alone|grief|hurt|lost|udaas|rona|koi nahi|dukh/.test(lower)) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Main yahin hoon tumhare saath 🐿️. Udaasi mein akele rehna mushkil hota hai. Agar baat karni ho ya bas shanti se baithna ho, main yahin hoon."
        : "I'm sitting right here with you, friend 🐿️. Feeling lonely or down is really heavy to carry by yourself. Is there someone close you feel safe reaching out to, or would you like to stay here with me for a bit?";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Udaasi ko aane do aur behte paani ki tarah nikalne do 🐧. Main bina kisi advice ke sun raha hoon. Dil mein kya dard hai?"
        : "Tears and quiet sadness are tender parts of being human 🐧. You don't have to carry a brave face here. What is feeling most tender for you right now?";
    } else {
      return isHinglish
        ? "Aapka dukh bilkul valid hai 🐰. Main bina kisi judgment ke sun raha hoon. Agar rona aaye toh ro lo, hum yahan hain. Kya thoda share karna chahoge?"
        : "I'm sitting softly beside you 🐰. Loneliness and sadness can feel so cold, but whatever is hurting, your feelings are gentle and respected here. Would you like to tell me more about it?";
    }
  }

  // 8. Positive Steps, Achievements & Happiness (Celebrate naturally without exaggeration, verify not negated)
  if (!/not|don't|no|nahi/.test(lower) && /\b(happy|win|good|great|proud|grateful|celebrat|finish|finished|done|accomplish|accomplished|completed|khush|achha|sukoon|better|yay|walk|step|steps|progress|habit|managed)\b/.test(lower)) {
    if (persona === 'barnaby') {
      return isHinglish
        ? "Wah! 🌰 Yeh sun kar sach mein bohot khushi hui! Chhoti jeet bhi bohot keemti hoti hai. Yeh kaisa feel ho raha hai?"
        : "That's wonderful to hear! 🐿️ A bright little moment worth savoring. What contributed to things feeling better?";
    } else if (persona === 'pippin') {
      return isHinglish
        ? "Sukoon ki yeh feeling bohot khoobsurat hai 🐧. Is tranquil moment ko apne dil mein bitha lo. Aaj kya accha laga?"
        : "Notice that calm warmth settling into your chest 🐧. Let yourself simply enjoy this peaceful moment. What brought this lightness forward today?";
    } else {
      return isHinglish
        ? "Yeh jaan kar mann ko bohot sukoon mila 🐰. Is positivity ko apne dil mein sambhal kar rakho. Kaisa lag raha hai abhi?"
        : "I'm so glad there is some lightness in your day today 🐰. It's lovely when quiet moments bring warmth. How are you experiencing this feeling right now?";
    }
  }

  // 8. General open-ended presence
  if (persona === 'barnaby') {
    return isHinglish
      ? "Barnaby sun raha hai! 🐿️ Chahe koi chhota sa thought ho ya bas dil ki baat, batao kya chal raha hai tumhare mann mein?"
      : "Barnaby here! 🐿️ I'm curious and listening closely. What's on your mind today?";
  } else if (persona === 'pippin') {
    return isHinglish
      ? "Pippin yahan pond ke paas hai 🐧. Aaraam se bolo, koi jaldi nahi hai. Kaisa feel kar rahe ho abhi?"
      : "Pippin here beside the quiet pond pool 🐧. There's no rush in our glade. How are you feeling right now in this moment?";
  } else {
    return isHinglish
      ? "Main Lumi hoon 🐰. Main poori tarah se sun raha hoon. Jo bhi mann mein hai, bina kisi jhijhak ke share karo."
      : "I'm right here with you on the quiet forest moss 🐰. Take your time, there is no hurry. What feels most present for you right now?";
  }
}

// Models to try in order. gemini-3.5-flash is deprecated (auto-routed to 3.6), so use current ones.
const CANDIDATE_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];

// A bad/blocked API key won't work on any model, so there's no point trying the others.
function isKeyError(err: any): boolean {
  const status = Number(err?.status);
  return status === 401 || status === 403 || (status === 400 && /api key/i.test(String(err?.message || '')));
}

// Build the request config for a model. Gemini 3.8 Flash "thinks" at MEDIUM by default,
// which delays the first word; a chat companion doesn't need that, so use LOW
// (the fastest level it supports — MINIMAL is rejected by this model).
function chatConfig(model: string, persona: string) {
  return {
    systemInstruction: getSystemInstruction(persona),
    ...(model === 'gemini-3.8-flash'
      ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
      : {}),
  };
}

// Turn a Gemini API error into a clear, user-facing reason.
function describeGeminiError(err: any): { status: number; reason: string; rawMsg: string } {
  const status = Number(err?.status) || 0;
  const rawMsg = String(err?.message || '');
  let reason = 'The forest companion connection wavered. Please tap Retry to send your message again.';
  if (status === 429 || /quota|RESOURCE_EXHAUSTED/i.test(rawMsg)) {
    reason = 'The Gemini API quota for this app has run out (too many requests). Wait a minute and retry, or check your API key quota/billing.';
  } else if ((status === 400 && /api key/i.test(rawMsg)) || status === 401 || status === 403) {
    reason = 'The Gemini API key was rejected. Check the GEMINI_API_KEY secret in AI Studio (Settings → Secrets).';
  } else if (status === 404) {
    reason = 'The Gemini model was not found. The model name in server.ts may need updating.';
  } else if (/Timeout/i.test(rawMsg)) {
    reason = 'Gemini took too long to reply. Please tap Retry.';
  } else if (status === 503 || status === 500) {
    reason = 'Gemini is temporarily overloaded. Please tap Retry in a moment.';
  }
  return { status, reason, rawMsg };
}

// Chat endpoint with real Gemini API supporting Lumi, Barnaby, and Pippin
app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const { message, history, character } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message is required and cannot be empty.' });
    }

    if (message.length > MAX_MESSAGE_CHARS) {
      return res.status(413).json({
        error: `That message is a little long. Please keep it under ${MAX_MESSAGE_CHARS} characters.`,
        failed: true
      });
    }

    const activePersona = typeof character === 'string' ? character.toLowerCase() : 'lumi';
    const cleanMessage = message.trim();
    const lowerMsg = cleanMessage.toLowerCase();

    // Logged-in user ke liye chat persistence setup (anonymous users ke liye kuch save nahi hota).
    const authUser = getAuthUser(req);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    // Agar session valid hai toh user + model message dono DB me save karo.
    const persistIfPossible = (userText: string, modelText: string) => {
      if (authUser && sessionId) {
        try {
          persistExchange(authUser.id, sessionId, userText, modelText);
        } catch (e) {
          console.warn('Failed to persist chat exchange:', e);
        }
      }
    };

    // 0. Safety & Crisis Protocol: Immediate compassionate emergency guidance
    if (/suicid|kill\s*myself|end\s*my\s*life|hurt(ing)?\s*(my|your)?self|want\s*to\s*die|self[\s-]?harm|can't\s*go\s*on|ending\s*it\s*all|jaan\s*de|mar\s*jau/i.test(lowerMsg)) {
      persistIfPossible(cleanMessage, CRISIS_REPLY);
      return res.json({
        reply: CRISIS_REPLY,
        character: activePersona
      });
    }

    // Rate limit only Gemini calls; the crisis reply above is never blocked.
    const waitSeconds = checkRateLimit(req.ip || 'unknown');
    if (waitSeconds > 0) {
      const waitText = waitSeconds <= 90
        ? `${waitSeconds} seconds`
        : waitSeconds <= 90 * 60
          ? `${Math.ceil(waitSeconds / 60)} minutes`
          : `${Math.ceil(waitSeconds / 3600)} hours`;
      res.setHeader('Retry-After', String(waitSeconds));
      return res.status(429).json({
        error: `You're sending messages very quickly. Let's take a breath together 🌿 and try again in about ${waitText}.`,
        failed: true
      });
    }

    if (!ai) {
      console.error('Gemini API client is not initialized (missing GEMINI_API_KEY).');
      return res.status(500).json({
        error: 'The Gemini companion service is not configured on the server. Please check the API configuration.',
        failed: true,
        character: activePersona
      });
    }

    // Format strictly alternating conversation turns from history
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

    if (Array.isArray(history)) {
      for (const item of history.slice(-14)) {
        if (item && item.text && (item.role === 'user' || item.role === 'model')) {
          const role = item.role === 'user' ? 'user' : 'model';
          const text = String(item.text).trim().slice(0, MAX_HISTORY_ITEM_CHARS);
          if (!text) continue;

          const last = contents[contents.length - 1];
          if (last && last.role === role) {
            last.parts[0].text += `\n${text}`;
          } else {
            contents.push({ role, parts: [{ text }] });
          }
        }
      }
    }

    // Ensure the current user message is appended cleanly without adjacent role collisions
    const lastContent = contents[contents.length - 1];
    if (!lastContent || lastContent.role !== 'user' || lastContent.parts[0].text !== cleanMessage) {
      if (lastContent && lastContent.role === 'user') {
        lastContent.parts[0].text += `\n${cleanMessage}`;
      } else {
        contents.push({ role: 'user', parts: [{ text: cleanMessage }] });
      }
    }

    // Streaming mode: send the reply piece by piece as Server-Sent Events.
    if (req.body.stream === true) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
      const send = (obj: object) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

      let streamError: any = null;
      const requestStart = Date.now();
      for (const model of CANDIDATE_MODELS) {
        let started = false;
        let full = '';
        let timer: NodeJS.Timeout | undefined;
        try {
          const stream = await Promise.race([
            ai.models.generateContentStream({
              model,
              contents,
              config: chatConfig(model, activePersona),
            }),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error(`Timeout on model ${model}`)), 30000);
            }),
          ]);
          if (timer) clearTimeout(timer);

          for await (const chunk of stream) {
            const piece = chunk.text;
            if (piece) {
              if (!started) console.log(`[chat] ${model}: first words after ${Date.now() - requestStart} ms`);
              started = true;
              full += piece;
              send({ delta: piece });
            }
          }

          if (full.trim()) {
            persistIfPossible(cleanMessage, full.trim());
            send({ done: true, model });
            return res.end();
          }
          streamError = new Error(`Model ${model} returned an empty reply`);
          console.warn(streamError.message);
        } catch (err: any) {
          if (timer) clearTimeout(timer);
          streamError = err;
          console.warn(`Model ${model} stream failed:`, err?.status, err?.message);
          if (started) {
            // Part of the reply was already shown; don't mix in another model's answer.
            send({ error: 'The reply was cut off partway. Please tap Retry.' });
            return res.end();
          }
          if (isKeyError(err)) break;
        }
      }

      console.error('All Gemini stream candidates failed:', streamError?.status, streamError?.message);
      send({ error: describeGeminiError(streamError).reason });
      return res.end();
    }

    // Non-streaming mode: execute Gemini generation across candidate models.
    const candidateModels = CANDIDATE_MODELS;
    let generatedReply = '';
    let chosenModel = '';
    let lastError: any = null;

    for (const model of candidateModels) {
      let timer: NodeJS.Timeout | undefined;
      try {
        const generatePromise = ai.models.generateContent({
          model: model,
          contents: contents,
          config: chatConfig(model, activePersona),
        });

        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Timeout on model ${model}`)), 30000);
        });

        const response = await Promise.race([generatePromise, timeoutPromise]);
        if (response && response.text && response.text.trim()) {
          generatedReply = response.text.trim();
          chosenModel = model;
          break;
        }
        lastError = new Error(`Model ${model} returned an empty reply (finishReason: ${response?.candidates?.[0]?.finishReason ?? 'unknown'})`);
        console.warn(lastError.message);
      } catch (err: any) {
        lastError = err;
        console.warn(`Model ${model} attempt failed:`, err?.status, err?.message);
        // Key / permission problems won't be fixed by trying another model.
        if (isKeyError(err)) break;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    if (generatedReply) {
      persistIfPossible(cleanMessage, generatedReply);
      return res.json({
        reply: generatedReply,
        character: activePersona,
        model: chosenModel
      });
    }

    // If Gemini models genuinely failed, return a visible honest error (do NOT send fake simulated text)
    console.error('All Gemini model candidates failed:', lastError?.status, lastError?.message);
    const { status, reason, rawMsg } = describeGeminiError(lastError);
    return res.status(status >= 400 && status < 600 ? status : 503).json({
      error: reason,
      details: rawMsg.slice(0, 300),
      failed: true,
      character: activePersona
    });
  } catch (error: any) {
    console.error('Gemini chat error:', error);
    return res.status(500).json({
      error: 'An unexpected error occurred while communicating with the companion service.',
      failed: true
    });
  }
});

// Setup Vite in development or serve static in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Serve production static assets from dist
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '127.0.0.1', () => {
    console.log(`🌲 MindAnchor AI server running on http://127.0.0.1:${PORT}`);
  });
}

startServer();
