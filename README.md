# 🐛 BugDrop — Beta Feedback to Agent Pipeline

A full-stack web app that lets beta testers submit bugs and notes **directly to your coding agent** via text or voice. Works on any device — no app install required.

---

## Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js 15 (App Router) |
| Database | Supabase (Postgres + Auth + Storage) |
| AI | Claude Sonnet (streaming) |
| Auth | Supabase magic link (passwordless) |
| Deploy | Vercel |
| Integrations | GitHub Issues, Linear, Slack |

---

## Features

- **Text reports** — type, severity, component, steps, environment, screenshot capture
- **Voice reports** — Web Speech API with live transcription (Chrome/Edge/Android)
- **Auto device detection** — browser, OS, screen size, URL auto-filled
- **Screenshot capture** — one-tap html2canvas screenshot attached to report
- **Streaming AI analysis** — agent response streams in real time
- **Follow-up chat** — thread conversations with the agent per report
- **GitHub Issues** — auto-creates issues with full context + labels
- **Linear Issues** — auto-creates with priority mapping from severity
- **Slack notifications** — rich formatted alerts per submission
- **PWA-ready** — installable on iOS/Android home screen
- **Admin dashboard** — view all reports with status, links, agent responses
- **Magic link auth** — testers sign in via email, no password
- **RLS** — testers only see their own reports

---

## Setup

### 1. Clone and install

```bash
git clone https://github.com/your-org/bugdrop
cd bugdrop
npm install
cp .env.local.example .env.local
```

### 2. Create Supabase project

1. Go to supabase.com → New project
2. Go to SQL Editor → paste contents of `supabase/schema.sql` → Run
3. Go to Settings → API → copy URL, anon key, service role key

### 3. Configure environment variables

Fill in `.env.local` with your keys. Only the first four are required to get started.

### 4. Create your first project in Supabase

```sql
INSERT INTO projects (name, slug, version, description, owner_email)
VALUES ('My App', 'my-app', '1.0.0-beta', 'Beta round 1', 'you@team.com');
```

The slug becomes the URL: `/report/my-app`

### 5. Run locally

```bash
npm run dev
# http://localhost:3000
```

### 6. Deploy to Vercel

```bash
npx vercel deploy --prod
```

Or connect your GitHub repo in vercel.com for automatic deploys. Add all environment variables under Settings → Environment Variables.

---

## Tester Onboarding

Share this URL with beta testers:

```
https://your-app.vercel.app/report/my-app
```

Testers enter name + email, click a magic link, and land directly on the form. No account creation, no passwords, no app install. Works on iPhone, Android, desktop.

---

## Admin Dashboard

```
https://your-app.vercel.app/dashboard
```

View all reports with severity, agent responses, GitHub/Linear links. Protect with Vercel password protection for production use.

---

## Voice Support

| Browser | Support |
|---------|---------|
| Chrome desktop | Full |
| Chrome Android | Full |
| Edge | Full |
| Safari iOS 17.4+ | Limited |
| Firefox | Not supported |

---

## Project Structure

```
bugdrop/
├── app/
│   ├── api/
│   │   ├── auth/magic-link/     # Passwordless auth
│   │   └── reports/
│   │       ├── route.ts          # Submit + stream agent response
│   │       └── [id]/chat/        # Follow-up thread
│   ├── dashboard/                # Admin view
│   ├── report/[slug]/            # Tester form (per project)
│   └── page.tsx                  # Login
├── components/
│   └── ReportForm.tsx            # Full UI (text + voice)
├── lib/
│   ├── device.ts                 # Device info + screenshot
│   ├── integrations.ts           # GitHub, Linear, Slack
│   ├── supabase/                 # Client + server helpers
│   └── types.ts                  # TypeScript types
├── supabase/
│   └── schema.sql                # Full DB schema + RLS policies
├── public/manifest.json          # PWA manifest
├── middleware.ts                  # Auth protection
└── vercel.json                   # Deployment config
```
