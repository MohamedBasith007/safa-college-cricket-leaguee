# Cricket League Registration (Netlify Version)

This project replaces Google Apps Script (`Code_fixed.gs`), Google Sheets, and Google Drive with **Netlify Functions** and **Netlify Blobs** (built-in storage on Netlify).

## Folder Structure

- `public/index.html` — Your registration website & admin panel (updated to call `/api`)
- `netlify/functions/api.mjs` — Serverless backend API using `@netlify/blobs`
- `netlify.toml` — Netlify build & functions configuration
- `package.json` — Dependencies (`@netlify/blobs`)

## How to Deploy to Netlify

> **Important:** Do **not** use manual drag-and-drop on Netlify — drag-and-drop only uploads static HTML and will not install `package.json` or deploy `netlify/functions/api.mjs`.

### Method 1: Deploy via GitHub (Recommended)
1. Upload all files inside this folder to a new **GitHub** repository.
2. Go to [app.netlify.com](https://app.netlify.com) and click **Add new site → Import an existing project**.
3. Select your GitHub repository. Netlify will automatically detect `netlify.toml`.
4. Before or after deploying, go to **Site configuration → Environment variables** and add:
   - **Key:** `ADMIN_PASSWORD`
   - **Value:** Your chosen admin password (8+ characters recommended)
5. Trigger a deploy (or redeploy after adding `ADMIN_PASSWORD`). Your site will be live with working registration, image uploads, admin panel, and CSV export!

### Method 2: Deploy via Netlify CLI
```bash
npm install
npx netlify-cli login
npx netlify-cli deploy --build --prod
```
Then set `ADMIN_PASSWORD` in your Netlify site's **Environment variables**.

## What Changed From Google Apps Script
- `google.script.run` in `index.html` was replaced with `fetch('/api', ...)`.
- Google Sheets (`Teams`) was replaced with **Netlify Blobs** (`cricket-teams` store).
- Google Drive image uploads were replaced with **Netlify Blobs** (`cricket-images` store).
- The **Open Google Sheet** button in the admin panel was replaced with **Download CSV** (opens directly in Excel or Google Sheets).
- Admin passwords are checked using `ADMIN_PASSWORD` from Netlify environment variables (and stored as a SHA-256 hash when changed in the admin panel).
