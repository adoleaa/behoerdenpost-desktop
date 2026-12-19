# Behördenpost Desktop

[![Build](https://github.com/adoleaa/behoerdenpost-desktop/actions/workflows/build.yml/badge.svg)](https://github.com/adoleaa/behoerdenpost-desktop/actions/workflows/build.yml) [![Latest release](https://img.shields.io/github/v/release/adoleaa/behoerdenpost-desktop)](https://github.com/adoleaa/behoerdenpost-desktop/releases/latest) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![Good first issues](https://img.shields.io/github/issues/adoleaa/behoerdenpost-desktop/good%20first%20issue)](https://github.com/adoleaa/behoerdenpost-desktop/labels/good%20first%20issue)

A desktop app for Windows and macOS that explains German official letters (Finanzamt, Krankenkasse, Jobcenter, landlord, court and more), tracks every deadline and payment, and drafts replies in correct formal German.

It runs on the AI model you choose:

| Provider | Cost | Privacy |
|---|---|---|
| **Claude Code** (your Pro/Max subscription) | Uses your Claude plan (see note below) | Letter sent to Anthropic |
| **Anthropic API key** | Pay per use | Letter sent to Anthropic |
| **OpenAI-compatible API** (OpenAI, OpenRouter, Mistral, Gemini, Groq, custom) | Pay per use | Letter sent to that provider |
| **Ollama** | Free | Stays on your computer |
| **LM Studio** | Free | Stays on your computer |

You can mix them per step (reading scans, explaining, writing replies, answering questions), and **Private mode** blocks every non-local model.

## Download

Get the latest installer from the [Releases page](../../releases/latest):

- **Windows:** `Behoerdenpost-x.y.z-win-x64.exe`
- **Mac with Apple Silicon (M1 to M4):** `Behoerdenpost-x.y.z-mac-arm64.dmg`
- **Mac with Intel:** `Behoerdenpost-x.y.z-mac-x64.dmg`

The installers are not signed with a paid developer certificate, so your system warns you the first time:

- **Windows:** SmartScreen shows "Windows protected your PC". Click **More info**, then **Run anyway**.
- **macOS:** drag the app to Applications. If macOS says the app "is damaged" or "cannot be opened", open Terminal and run:
  ```
  xattr -cr /Applications/Behoerdenpost.app
  ```
  Then open it again (right-click, Open, the first time).

## Set up a model

### Claude Code (your subscription)
1. Install Claude Code: see https://code.claude.com/docs/en/setup
   - macOS: `curl -fsSL https://claude.ai/install.sh | bash`
   - Windows PowerShell: `irm https://claude.ai/install.ps1 | iex`
2. Open a terminal, run `claude` once and sign in with your Claude account.
3. In the app: Settings, AI models, Claude Code, **Test connection**.

The app runs the official `claude` program in non-interactive mode (`claude -p`). Your login stays inside Claude Code; the app never reads or stores your token, and it removes `ANTHROPIC_API_KEY` from the environment so your subscription is used. Anthropic's terms do not allow other apps to use a subscription login directly, which is why this app goes through Claude Code itself. Anthropic decides how non-interactive Claude Code use counts against your plan; if a request is refused for usage reasons, the app shows Claude Code's message.

### Ollama (free, offline)
1. Install from https://ollama.com/download
2. Download a model that can read images and text:
   ```
   ollama pull qwen2.5vl:7b
   ```
   (about 6 GB on disk, needs roughly 8 GB of free memory). On a machine with 16 GB or more, larger models give better German and fewer missed deadlines.
3. In the app: choose Ollama, click **Show installed models**, pick the model, **Test connection**.

### LM Studio (free, offline)
Load a model in LM Studio, start the local server (Developer tab), then pick it in Settings.

### API keys
Keys are encrypted with the operating system keychain (Keychain on macOS, DPAPI on Windows) and are never written to the letters file.

## Features
- Drop in PDFs, photos or scans, paste a screenshot, or paste the text
- Plain-language explanation in 12 languages, German terms explained
- Every deadline and amount with the exact quote from the letter; calculated dates are marked as estimates
- Warning for high-stakes letters (tax assessments, enforcement, court, residence matters)
- Replies in formal German (DIN 5008 style) with translation, checklist and how to send; export to Word or PDF
- Ask questions about a letter
- Desktop notifications 7 days before, the day before, on the day, and when overdue (while the app is open)
- Local data with 7 daily backups; import and export compatible with the Behördenpost phone artifact in Claude

## Your data
Letters are stored only on your computer:
- macOS: `~/Library/Application Support/Behoerdenpost/data`
- Windows: `%APPDATA%\Behoerdenpost\data`

Only the step you run is sent to the model you chose.

Always check deadlines against the original letter.

## Contributing

Contributions are welcome, from first-timers too. Start with [CONTRIBUTING.md](CONTRIBUTING.md), then pick an issue labelled [`good first issue`](https://github.com/adoleaa/behoerdenpost-desktop/labels/good%20first%20issue) or [`help wanted`](https://github.com/adoleaa/behoerdenpost-desktop/labels/help%20wanted). Testing the app with your own model and filing a [model report](https://github.com/adoleaa/behoerdenpost-desktop/issues/new?template=provider_report.yml) also helps a lot.

Please never put real letters or personal data in issues or pull requests. Security problems go through [private reporting](SECURITY.md).

```
npm install
npm start          # run the app
npm test           # provider, storage, reminder and UI tests
npm run dist:mac   # build a .dmg (on a Mac)
npm run dist:win   # build an .exe (on Windows)
```

Every push to `main` builds both installers with GitHub Actions and attaches them to the release for the version in `package.json` (bump the version for a new release).

## Roadmap

See the [open issues](https://github.com/adoleaa/behoerdenpost-desktop/issues). Main themes: signed installers, a German interface and more languages, calendar export, offline OCR, auto-update, and a test set of invented sample letters to measure how well each model finds deadlines.

## Licence

[MIT](LICENSE). Bundles [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 under the Apache 2.0 licence (`src/renderer/vendor/PDFJS-LICENSE`).

Behördenpost is not affiliated with any German authority, with Anthropic, OpenAI, Ollama or LM Studio. It gives general information, not legal or tax advice.
