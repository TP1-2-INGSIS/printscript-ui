# Printscript UI

This is a React project using Vite and Node.js 20. This README will guide you on how to set up and start the project locally.

## Prerequisites

Before you begin, ensure you have met the following requirements:

- You have installed Node.js 20 or later
- You have installed npm

## Getting Started

To get a local copy up and running, follow these steps:

### 1. Fork this Repository in your github account

### 2. Clone the Repository

```bash
git clone https://github.com/your-username/printscript-ui.git
```

### 3. Navigate to the Project Directory

```bash
cd printscript-ui
```

### 4. Install Dependencies

```bash
npm install
```

### 5. Start the Development Server

```bash
npm run dev
```

This will start the Vite development server. You can now open your browser and navigate to http://localhost:5173/ to see the application running.

## Build production version

To use this UI in production you should use an optimized and static version, this command will generate this version in `dist` directory:

```bash
npm run build
```

## End-to-end tests (Cypress)

The specs in `cypress/e2e` cover the main flows (home and filters, add/edit/delete snippets, share, lint/format rules, test cases, interactive execution and test runs over WebSocket, read-only shared snippets).

- **Backend**: always stubbed with `cy.intercept` (see `cypress/support/backend.ts`), so no backend is needed. The app must be built/served with an absolute `VITE_BACKEND_URL` (default `http://localhost:8080/api`); nothing has to listen there. Override it for the specs with `CYPRESS_BACKEND_URL` if you use another URL.
- **WebSockets** (`/snippets/{id}/run` and `/snippets/{id}/tests/{id}/run`) cannot be intercepted by `cy.intercept`; the specs replace `window.WebSocket` with a fake (`cypress/support/fakeWebSocket.ts`) that replays the protocol frames.
- **Auth**: the real Auth0 Universal Login flow is used (`cy.login()` in `cypress/support/commands.ts`, built on `cy.session` + `cy.origin`). There is no auth bypass in the application code, so a **dedicated Auth0 test user** (a database-connection user without MFA, in the tenant used by `VITE_AUTH0_CLIENT_ID`) is required.

### Required configuration

| Variable                                                           | Purpose                                |
| ------------------------------------------------------------------ | -------------------------------------- |
| `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE` | Auth0 SPA config the app is built with |
| `CYPRESS_AUTH0_USERNAME`, `CYPRESS_AUTH0_PASSWORD`                 | Credentials of the Auth0 test user     |
| `CYPRESS_AUTH0_DOMAIN` (optional)                                  | Defaults to `VITE_AUTH0_DOMAIN`        |

The Auth0 application must allow `http://localhost:5173` as callback, logout and web origin (the same as local development).

### Run locally

Put the variables in your (git-ignored) `.env` (Cypress reads it through `dotenv`; the `CYPRESS_` prefix is optional there, e.g. `AUTH0_USERNAME`), then:

```bash
npm run dev          # terminal 1, serves http://localhost:5173
npm run cypress      # terminal 2, interactive runner
npx cypress run      # or headless
```

To type-check the specs: `npx tsc -p cypress`.

### CI

The `e2e` job in `.github/workflows/ci.yaml` builds the app, serves it with `vite preview` on port 5173 and runs Cypress headless (Chrome). Screenshots and videos are uploaded as artifacts when it fails. It needs the repository (or organization) secrets `CYPRESS_AUTH0_USERNAME`, `CYPRESS_AUTH0_PASSWORD`, `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID` and `VITE_AUTH0_AUDIENCE`; when any of them is missing (e.g. PRs from forks) the job is skipped with a `::notice::` instead of failing.

## Enable Auth0

This application uses https://www.npmjs.com/package/@auth0/auth0-react library for Auth0 integration, to enable it you need to change:

- Uncomment autologin in [App.tsx](src/App.tsx)
- Uncomment token retrieval for operations [queries.tsx](src/utils/queries.tsx)
- Create a `.env` file with the required env vars:

```
VITE_AUTH0_DOMAIN=<domain>
VITE_AUTH0_CLIENT_ID=<client_id>
VITE_AUTH0_AUDIENCE=<audience>
```

If you get 401 loop when getting token:

- Change application type in Auth0 to "Regular Web Application"
- In Application Settings > Credentials > "Authentication Method" select "None"

## Start working

1. Fork the Project
2. Do your magic

## Contributing

1. Create your Feature Branch in this repo (git checkout -b feature/AmazingFeature)
2. Commit your Changes (git commit -m 'Add some AmazingFeature')
3. Push to the Branch (git push origin feature/AmazingFeature)
4. Open a Pull Request

## Tasks

- [x] Integrate Auth0 UI and private routes
- [x] Integrate your endpoints to the UI (Create custom "SnippetOperations")
- [x] Dockerize
- [x] CI/CD
- [ ] Sockets*
