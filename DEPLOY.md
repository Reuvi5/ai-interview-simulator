# Deploying this

Target: a live HTTPS URL that any classmate can sign into. Allow about 35
minutes the first time. Four accounts are involved: Vercel, Neon (created from
inside Vercel), Google Cloud and OpenAI.

> **The one step people get wrong:** step 5.4. If the Google consent screen is
> left in **Testing**, only email addresses you add by hand can sign in, and
> every peer reviewer hits a wall. You must **publish** it. Because this app
> asks only for name, email and profile — all non-sensitive scopes — publishing
> needs no review from Google and takes one click.

---

## 1. Put the code somewhere Vercel can see it

Easiest path, and it gives you redeploy-on-push:

```bash
cd ai-interview-simulator
git init
git add -A
git commit -m "AI Interview Simulator v1"
gh repo create ai-interview-simulator --private --source=. --push
```

No `gh`? Create an empty private repo on github.com, then:

```bash
git remote add origin https://github.com/<you>/ai-interview-simulator.git
git branch -M main
git push -u origin main
```

`.gitignore` already excludes `.env*`, so no secret can be committed.

## 2. Create the Vercel project

1. Go to **vercel.com/new** and import the repository.
2. Leave every build setting alone — Next.js is detected.
3. Click **Deploy**. The first deploy will succeed but the site will say *"This
   deployment is not finished"* and list what is missing. That is expected: it
   has no environment variables yet.
4. Note your URL, e.g. `https://ai-interview-simulator-xxxx.vercel.app`. Call it
   **`YOUR_URL`** below.

## 3. Add the database

1. In the project: **Storage → Create Database → Neon (Serverless Postgres)**.
2. Accept the free plan and connect it to this project.
3. This sets `DATABASE_URL` for you. Nothing else to do — the app creates its own
   tables the first time it needs them.

## 4. Add audio storage (optional but recommended)

1. **Storage → Create → Blob**, connect it to the project.
2. This sets `BLOB_READ_WRITE_TOKEN`.

Skip this and answer audio is stored in Postgres instead. Everything still
works; you just use more of the database's half-gigabyte.

## 5. Create the Google sign-in client

1. Go to **console.cloud.google.com**, create a project (any name).
2. **APIs & Services → OAuth consent screen**.
3. Choose **External**. Fill in: app name (e.g. *Interview Simulator*), your
   email as support email, your email as developer contact. Save.
4. **Publish the app.** On the consent screen page, find **Publishing status:
   Testing** and click **Publish app**. Confirm. It should read **In
   production**. You will *not* be asked for verification, because the next step
   requests only non-sensitive scopes.
5. **Scopes:** leave them as they are. Do not add any. The app needs only
   `openid`, `email` and `profile`, which Auth.js requests automatically. Adding
   anything else triggers Google's verification review and blocks you for days.
6. **Credentials → Create Credentials → OAuth client ID → Web application.**
   - **Authorized JavaScript origins:**
     - `YOUR_URL`
     - `http://localhost:3000`
   - **Authorized redirect URIs:**
     - `YOUR_URL/api/auth/callback/google`
     - `http://localhost:3000/api/auth/callback/google`
7. Copy the **Client ID** and **Client secret**.

## 6. Get an OpenAI key

1. **platform.openai.com → API keys → Create new secret key.** Copy it; it is
   shown once.
2. **Billing → Add credit.** $10 is plenty — an interview costs roughly 5 to 15
   cents.

## 7. Set the environment variables

Generate a secret:

```bash
npx auth secret          # or: openssl rand -base64 32
```

In Vercel: **Settings → Environment Variables**. Add each of these to **all**
environments (Production, Preview, Development):

| Name | Value |
|---|---|
| `AUTH_SECRET` | the string you just generated |
| `AUTH_GOOGLE_ID` | the Google Client ID |
| `AUTH_GOOGLE_SECRET` | the Google Client secret |
| `OPENAI_API_KEY` | the OpenAI key |
| `TEAM_EMAILS` | your email, and your partner's, comma-separated |
| `INSTRUCTOR_EMAILS` | the instructor's email |
| `APP_TIMEZONE` | `America/New_York` |
| `DAILY_INTERVIEW_CAP` | `3` |
| `DAILY_GLOBAL_BUDGET_USD` | `25` |

