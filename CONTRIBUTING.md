# Contributing to Behördenpost Desktop

Thanks for helping. This app helps people in Germany understand official letters and reply on time, so correctness and privacy matter more than features. Please read this page before opening a pull request.

## Ways to help

- Pick an issue labelled [`good first issue`](../../labels/good%20first%20issue) or [`help wanted`](../../labels/help%20wanted).
- Report a bug, with steps to reproduce, your OS and the provider you used.
- Test the app with your model setup (Ollama model, API provider, Claude Code version) and report what works.
- Improve the prompts with evidence: show a letter type where the analysis was wrong, and a change that fixes it.
- Translate the interface (see the i18n issue).

Before you start on anything larger than a small fix, comment on the issue so we can agree on the approach.

## Never share real letters

Official letters contain names, addresses, tax numbers, IBANs and health or residence information. **Do not paste real letters, screenshots or app data into issues, pull requests or test fixtures.** Use invented data (Max Mustermann, Musterstraße 1, 10115 Berlin, Steuernummer 12/345/67890) and redact everything else.

## Development setup

Requirements: Node.js 22 and Git. For local testing of models, optionally Ollama or LM Studio.

```
git clone https://github.com/adoleaa/behoerdenpost-desktop
cd behoerdenpost-desktop
npm install
npm start      # run the app
npm test       # run the test suite
```

On Linux without a display, the end-to-end smoke test runs with:
```
xvfb-run -a node_modules/electron/dist/electron --no-sandbox test/electron-smoke.js
```

## Project layout

| Path | What it is |
|---|---|
| `src/main/main.js` | Electron main process: window, IPC, notifications, export dialogs |
| `src/main/providers.js` | AI providers: Claude Code CLI, Anthropic, OpenAI-compatible, Ollama, LM Studio |
| `src/main/store.js` | Local data file, 7 daily backups, API keys via the OS keychain |
| `src/main/notify.js` | Deadline reminder logic (pure, tested) |
| `src/main/exporter.js` | Word and PDF export of replies |
| `src/main/preload.js` | The only bridge between the page and the main process (`window.api`) |
| `src/renderer/` | The interface: `index.html`, `styles.css`, `app.js` (vanilla JS, no framework) |
| `src/renderer/vendor/` | pdf.js 3.11.174 (Apache 2.0), loaded locally so the app works offline |
| `test/` | Node tests with mock servers, a jsdom UI test and an Electron smoke test |

## Rules for changes

- **Security:** keep `contextIsolation`, `sandbox` and the Content Security Policy. The page must not get Node access. New main-process features go through `preload.js` with a narrow, validated API.
- **Privacy:** nothing is sent anywhere except to the provider the user chose for that step. No analytics, telemetry or remote fonts. Private mode must block every non-local provider.
- **API keys** stay in `store.js` secrets (OS keychain) and must never be written to the data file, logs or exports.
- **Claude subscriptions:** the app may only use a Claude Pro/Max subscription by running the official `claude` CLI. Do not add code that reads, copies or reuses Claude Code's OAuth tokens or offers a Claude.ai login; Anthropic's terms do not allow it.
- **Prompts** must keep the rules that protect users: no invented dates, amounts or reference numbers, word-for-word `source_quote`, estimates marked as estimates, and the high-stakes warning.
- **No new runtime dependencies** without a good reason. The renderer stays framework-free.
- **Writing style:** plain English, short sentences, no em dashes.
- Add or update tests for what you change, and run `npm test` before you push.

## Pull requests

1. Fork the repo and create a branch from `main`.
2. Keep each pull request focused on one issue.
3. Fill in the pull request template, including how you tested it.
4. CI runs the tests and builds the Windows and macOS installers on every push to `main`.

## Releases

The maintainer bumps `version` in `package.json` and pushes to `main`. GitHub Actions builds the installers and publishes the release.

## Licence

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
