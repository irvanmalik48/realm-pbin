# Realm Pastebin

The fast, minimalist code snippet and text sharing service for the Realm platform. Built with Next.js, React, and Tailwind CSS, supporting automatic syntax highlighting, password-protected pastes, and instantaneous sharing.

---

## Features

- Code Editor: CodeMirror with line numbers, undo, tab indentation, drag-and-drop file loading, auto language detection, and keyboard shortcuts (`Ctrl+Enter` to save).
- Multi-Language Syntax Highlighting: Highlighting across 20+ programming languages powered by Shiki with dual GitHub Light and GitHub Dark themes.
- Password Protection & Encryption: Secure sensitive snippets using XChaCha20-Poly1305 encryption with Argon2id key derivation, handled by `realm-api`.
- Expiration Policies: Configurable snippet lifetimes (10 minutes to 30 days, or permanent).
- Burn After Reading: Pastes that are deleted after a single view. Visitors confirm before the view is used up, so link previews do not consume them.
- Terminal Support: Create and read pastes with `curl`, `wget` or HTTPie. Run `curl <site>` for usage.
- Line Highlighting & Permalinks: Click any line number to anchor and share a direct line link (`#L10`).
- Quick Actions: One-click clipboard copy, direct raw plaintext viewing, and file download.
- Duplicate & Fork: Edit a copy to modify existing snippets without overriding the original.
- Privacy-Preserving Analytics: Client-side telemetry tracker forwarding site domain to `realm-api`.
- Clean Styling & Dark Mode: Tailored dark and light themes with responsive layouts for mobile and desktop screens.
- Zero Login Required: Frictionless creation and instant viewing without mandatory account setup.

---

## Requirements

- Node.js 20 or later
- pnpm 10 or later
- A running instance of `realm-api`. In development, pastes fall back to an in-memory store without it.

---

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/irvanmalik48/realm-pbin.git
cd realm-pbin
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment variables

Copy the example configuration file and fill in your settings:

```bash
cp .env.example .env.local
```

Key settings to review:

- `NEXT_PUBLIC_SITE_URL`: Address of this website (for example, `http://localhost:3000`).
- `API_URL`: Address of the backend API server (for example, `http://localhost:8080`).
- `NEXT_PUBLIC_API_URL`: Public address of `realm-api` for client-side requests.

### 4. Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

| Variable                  | Description                                                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                | Environment mode (`development`, `production`, `test`)                                                                 |
| `NEXT_PUBLIC_ENVIRONMENT` | Public environment mode indicator (`development`, `production`, `test`)                                                |
| `NEXT_PUBLIC_SITE_NAME`   | Name shown in the page header and browser tab                                                                          |
| `NEXT_PUBLIC_SITE_URL`    | Public web address of the site (for example, `https://bin.irvanma.eu.org`)                                             |
| `API_URL`                 | Base URL of the backend API service (for example, `http://localhost:8080`)                                             |
| `NEXT_PUBLIC_API_URL`     | Public HTTP URL of `realm-api` for client-side requests                                                                |
| `GRPC_API_URL`            | gRPC address of `realm-api` (for example, `127.0.0.1:50051`). HTTP is used when it cannot be reached                   |
| `PBIN_CLIENT_ID`          | Client ID registered in `realm-api`, so its limits count visitors instead of this server. Optional                     |
| `PBIN_CLIENT_SECRET`      | Secret of that client. Server only, never use a `NEXT_PUBLIC_` name for it                                             |
| `PASTE_MEMORY_STORE`      | Set to `true` to let production builds keep pastes in memory when `realm-api` is unreachable. They are lost on restart |

---

## Privacy and Limits

- New pastes are unlisted: only people with the link can find them. API clients can send `"is_public": true` to have a paste listed.
- Page statistics do not include paste addresses.
- Each client can create 20 pastes, open 120, try 15 passwords, list pastes 30 times and send 60 page views per minute. Beyond that, requests get a `429` with `Retry-After`. Counts are kept in memory for each server instance.
- Clients are told apart by the last address in `X-Forwarded-For`. When self-hosting, run the site behind a reverse proxy that sets or appends to this header.

---

## Available Scripts

```bash
# Start local development server
pnpm dev

# Build production bundle
pnpm build

# Run production server
pnpm start

# Run linter and formatting checks
pnpm lint

# Run React Doctor health and performance audit
pnpm doctor

# Run unit tests
pnpm test

# Check TypeScript types
pnpm exec tsc --noEmit
```

---

## License

Licensed under the [Realm Collectives Community License (RCCL) Version 1.0](https://github.com/irvanmalik48/realm-pbin/blob/main/LICENSE).
