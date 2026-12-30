# CleanAI

Checks process documents against standard operating procedures (SOPs) and highlights deviations.

## Features
- Upload text, JSON, YAML, PDF or image files (up to 25 MB)
- Text extraction from PDFs, with Tesseract OCR as a fallback
- AI extraction with Gemini, and a rule-based compliance report

## Stack
React, TypeScript, Vite, Tailwind CSS, Express, Gemini API, Tesseract.js

## Run locally
```bash
pnpm install
# create .env containing GEMINI_API_KEY=your_key (never commit it)
pnpm dev
```

## Credits
Initial scaffolding generated with Builder.io.
