import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase/server'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ reportId: string }> }
) {
  try {
    const { reportId } = await params
    const { message } = await req.json()

    if (!message?.trim()) {
      return NextResponse.json({ error: 'Message required' }, { status: 400 })
    }

    const supabase = await createAdminClient()

    // Fetch the original report for context
    const { data: report, error: reportError } = await supabase
      .from('reports')
      .select('*, projects(name, version)')
      .eq('id', reportId)
      .single()

    if (reportError || !report) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 })
    }

    // Fetch existing conversation history
    const { data: history } = await supabase
      .from('agent_messages')
      .select('role, content')
      .eq('report_id', reportId)
      .order('created_at', { ascending: true })

    const messages: { role: 'user' | 'assistant'; content: string }[] = (history ?? []).map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }))

    // Append the new user message
    messages.push({ role: 'user', content: message })

    const systemPrompt = `You are a senior software engineer and coding agent analyzing a bug report for the project "${report.projects?.name || 'Unknown Project'}" (v${report.projects?.version || '?'}).

Original report context:
- Type: ${report.type}
- Severity: ${report.severity}
- Component: ${report.component || 'not specified'}
- Description: ${report.description}
- Steps: ${report.steps || 'not provided'}
- Environment: ${report.environment || 'not provided'}

Your initial analysis: ${report.agent_response || 'none'}

Answer follow-up questions concisely. If asked for code, provide specific, actionable code snippets. Keep responses under 250 words unless code is required.`

    const encoder = new TextEncoder()
    let fullReply = ''

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const anthropicStream = anthropic.messages.stream({
            model: 'claude-sonnet-4-20250514',
            max_tokens: 1000,
            system: systemPrompt,
            messages,
          })

          for await (const chunk of anthropicStream) {
            if (
              chunk.type === 'content_block_delta' &&
              chunk.delta.type === 'text_delta'
            ) {
              const text = chunk.delta.text
              fullReply += text
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: 'delta', text })}\n\n`)
              )
            }
          }

          // Persist both turns
          await supabase.from('agent_messages').insert([
            { report_id: reportId, role: 'user', content: message },
            { report_id: reportId, role: 'assistant', content: fullReply },
          ])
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
