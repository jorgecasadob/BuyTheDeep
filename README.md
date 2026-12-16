# BUY — Investment intelligence

Mobile-first stock research application. Initial project in JavaScript, React,
Vite and Tailwind CSS. This is a development foundation, not a live screener.

## Run locally

Requires Node.js 22.12+ (a maintained LTS version is recommended) and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Verify the production build and code checks:

```sh
npm run lint
npm run build
npm run preview
```

## Structure

```
src/
  components/    React UI components
  config/        provisional strategy settings
  App.jsx        responsive scanner shell
  index.css      styling and design tokens
server/          planned Express backend; environment template
docs/            strategy and milestones
```

## GitHub

Create an empty **private** repository called `buy-app`. From this folder, run
the following if this is an extracted archive (rather than a clone):

```sh
git init -b main
git add .
git commit -m "Initialise BUY React application"
git remote add origin https://github.com/YOUR-USERNAME/buy-app.git
git push -u origin main
```

Use GitHub's authentication process; do not put passwords or API tokens in source
files. If using the GitHub CLI instead, authenticate with `gh auth login`, then,
after the initial commit, run `gh repo create buy-app --private --source=. --remote=origin --push`
in place of the last two commands. Choose only one method.

## Roadmap

- M0: private GitHub repository and source structure (local Git ready; remote pending).
- M1: responsive React/Vite scaffold.
- M2: prove provider connection with a single ticker from a server-side Express API.
- M3: implement and test the screening engine.
- M4: validate the strategy via point-in-time backtests.
- M5: build company details and full scanner dashboard.
- M6: authentication, persistence and alerts.
- M7: private beta, then PWA installation support.
- M8: monetisation and native mobile distribution if validated.

See `docs/strategy.md` for current assumptions. Do not rely on this application
for investment decisions. Commercial data rights and applicable financial
regulations must be addressed before public distribution.
