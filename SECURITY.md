# Security policy

Behördenpost Desktop handles sensitive personal documents and API keys, so security reports are very welcome.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting instead: the **Security** tab of this repository, then **Report a vulnerability**. Include steps to reproduce, the version and your OS. You should get a first answer within 7 days.

## In scope

- Ways for a letter, PDF or model answer to run code, reach Node.js or escape the renderer sandbox
- API keys leaking into the data file, logs, exports or other processes
- Data being sent to a provider other than the one chosen, or Private mode not blocking a remote provider
- Problems in how the app starts the Claude Code CLI

## Out of scope

- Model answers that are wrong. Please report those as normal bugs, without real personal data.
- Unsigned installers. That is a known limitation (see the README).

## Supported versions

Only the latest release gets fixes.
