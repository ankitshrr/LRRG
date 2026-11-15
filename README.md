# Lyriq (LRRG) — Lyrics Reel Maker

Create beat-synced lyric videos and vertical reels (9:16) for Instagram Reels, YouTube Shorts, and TikTok directly in the browser.

## Features

- **Audio & Lyric Recognition**: Supports Groq Whisper-large-v3 transcription, AudD audio fingerprinting, LRCLIB synced `.lrc` lookup, and manual `.lrc` / plain-text import.
- **Tap-to-Sync & Word Timing**: Align line timestamps in real time during playback and fine-tune word-level karaoke timings.
- **Visual Presets**:
  - **Spotify**: High-contrast active line tracking with centered top title and artist header.
  - **Apple Music**: Frosted karaoke syllable glow with depth-of-field blur and floating player sheet.
  - **Nothing OS**: Dot-matrix typography with reactive glyph accents.
  - **Vintage Vinyl**: Warm serif styling with analog tape aesthetics.
- **Dynamic Backgrounds & Colors**: Built-in gradient themes, custom image/video background uploads, and automatic text/highlight color detection.
- **Safe-Zone Overlays**: Preview with Instagram Reels and YouTube Shorts UI overlays.
- **Video & Subtitle Export**:
  - MP4 video export (H.264 + AAC 48kHz stereo) at 720p, 1080p, or 4K (24 / 30 / 60 fps).
  - Subtitle export in `.srt`, `.lrc`, `.vtt`, and `.json`.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Media & Rendering**: Canvas 2D, Web Audio API, WebCodecs / FFmpeg
- **Serverless API**: Vercel Edge Functions (`api/recognize.ts`, `api/finalize-video.ts`)

## Getting Started

### Prerequisites

- Node.js 18+
- `npm` or `pnpm`

### Installation

```bash
git clone https://github.com/ankitshrr/LRRG.git
cd LRRG
npm install
```

### Environment Variables (Optional)

Create a `.env.local` file for server-side API keys if deploying to Vercel:

```env
GROQ_API_KEY=your_groq_api_key
AUDD_API_TOKEN=your_audd_api_token
```

You can also enter your keys directly in the app settings (stored locally in your browser's `localStorage`).

### Development

```bash
npm run dev
```

### Production Build

```bash
npm run build
npm run preview
```

## Project Structure

```text
├── api/
│   ├── finalize-video.ts    # Server-side video finalization endpoint
│   └── recognize.ts         # Audio recognition & transcription proxy
├── public/                  # Static assets
├── scripts/
│   └── test-export.mjs      # Export validation script
├── src/
│   ├── components/          # UI components, TopBar, ReelPreview
│   ├── screens/             # Landing, Editor, Sync, Export
│   ├── services/            # Lyrics service & Canvas video renderer
│   ├── data.ts              # Types, presets, fonts, color helpers
│   ├── player.ts            # Audio playback & sync hook
│   └── App.tsx              # Main app coordinator
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## License

MIT
