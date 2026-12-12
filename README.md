# Deadline Copilot

Mail ya text paste karo. App deadlines, registration dates aur links nikaalta hai, sorted dashboard dikhata hai, aur `.ics` calendar file export karne deta hai.

## Setup (local)
1. `npm install`
2. Optional: `LLM_API_KEY` set karo (Groq free-tier key). Bina key ke fallback parser chalta hai.
3. `npx vercel dev` (serverless `/api/extract` ke saath chalata hai)

## Deploy (Vercel Hobby)
1. Vercel par is repo ko import karo, Framework: Vite.
2. Environment variable `LLM_API_KEY` add karo (server-side only).