`DATABASE_URL` and `BLOB_READ_WRITE_TOKEN` were set for you in steps 3 and 4 —
leave them alone. Everything in `.env.example` not listed here has a sensible
default.

## 8. Redeploy and check

Environment variables only take effect on a new deployment: **Deployments →
latest → ⋯ → Redeploy**.

Then open **`YOUR_URL/api/health`**. You want:

```json
{ "ok": true, "problems": [], "database": "ok", "audioStorage": "vercel-blob" }
```

If `problems` is not empty it names exactly which variable is missing. If
`database` is an error, re-check step 3.

## 9. The test that actually matters

Sign in with **a Google account you never added anywhere** — a personal Gmail,
or ask a friend. If that account reaches the recording notice, peer reviewers
can use your site. If it sees *"Access blocked: this app is not available"*, go
back to step 5.4 and publish the consent screen.

Then run one short interview end to end and open **Team view** (you will see it
because your email is in `TEAM_EMAILS`).

Finally walk **[ACCEPTANCE.md](ACCEPTANCE.md)**.

---

## Running it locally

```bash
cp .env.example .env.local
```

Fill in `DATABASE_URL` (copy it from Vercel → Storage → your database →
`.env.local` snippet), `AUTH_SECRET`, the two Google values and
`OPENAI_API_KEY`. Put your own email in `TEAM_EMAILS` so you can see Team view.
Then:

```bash
npm install
npm run db:migrate     # optional
npm run dev
```

Open `http://localhost:3000`. Microphones need a secure context, and
`localhost` counts as one.

## Watching the spend

- **Team view** shows estimated cost per interview and in total.
- **platform.openai.com → Usage** is the real number. Set a monthly limit there
  under **Billing → Limits**; it is the only hard stop.
- `DAILY_GLOBAL_BUDGET_USD` refuses new interviews once the deployment's
  estimated spend for the day passes it, with a message that says so.

## If something is wrong

| Symptom | Cause and fix |
|---|---|
| *"Access blocked: this app is not available"* on Google sign-in | The consent screen is still in Testing. Step 5.4. |
| *"Error 400: redirect_uri_mismatch"* | The redirect URI must be exactly `YOUR_URL/api/auth/callback/google` — https, no trailing slash. Step 5.6. |
| The landing page says *"This deployment is not finished"* | A variable is missing. `YOUR_URL/api/health` names it. You probably skipped the redeploy in step 8. |
| *"Sign-in is not configured correctly on this deployment"* | `AUTH_SECRET`, `AUTH_GOOGLE_ID` or `AUTH_GOOGLE_SECRET` is wrong or missing. |
| *"The AI service is not configured"* | `OPENAI_API_KEY` is wrong, or the account has no credit. |
| The microphone check will not pass | Allow the microphone for the site in the address bar; on macOS also System Settings → Privacy & Security → Microphone. The Setup screen names whichever problem it found. |
| The report takes the full minute | Normal on a cold function with five answers. The screen shows a live elapsed count so the wait is never unexplained. |
| Team view is missing from the navigation | Your email is not in `TEAM_EMAILS` or `INSTRUCTOR_EMAILS`, or you have not redeployed since adding it. Sign out and in again. |
| A deploy fails on `next build` | Run `npm run build` locally; it is the same command and gives the real error. |

## Before you submit

- [ ] `YOUR_URL/api/health` returns `"ok": true`
- [ ] A Google account that is not yours can sign in and reach the notice
- [ ] One full Short interview runs start to finish, with a report at the end
- [ ] The instructor's email is in `INSTRUCTOR_EMAILS` and the project is redeployed
- [ ] `YOUR_URL/docs` loads for a signed-out visitor
- [ ] It works on your phone
- [ ] `ACCEPTANCE.md` has been walked
