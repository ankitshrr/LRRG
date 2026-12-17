import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const app = express();
app.use(express.json({ limit: '25mb' }));

function requireApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to use AI generation.',
    });
    return false;
  }
  return true;
}

app.post('/api/lyrics-to-code', async (req, res) => {
  if (!requireApiKey(res)) return;

  try {
    const { lyrics, songTitle, duration = 16, drop = 8, language = 'en' } = req.body ?? {};
    if (typeof lyrics !== 'string' || !lyrics.trim()) {
      res.status(400).json({ error: 'Please paste song lyrics before converting.' });
      return;
    }

    const systemInstruction = `You convert song lyrics into poetic Python code for a 9:16 coding music video.
Follow these strict rules:
1. One sung phrase per line, maximum 35 characters per line (including indentation).
2. Preserve the exact spoken/sung word order.
3. Map meaning to Python syntax:
   - Song title or opening: def title(you):
   - Situation or scene: noun = "phrase"
   - Action: verb("object")
   - Feeling or condition: if condition(you):
   - Ongoing state: while state:
   - Soft ad-libs or hums: # comment...
   - Closing line: return "closing"
4. Use 4 spaces for single indentation, 8 spaces for nested lines.
5. The code does NOT need to execute in Python; it must look like clean Python and read like lyrics.
6. Spread start and end timestamps smoothly across the ${duration}s duration, placing the emotional climax/if-block right at the bass drop (${drop}s).`;

    const prompt = `Language: ${language === 'id' ? 'Indonesian' : 'English'}
Song title hint: ${songTitle || 'song'}
Duration: ${duration} seconds
Bass drop second: ${drop} seconds

Lyrics:
${lyrics.trim()}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            fileName: {
              type: 'string',
              description: 'Short snake_case Python filename ending in .py',
            },
            lines: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  code: {
                    type: 'string',
                    description: 'Poetic Python line, max 35 chars including indent',
                  },
                  start: {
                    type: 'number',
                    description: 'Start time in seconds',
                  },
                  end: {
                    type: 'number',
                    description: 'End time in seconds',
                  },
                },
                required: ['code', 'start', 'end'],
              },
            },
          },
          required: ['fileName', 'lines'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to convert lyrics with Gemini.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/transcribe-audio', async (req, res) => {
  if (!requireApiKey(res)) return;

  try {
    const { audioBase64, mimeType = 'audio/mp3', duration = 16, language = 'en' } = req.body ?? {};
    if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
      res.status(400).json({ error: 'Audio data is required for transcription.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: [
        {
          type: 'audio',
          mime_type: mimeType,
          data: audioBase64,
        },
        {
          type: 'text',
          text: `Listen closely to this ${duration.toFixed(1)}s audio clip (language: ${
            language === 'id' ? 'Indonesian' : 'English'
          }).
1. Transcribe the sung phrases with accurate start and end timestamps in seconds.
2. Convert each sung phrase directly into poetic Python code (max 35 chars per line, using def/assignment/call/if/while/#/return).
3. Estimate the exact second when the bass/drums drop or energy peaks (dropTime).`,
        },
      ],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            transcript: { type: 'string' },
            dropTime: { type: 'number' },
            lines: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  code: { type: 'string' },
                  start: { type: 'number' },
                  end: { type: 'number' },
                },
                required: ['code', 'start', 'end'],
              },
            },
          },
          required: ['transcript', 'dropTime', 'lines'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to transcribe audio with Gemini.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CodeBeat Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
