# Deadline Copilot

Mail ya text paste karo. App deadlines, registration dates aur links nikaalta hai, sorted dashboard dikhata hai, aur `.ics` calendar file export karne deta hai.

**Live demo:** https://deadline-copilot-phi.vercel.app/

## Problem

Hackathon, college aur internship ki mails mein registration dates, submission deadlines aur links bikhre hote hain. Students inhe manually dhoondhte hain, aur deadlines miss ho jaati hain.

## Solution

Mail ya text paste karo, aur **Extract** dabao. App:

- LLM (Groq) se deadlines, links aur submission type nikaalta hai
- LLM fail ho ya key na ho to regex fallback parser se chalta hai
- Items ko date ke hisaab se sort karke "days left" dikhata hai
- Har item ko `.ics` calendar file ke roop mein download karne deta hai
- Edit, delete aur type filter (Registration, Submission, Event) deta hai
- Data sirf browser localStorage mein rehta hai, server par kuch store nahi hota

## Screenshots

| | |
|---|---|
| ![Extract](docs/01-extract.png) | ![Deadlines list](docs/02-deadlines.png) |
| ![ICS download](docs/03-ics-download.png) | ![Google Calendar import](docs/04-gcal-import.png) |

## Tech stack

- Frontend: React, Vite, TypeScript, Tailwind CSS
- Backend: Vercel Serverless Function (`api/extract.ts`)
- LLM: Groq (`openai/gpt-oss-120b`)
- Fallback: regex parser (`src/lib/fallbackParser.ts`)
- Calendar: RFC 5545 `.ics` generator (`src/lib/ics.ts`)
- Storage: localStorage

## Project structure

    api/extract.ts              Serverless API (LLM + fallback)
    src/App.tsx                 Main UI
    src/main.tsx                Entry point
    src/index.css               Tailwind + fonts
    src/lib/types.ts            Item types
    src/lib/fallbackParser.ts   Regex extraction
    src/lib/ics.ts              .ics generation and download

## Local setup

1. `npm install`
2. Optional: `LLM_API_KEY` set karo (Groq key). Bina key ke fallback parser chalta hai.
3. `npx vercel dev` (serverless `/api/extract` ke saath chalata hai)

## Deploy (Vercel)

1. Is repo ko Vercel par import karo, Framework: **Vite**, Root Directory: blank.
2. Environment Variable add karo: `LLM_API_KEY` (server-side only, optional).
3. Deploy karo.

## API

`POST /api/extract`

Request:

    { "text": "string (max 5000 characters)" }

Response:

    {
      "items": [
        {
          "title": "string",
          "type": "registration | submission | event | other",
          "date": "YYYY-MM-DD",
          "time": "HH:mm or null",
          "link": "url or null",
          "source": "llm | fallback"
        }
      ],
      "warning": "optional message"
    }

Errors: `400` (empty ya 5000 characters se zyada input), `405` (sirf POST).

## Security and privacy

- API key sirf server-side environment variable mein rehti hai, frontend bundle mein nahi.
- Input 5000 characters tak limited hai.
- Koi personal data server par store nahi hota.

## Team

Team SANT, Hackday Dec (TrishulX), 12 Dec 2026.
