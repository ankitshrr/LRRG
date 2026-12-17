# CodeBeat Studio

Web app for creating 3D-style animated Python lyric videos synced to vocals and bass drops, with timeline editing, live preview, and Remotion template export.

## Prerequisites

- Node.js

## Setup

1. Install dependencies:
   ```bash
   npm install --legacy-peer-deps
   ```
2. Create a `.env` file and set your API key if using the lyric/audio conversion endpoints:
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
   The app runs at `http://localhost:3000`.

## Scripts

- `npm run dev` — start Express + Vite dev server
- `npm run build` — build production client bundle
- `npm run start` — run server
- `npm run lint` — run TypeScript type check
