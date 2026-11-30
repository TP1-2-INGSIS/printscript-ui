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

## Delivery and releases

Images are published to `ghcr.io/tp1-2-ingsis/printscript-ui` by the `docker` job of `.github/workflows/ci.yaml` (build once, deploy many):

1. **PRs target `dev`.** A push to `dev` runs the tests, builds `:dev-<sha7>` and `:dev`, and deploys `:dev-<sha7>` to the dev VM.
2. **Promotion to prod = fast-forward `master` to `dev`**, so the commit SHA is the same one that was tested in dev:

   ```bash
   git fetch origin
   git push origin origin/dev:master   # rejected if it is not a fast-forward
   ```

   The `master` pipeline runs the tests again, re-tags the existing `:dev-<sha7>` as `:<sha7>` and `:latest` **without rebuilding**, and deploys `:<sha7>` to prod. If `:dev-<sha7>` does not exist (a hotfix committed straight to `master`), it emits a warning and builds the image as before. A GitHub PR merge (merge, squash or rebase) creates a new commit, so it always rebuilds; use the fast-forward push above.

3. **Deploy:** `docker service update --detach=false` waits until Swarm converges; the job fails with an error if the update fails or the service ends rolled back (`rollback_completed`).

The image is environment-agnostic: dev and master build with the same arguments (the `VITE_AUTH0_*` repository secrets, the optional `VITE_AUTH0_SCOPE` repository variable and `VITE_BACKEND_URL=/api`), and the Auth0 `redirect_uri` and the WebSocket host come from `window.location` at runtime. This relies on dev and prod sharing the same Auth0 tenant, application and API (both origins must be allowed callback, logout and web origins). If prod ever needs different Auth0 values, the dev image can no longer be promoted as is.

**Releases (SemVer):** set `version` in `package.json` (via a PR to `dev`), promote it to `master`, then tag the `master` commit:

```bash
git tag -a v1.1.0 -m "v1.1.0" <master-commit>
git push origin v1.1.0
```

`.github/workflows/release.yml` checks that the tagged commit is on `master`, re-tags the image `:<sha7>` as `:1.1.0` (it fails if `:<sha7>` was never published) and creates the GitHub release with generated notes (categories in `.github/release.yml`).

## Content Security Policy

The edge nginx (snippet-searcher-infra) sends the CSP; this image sends none. What the production bundle needs at runtime (keep this list up to date when adding a CDN, font, image host or iframe):

| Directive     | Value                                        | Why                                                                                                                                                   |
| ------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `script-src`  | `'self'`                                     | One module script from `/assets/`; `index.html` has no inline scripts and nothing uses `eval`                                                         |
| `style-src`   | `'self' 'unsafe-inline'`                     | MUI/emotion inject `<style>` tags at runtime (a nonce would need per-request HTML rewriting and an emotion cache with that nonce)                     |
| `img-src`     | `'self'` + avatar hosts                      | `/vite.svg` and the Auth0 `user.picture`: `s.gravatar.com` (redirects to `cdn.auth0.com`), `*.googleusercontent.com`, `avatars.githubusercontent.com` |
| `font-src`    | `'self'`                                     | No web fonts (system font stack)                                                                                                                      |
| `connect-src` | `'self' wss://<host> https://<AUTH0_DOMAIN>` | `fetch` to `/api`, WebSockets `/api/snippets/{id}/run` and `.../tests/{id}/run`, Auth0 `/oauth/token`                                                 |
| `frame-src`   | `https://<AUTH0_DOMAIN>`                     | Silent authentication: hidden iframe to `/authorize?prompt=none` (`response_mode=web_message`; no refresh tokens are used)                            |

The redirects to `/authorize` and `/v2/logout` are top-level navigations (not restricted by CSP). No web workers, `blob:` scripts or `data:` URIs are used (the Auth0 SDK only starts a `blob:` worker with `useRefreshTokens`, which is off). The app must never be framed: `frame-ancestors 'none'` and `X-Frame-Options: DENY` are safe (the silent-auth iframe is Auth0's page, framed by the app, not the other way around). zod probes `new Function('')` once to decide whether to use its JIT; under a CSP without `'unsafe-eval'` that logs one violation and zod falls back to its interpreter.

## Backend error messages

The UI shows the backend's own message, so errors such as the execution timeout (`422`, code `EXECUTION_TIMEOUT`, message `Tiempo de ejecución agotado (10 s)`) reach the user verbatim:

- **HTTP** (save, update from file, format, create, edit details): the `message` of the error body `{ error, message, details }`, plus the `details` list (line/column) when present.
- **WebSocket** (interactive run and test run): the `message` of the `{"type":"error"}` frame, or the `error.message` of a test `result`.
- **Async results** (`lintStatus` / `lastStatus` = `FAILED`): the snippet detail shows "Linting could not be completed" and the test panel marks the test as failed. The reason is shown too when snippet-service includes it in the optional fields `lintError` (snippet detail) and `lastError` (test view); without them only the status is shown.

## Auth0

The app uses [@auth0/auth0-react](https://www.npmjs.com/package/@auth0/auth0-react): every route requires a login, and every API call and WebSocket carries the access token. The configuration is read at **build time** (Vite inlines it in the bundle), from a `.env` file locally or from Docker build args in CI:

| Variable                    | Required | Purpose                                                                                                  |
| --------------------------- | -------- | -------------------------------------------------------------------------------------------------------- |
| `VITE_AUTH0_DOMAIN`         | yes      | Auth0 tenant (or custom) domain                                                                          |
| `VITE_AUTH0_CLIENT_ID`      | yes      | Client id of the SPA application                                                                         |
| `VITE_AUTH0_AUDIENCE`       | yes      | Identifier of the snippet-service API in Auth0                                                           |
| `VITE_AUTH0_SCOPE`          | no       | Scopes to request. Empty = `openid profile email read:snippets write:snippets`                           |
| `VITE_AUTH0_CACHE_LOCATION` | no       | `localstorage` keeps tokens across reloads (used by the Cypress job); anything else = `memory` (default) |

About the scopes (built in [src/utils/auth0Config.ts](src/utils/auth0Config.ts)):

- `openid profile email` are always requested, even with a custom `VITE_AUTH0_SCOPE`, because the navbar shows the user's name, email and picture.
- snippet-service checks `read:snippets` and `write:snippets` (first in report-only mode). Both must exist as **permissions of the API** in Auth0 (APIs > snippet-service > Permissions); scopes the API does not define are silently left out of the token. If RBAC is enabled on the API, the user also needs those permissions (directly or through a role).
- The Auth0 SDK caches tokens per audience + scope. The audience and scope are set once on the `Auth0Provider`, and `loginWithRedirect()` / `getAccessTokenSilently()` are always called without overriding them, so the login and every API call use the same cached token. Keep it that way: passing a different `authorizationParams.scope` to one call would trigger a separate token request.
- After changing the requested scopes, users with an existing session get a new token (with the new scopes) through silent authentication on their next load. Auth0 skips the consent prompt for first-party applications when the API allows skipping user consent (the default), except on `localhost`, where it always asks once.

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
