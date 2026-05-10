import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase/server'
import { createGitHubIssue, createLinearIssue, notifySlack } from '@/lib/integrations'
import { ReportFormData } from '@/lib/types'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { formData, deviceInfo, projectId, testerId }: {
      formData: ReportFormData
      deviceInfo: any
      projectId: string
      testerId: string | null
    } = body

    const supabase = await createAdminClient()

    // Get project info
    const { data: project } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .single()

    // Build agent prompt
    const agentPrompt = buildAgentPrompt(formData, deviceInfo, project)

    // Stream agent response
    const encoder = new TextEncoder()
    let agentResponse = ''

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const anthropicStream = anthropic.messages.stream({
            model: 'claude-sonnet-4-20250514',
            max_tokens: 1200,
            messages: [{ role: 'user', content: agentPrompt }],
          })

          for await (const chunk of anthropicStream) {
            if (
              chunk.type === 'content_block_delta' &&
              chunk.delta.type === 'text_delta'
            ) {
              const text = chunk.delta.text
              agentResponse += text
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: 'delta', text })}\n\n`)
              )
            }
          }

          // Save report to Supabase
          const { data: report, error } = await supabase
            .from('reports')
            .insert({
              project_id: projectId,
              tester_id: testerId,
              type: formData.type,
              severity: formData.severity,
              component: formData.component || null,
              title: formData.title || null,
              description: formData.description,
              steps: formData.steps || null,
              environment: formData.environment || null,
              device_info: deviceInfo,
              voice_transcript: formData.voiceTranscript || null,
              submission_mode: formData.submissionMode,
              agent_response: agentResponse,
              status: 'open',
            })
            .select()
            .single()

          if (error) throw error

          // Save agent message
          await supabase.from('agent_messages').insert([
            { report_id: report.id, role: 'user', content: formData.description },
            { report_id: report.id, role: 'assistant', content: agentResponse },
          ])

          // Fire integrations in parallel (non-blocking)
          const [githubUrl, linearUrl] = await Promise.all([
            createGitHubIssue(report).catch(() => null),
            createLinearIssue(report).catch(() => null),
          ])

          if (githubUrl || linearUrl) {
            await supabase
              .from('reports')
              .update({ github_issue_url: githubUrl, linear_issue_url: linearUrl })
              .eq('id', report.id)
          }

          notifySlack(report, agentResponse).catch(() => {})

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: 'done',
                reportId: report.id,
                githubUrl,
                linearUrl,
              })}\n\n`
            )
          )
        } catch (err) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'error', message: String(err) })}\n\n`)
          )
        } finally {
          controller.close()
        }
      },
    })

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

function buildAgentPrompt(formData: ReportFormData, deviceInfo: any, project: any): string {
  return `You are a senior software engineer and coding agent receiving a beta tester report for the project "${project?.name || 'Unknown Project'}" (v${project?.version || '?'}).

Your job is to:
1. Acknowledge the report concisely
2. Diagnose the likely root cause based on the type, component, and description
3. Outline specific code investigation steps or fixes
4. List any clarifying questions if needed (max 2)

Keep your response under 300 words. Use markdown with these exact sections:
**Acknowledged** — one sentence
**Root Cause Hypothesis** — 2-3 sentences
**Investigation / Fix Plan** — 3-5 bullet points with specific file/function hints if deducible
**Questions** — only if needed

Report:
- Type: ${formData.type}
- Severity: ${formData.severity}
- Component: ${formData.component || 'not specified'}
- Title: ${formData.title || 'untitled'}
- Description: ${formData.description}
- Steps to Reproduce: ${formData.steps || 'not provided'}
- Environment: ${formData.environment || 'not provided'}
- Submission mode: ${formData.submissionMode}
${deviceInfo ? `- Device: ${deviceInfo.userAgent?.slice(0, 100)}
- Screen: ${deviceInfo.screenWidth}×${deviceInfo.screenHeight}
- URL when reported: ${deviceInfo.url}` : ''}`
}
