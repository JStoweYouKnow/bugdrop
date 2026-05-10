import { Report, Severity } from './types'

const SEV_LABELS: Record<Severity, string> = {
  critical: '🔴 Critical',
  high: '🟠 High',
  medium: '🟡 Medium',
  low: '🟢 Low',
}

const GITHUB_LABELS: Record<Severity, string> = {
  critical: 'severity: critical',
  high: 'severity: high',
  medium: 'severity: medium',
  low: 'severity: low',
}

// ── GitHub Issues ──────────────────────────────────────────────
export async function createGitHubIssue(report: Report): Promise<string | null> {
  const token = process.env.GITHUB_TOKEN
  const owner = process.env.GITHUB_OWNER
  const repo = process.env.GITHUB_REPO
  if (!token || !owner || !repo) return null

  const body = buildMarkdownBody(report)

  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.github.v3+json',
    },
    body: JSON.stringify({
      title: `[${SEV_LABELS[report.severity]}] ${report.title || report.description.slice(0, 80)}`,
      body,
      labels: [GITHUB_LABELS[report.severity], `type: ${report.type}`, 'bugdrop'],
    }),
  })

  if (!res.ok) return null
  const data = await res.json()
  return data.html_url
}

// ── Linear Issues ──────────────────────────────────────────────
export async function createLinearIssue(report: Report): Promise<string | null> {
  const key = process.env.LINEAR_API_KEY
  const teamId = process.env.LINEAR_TEAM_ID
  if (!key || !teamId) return null

  const priorityMap: Record<Severity, number> = {
    critical: 1,
    high: 2,
    medium: 3,
    low: 4,
  }

  const mutation = `
    mutation IssueCreate($input: IssueCreateInput!) {
      issueCreate(input: $input) {
        success
        issue { url }
      }
    }
  `

  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { Authorization: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: mutation,
      variables: {
        input: {
          teamId,
          title: `[${report.type.toUpperCase()}] ${report.title || report.description.slice(0, 80)}`,
          description: buildMarkdownBody(report),
          priority: priorityMap[report.severity],
        },
      },
    }),
  })

  if (!res.ok) return null
  const data = await res.json()
  return data?.data?.issueCreate?.issue?.url ?? null
}

// ── Slack Notification ─────────────────────────────────────────
export async function notifySlack(report: Report, agentResponse: string): Promise<void> {
  const url = process.env.SLACK_WEBHOOK_URL
  if (!url) return

  const color: Record<Severity, string> = {
    critical: '#e94560',
    high: '#e97a30',
    medium: '#e9c030',
    low: '#30a87c',
  }

  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      attachments: [
        {
          color: color[report.severity],
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*${SEV_LABELS[report.severity]} ${report.type.toUpperCase()} — ${report.component || 'unknown component'}*\n${report.description.slice(0, 200)}`,
              },
            },
            {
              type: 'section',
              fields: [
                { type: 'mrkdwn', text: `*Component:*\n${report.component || 'N/A'}` },
                { type: 'mrkdwn', text: `*Mode:*\n${report.submission_mode}` },
                { type: 'mrkdwn', text: `*Environment:*\n${report.environment || 'N/A'}` },
                { type: 'mrkdwn', text: `*Status:*\nopen` },
              ],
            },
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*Agent Response:*\n${agentResponse.slice(0, 300)}${agentResponse.length > 300 ? '...' : ''}`,
              },
            },
          ],
        },
      ],
    }),
  })
}

// ── Shared Markdown Body ───────────────────────────────────────
function buildMarkdownBody(report: Report): string {
  const di = report.device_info
  return `## Bug Report — BugDrop

**Severity:** ${SEV_LABELS[report.severity]}
**Type:** ${report.type}
**Component:** ${report.component || 'N/A'}
**Submission Mode:** ${report.submission_mode}

### Description
${report.description}

${report.steps ? `### Steps to Reproduce\n${report.steps}\n` : ''}

### Environment
${report.environment || 'Not provided'}

${di ? `### Device Info
- User Agent: \`${di.userAgent}\`
- Screen: ${di.screenWidth}×${di.screenHeight}
- Viewport: ${di.viewport}
- Platform: ${di.platform}
- URL: ${di.url}
` : ''}

${report.screenshot_url ? `### Screenshot\n![Screenshot](${report.screenshot_url})\n` : ''}

${report.agent_response ? `### Agent Analysis\n${report.agent_response}\n` : ''}

---
*Submitted via [BugDrop](${process.env.NEXT_PUBLIC_APP_URL}) — ID: \`${report.id}\`*
`
}
