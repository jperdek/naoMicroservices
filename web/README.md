# Web

React, TypeScript, Vite, Tailwind, shadcn/ui.

## Run

```sh
npm ci
npm run dev
```

Requests go to the backend through the Vite proxy (`vite.config.ts`), so the services must be running on ports 7000, 7001, 5000, 8000 and 9901, for example via Docker Compose from the repository root.

## Check

```sh
npm run lint
npm test
npm run build
```

`build` also runs the TypeScript check.

## Environment

- `VITE_API_BASE`: backend URL, empty means same origin.

LLM requests go through `voiceCommandAPI` at `/llm/completion`. Set `LLM_API_KEY` in the repository root `.env` (or the backend process environment). `LLM_API_BASE` and `LLM_MODEL` are optional backend settings. `/llm/status` reports only whether the backend is configured, without checking the provider. The frontend refreshes configuration before each LLM request; the AI badge also refreshes when it mounts and when the window gains focus. There is no periodic polling. A configured provider is shown as unverified until a completion succeeds. Completion failures update the badge immediately, and later requests can retry. The active badge describes the last successful completion, rather than continuous provider health. Without a configured key, the calorie estimate and exercise description are off and voice commands use keyword matching. No provider credentials are needed when building the web image.

## Structure

- `pages/`: one file per route.
- `components/ui/`: shared UI components.
- `components/layout/`: page and navigation.
- `components/editor/`, `components/exercise/`, `components/voice/`: feature components.
- `hooks/`: React hooks.
- `lib/`: API calls and helpers without UI.
