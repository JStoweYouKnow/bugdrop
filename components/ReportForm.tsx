'use client'
import { useState, useRef, useEffect } from 'react'
import { ReportFormData, Severity, ReportType } from '@/lib/types'
import { collectDeviceInfo } from '@/lib/device'
import { formatMarkdown } from '@/lib/markdown'

interface Props {
  projectId: string
  projectName: string
  projectVersion: string
  testerId: string | null
}

const TYPES: { value: ReportType; label: string; icon: string }[] = [
  { value: 'bug', label: 'Bug', icon: '🐛' },
  { value: 'ux', label: 'UX Issue', icon: '😤' },
  { value: 'perf', label: 'Performance', icon: '⚡' },
  { value: 'crash', label: 'Crash', icon: '💥' },
  { value: 'note', label: 'Note', icon: '📝' },
  { value: 'security', label: 'Security', icon: '🔒' },
]

const SEVS: { value: Severity; label: string; color: string }[] = [
  { value: 'critical', label: 'Critical', color: '#e94560' },
  { value: 'high', label: 'High', color: '#e97a30' },
  { value: 'medium', label: 'Medium', color: '#e9c030' },
  { value: 'low', label: 'Low', color: '#30a87c' },
]

export default function ReportForm({ projectId, projectName, projectVersion, testerId }: Props) {
  const [activeTab, setActiveTab] = useState<'text' | 'voice' | 'history'>('text')
  const [type, setType] = useState<ReportType>('bug')
  const [severity, setSeverity] = useState<Severity>('high')
  const [component, setComponent] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [steps, setSteps] = useState('')
  const [environment, setEnvironment] = useState('')
  const [screenshot, setScreenshot] = useState<string | null>(null)

  // Voice
  const [isRecording, setIsRecording] = useState(false)
  const [voiceText, setVoiceText] = useState('')
  const [voiceSev, setVoiceSev] = useState<Severity>('high')
  const [voiceType, setVoiceType] = useState<ReportType>('bug')
  const recognitionRef = useRef<any>(null)

  // Submission
  const [submitting, setSubmitting] = useState(false)
  const [agentText, setAgentText] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [reportId, setReportId] = useState('')
  const [githubUrl, setGithubUrl] = useState<string | null>(null)
  const [linearUrl, setLinearUrl] = useState<string | null>(null)
  const [history, setHistory] = useState<any[]>([])

  // Follow-up chat
  const [chatMsg, setChatMsg] = useState('')
  const [chatting, setChatting] = useState(false)
  const [chatHistory, setChatHistory] = useState<{ role: string; content: string }[]>([])
  useEffect(() => {
    const env = collectDeviceInfo()
    setEnvironment(`${getBrowser(env.userAgent ?? '')} on ${getOS(env.userAgent ?? '')} — ${env.viewport} viewport`)
  }, [])

  function getBrowser(ua: string) {
    if (ua.includes('Chrome') && !ua.includes('Edg')) return 'Chrome'
    if (ua.includes('Firefox')) return 'Firefox'
    if (ua.includes('Safari') && !ua.includes('Chrome')) return 'Safari'
    if (ua.includes('Edg')) return 'Edge'
    return 'Browser'
  }

  function getOS(ua: string) {
    if (ua.includes('iPhone') || ua.includes('iPad')) return 'iOS'
    if (ua.includes('Android')) return 'Android'
    if (ua.includes('Mac')) return 'macOS'
    if (ua.includes('Win')) return 'Windows'
    return 'Linux'
  }

  async function captureScreenshot() {
    try {
      const { default: html2canvas } = await import('html2canvas')
      const canvas = await html2canvas(document.body, { scale: 0.4, useCORS: true, logging: false })
      setScreenshot(canvas.toDataURL('image/jpeg', 0.6))
    } catch {}
  }

  async function streamSubmit(formData: ReportFormData) {
    setSubmitting(true)
    setAgentText('')
    const deviceInfo = collectDeviceInfo()

    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formData, deviceInfo, projectId, testerId }),
    })

    if (!res.body) return
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop() || ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        try {
          const ev = JSON.parse(line.slice(5).trim())
          if (ev.type === 'delta') setAgentText(t => t + ev.text)
          if (ev.type === 'done') {
            setReportId(ev.reportId)
            setGithubUrl(ev.githubUrl)
            setLinearUrl(ev.linearUrl)
            setSubmitted(true)
            setHistory(h => [{
              id: ev.reportId, type: formData.type, severity: formData.severity,
              component: formData.component, description: formData.description,
              timestamp: new Date().toLocaleTimeString()
            }, ...h])
          }
        } catch {}
      }
    }
    setSubmitting(false)
  }

  async function handleTextSubmit() {
    if (!description.trim()) return
    await streamSubmit({
      type, severity, component, title, description, steps, environment,
      screenshot, submissionMode: 'text',
    })
  }

  async function handleVoiceSubmit() {
    if (!voiceText.trim()) return
    await streamSubmit({
      type: voiceType, severity: voiceSev, component: 'voice-detected', title: '',
      description: voiceText, steps: 'Captured via voice', environment,
      voiceTranscript: voiceText, submissionMode: 'voice',
    })
  }

  function toggleRecording() {
    if (isRecording) {
      recognitionRef.current?.stop()
      setIsRecording(false)
    } else {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (!SR) { alert('Speech recognition not supported in this browser. Try Chrome on desktop or Android.'); return }
      const r = new SR()
      r.continuous = true
      r.interimResults = true
      r.lang = 'en-US'
      let finalText = ''
      r.onresult = (e: any) => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript
          else interim += e.results[i][0].transcript
        }
        setVoiceText(finalText + (interim ? ' ' + interim : ''))
      }
      r.onerror = () => setIsRecording(false)
      r.start()
      recognitionRef.current = r
      setIsRecording(true)
    }
  }

  async function sendFollowUp() {
    if (!chatMsg.trim() || chatting) return
    const msg = chatMsg
    setChatMsg('')
    setChatting(true)
    setChatHistory(h => [...h, { role: 'user', content: msg }])
    let reply = ''

    const res = await fetch(`/api/reports/${reportId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg }),
    })

    if (!res.body) return
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''

    setChatHistory(h => [...h, { role: 'assistant', content: '' }])

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop() || ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        try {
          const ev = JSON.parse(line.slice(5).trim())
          if (ev.type === 'delta') {
            reply += ev.text
            setChatHistory(h => h.map((m, i) => i === h.length - 1 ? { ...m, content: reply } : m))
          }
        } catch {}
      }
    }
    setChatting(false)
  }

  function resetForm() {
    setSubmitted(false)
    setAgentText('')
    setDescription('')
    setTitle('')
    setComponent('')
    setSteps('')
    setScreenshot(null)
    setVoiceText('')
    setChatHistory([])
  }

  const card: React.CSSProperties = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 14,
    padding: '1rem 1.125rem',
    marginBottom: '0.75rem',
  }

  const label: React.CSSProperties = {
    display: 'block',
    fontSize: '0.725rem',
    fontWeight: 600,
    color: 'var(--muted)',
    marginBottom: 5,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    fontFamily: 'JetBrains Mono, monospace',
  }

  const input: React.CSSProperties = {
    width: '100%',
    padding: '9px 11px',
    border: '1px solid var(--border)',
    borderRadius: 8,
    background: 'var(--surface2)',
    color: 'var(--text)',
    fontSize: '0.875rem',
    fontFamily: 'inherit',
  }

  if (submitted) {
    return (
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '1rem 1rem 2rem' }}>
        {/* Agent response */}
        <div style={{ ...card, marginBottom: '0.875rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.75rem' }}>
            <div style={{ width: 28, height: 28, background: '#e94560', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>🤖</div>
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Agent response</span>
            <span style={{ marginLeft: 'auto', fontSize: '0.7rem', color: 'var(--muted)', fontFamily: 'JetBrains Mono, monospace' }}>
              #{reportId.slice(-6)}
            </span>
          </div>
          <div
            className="prose-agent"
            style={{ fontSize: '0.825rem', lineHeight: 1.65, color: 'var(--text)' }}
            dangerouslySetInnerHTML={{ __html: formatMarkdown(agentText) }}
          />
          {/* Integration links */}
          {(githubUrl || linearUrl) && (
            <div style={{ display: 'flex', gap: 8, marginTop: '0.875rem', flexWrap: 'wrap' }}>
              {githubUrl && (
                <a href={githubUrl} target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: '0.75rem', padding: '4px 10px', background: '#f0f0f0', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text)', textDecoration: 'none', fontFamily: 'JetBrains Mono, monospace' }}>
                  ⬡ GitHub Issue
                </a>
              )}
              {linearUrl && (
                <a href={linearUrl} target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: '0.75rem', padding: '4px 10px', background: '#f0f0f0', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text)', textDecoration: 'none', fontFamily: 'JetBrains Mono, monospace' }}>
                  ◎ Linear Issue
                </a>
              )}
            </div>
          )}
        </div>

        {/* Follow-up chat */}
        <div style={card}>
          <p style={{ fontSize: '0.8rem', fontWeight: 600, margin: '0 0 0.75rem', color: 'var(--muted)' }}>FOLLOW-UP THREAD</p>
          {chatHistory.map((m, i) => (
            <div key={i} style={{
              padding: '8px 10px',
              marginBottom: 6,
              borderRadius: 8,
              background: m.role === 'user' ? '#e94560' : 'var(--surface2)',
              color: m.role === 'user' ? '#fff' : 'var(--text)',
              fontSize: '0.825rem',
              lineHeight: 1.6,
              maxWidth: '90%',
              marginLeft: m.role === 'user' ? 'auto' : 0,
            }}>
              {m.role === 'assistant'
                ? <div className="prose-agent" dangerouslySetInnerHTML={{ __html: formatMarkdown(m.content) }} />
                : m.content
              }
            </div>
          ))}
          {chatting && (
            <div style={{ display: 'flex', gap: 4, padding: '8px 10px' }}>
              {[0,1,2].map(i => <span key={i} className="typing-dot" style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--muted)', display: 'inline-block' }} />)}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: '0.625rem' }}>
            <input
              value={chatMsg}
              onChange={e => setChatMsg(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendFollowUp()}
              placeholder="Ask the agent a follow-up..."
              style={{ ...input, flex: 1 }}
            />
            <button onClick={sendFollowUp} disabled={chatting || !chatMsg.trim()}
              style={{ padding: '9px 14px', background: '#e94560', color: '#fff', border: 'none', borderRadius: 8, cursor: chatting ? 'not-allowed' : 'pointer', fontSize: '0.875rem' }}>
              ↑
            </button>
          </div>
        </div>

        <button onClick={resetForm}
          style={{ width: '100%', padding: '11px', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', color: 'var(--text)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Syne, sans-serif' }}>
          Submit another report
        </button>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: '0 1rem 2rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '1rem 0 0.75rem' }}>
        <div style={{ width: 36, height: 36, background: '#e94560', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🐛</div>
        <div>
          <h1 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, fontFamily: 'Syne, sans-serif' }}>BugDrop</h1>
          <p style={{ fontSize: '0.7rem', color: 'var(--muted)', margin: 0, fontFamily: 'JetBrains Mono, monospace' }}>{projectName} v{projectVersion}</p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 4, marginBottom: '0.875rem' }}>
        {[
          { key: 'text', label: '⌨️ Text' },
          { key: 'voice', label: '🎙️ Voice' },
          { key: 'history', label: '📋 History' },
        ].map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key as any)}
            style={{
              flex: 1, padding: '8px 4px', border: activeTab === t.key ? '1px solid var(--border)' : 'none',
              borderRadius: 7, background: activeTab === t.key ? 'var(--surface2)' : 'transparent',
              color: activeTab === t.key ? 'var(--text)' : 'var(--muted)',
              fontSize: '0.825rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Syne, sans-serif',
            }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* TEXT TAB */}
      {activeTab === 'text' && (
        <>
          {/* Type */}
          <div style={card}>
            <label style={label}>Report type</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {TYPES.map(t => (
                <button key={t.value} onClick={() => setType(t.value)}
                  style={{
                    padding: '8px 6px', border: type === t.value ? '1.5px solid #e94560' : '1px solid var(--border)',
                    borderRadius: 8, background: type === t.value ? '#fde8ed' : 'var(--surface2)',
                    color: type === t.value ? '#c73550' : 'var(--muted)',
                    fontSize: '0.775rem', fontWeight: 600, cursor: 'pointer', textAlign: 'center',
                  }}>
                  <span style={{ display: 'block', fontSize: 16, marginBottom: 2 }}>{t.icon}</span>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Severity */}
          <div style={card}>
            <label style={label}>Severity</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {SEVS.map(s => (
                <button key={s.value} onClick={() => setSeverity(s.value)}
                  style={{
                    padding: '8px 4px', border: severity === s.value ? `1.5px solid ${s.color}` : '1px solid var(--border)',
                    borderRadius: 8, background: severity === s.value ? s.color + '22' : 'var(--surface2)',
                    color: severity === s.value ? s.color : 'var(--muted)',
                    fontSize: '0.775rem', fontWeight: 600, cursor: 'pointer',
                  }}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Fields */}
          <div style={card}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={label}>Component</label>
                <input value={component} onChange={e => setComponent(e.target.value)} placeholder="login, checkout…" style={input} />
              </div>
              <div>
                <label style={label}>Title (optional)</label>
                <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Short summary" style={input} />
              </div>
            </div>

            <label style={label}>Description *</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)}
              placeholder="What happened? What did you expect?"
              rows={4}
              style={{ ...input, resize: 'vertical', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.825rem', lineHeight: 1.6, marginBottom: 10 }}
            />

            <label style={label}>Steps to reproduce</label>
            <textarea value={steps} onChange={e => setSteps(e.target.value)}
              placeholder={'1. Go to...\n2. Click on...\n3. Observe...'}
              rows={3}
              style={{ ...input, resize: 'vertical', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.825rem', lineHeight: 1.6, marginBottom: 10 }}
            />

            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <label style={label}>Environment (auto-detected)</label>
                <input value={environment} onChange={e => setEnvironment(e.target.value)} style={input} />
              </div>
              <button onClick={captureScreenshot}
                style={{ padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, background: screenshot ? '#e8f7f2' : 'var(--surface2)', color: screenshot ? '#2d7a5f' : 'var(--muted)', fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}>
                {screenshot ? '📸 Captured' : '📷 Screenshot'}
              </button>
            </div>

            {screenshot && (
              <div style={{ marginTop: 10, position: 'relative' }}>
                <img src={screenshot} alt="Screenshot" style={{ width: '100%', borderRadius: 6, border: '1px solid var(--border)' }} />
                <button onClick={() => setScreenshot(null)}
                  style={{ position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: '50%', background: '#e94560', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  ×
                </button>
              </div>
            )}
          </div>

          <button onClick={handleTextSubmit} disabled={submitting || !description.trim()}
            style={{
              width: '100%', padding: '13px', background: submitting || !description.trim() ? '#ccc' : '#e94560',
              color: '#fff', border: 'none', borderRadius: 10, fontSize: '0.95rem', fontWeight: 700,
              cursor: submitting || !description.trim() ? 'not-allowed' : 'pointer',
              fontFamily: 'Syne, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}>
            {submitting ? (
              <>
                <span style={{ display: 'flex', gap: 4 }}>
                  {[0,1,2].map(i => <span key={i} className="typing-dot" style={{ width: 5, height: 5, borderRadius: '50%', background: '#fff', display: 'inline-block' }} />)}
                </span>
                Agent is analyzing...
              </>
            ) : '🚀 Send to Agent'}
          </button>

          {agentText && (
            <div style={{ ...card, marginTop: '0.875rem' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: '0.625rem' }}>
                <span style={{ fontSize: 16 }}>🤖</span>
                <span style={{ fontSize: '0.825rem', fontWeight: 600 }}>Agent analyzing...</span>
              </div>
              <div className="prose-agent" dangerouslySetInnerHTML={{ __html: formatMarkdown(agentText) }} />
            </div>
          )}
        </>
      )}

      {/* VOICE TAB */}
      {activeTab === 'voice' && (
        <>
          <div style={{ ...card, textAlign: 'center' }}>
            <button
              onClick={toggleRecording}
              className={isRecording ? 'voice-recording' : ''}
              style={{
                width: 72, height: 72, borderRadius: '50%',
                border: isRecording ? 'none' : '1px solid var(--border)',
                background: isRecording ? '#e94560' : 'var(--surface2)',
                color: isRecording ? '#fff' : 'var(--muted)',
                fontSize: 28, cursor: 'pointer', display: 'flex',
                alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem',
                transition: 'all .2s',
              }}>
              {isRecording ? '⏹' : '🎙️'}
            </button>
            <p style={{ fontSize: '0.825rem', color: isRecording ? '#e94560' : 'var(--muted)', fontWeight: isRecording ? 600 : 400, margin: '0 0 0.75rem' }}>
              {isRecording ? 'Recording... tap to stop' : 'Tap to start speaking'}
            </p>
            <div style={{
              background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8,
              padding: '10px 12px', minHeight: 80, textAlign: 'left',
              fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem', lineHeight: 1.65,
              color: voiceText ? 'var(--text)' : 'var(--muted)',
            }}>
              {voiceText || 'Your spoken report will appear here...'}
            </div>
            {voiceText && (
              <button onClick={() => setVoiceText('')}
                style={{ marginTop: 6, fontSize: '0.75rem', color: 'var(--muted)', background: 'none', border: 'none', cursor: 'pointer' }}>
                Clear transcript
              </button>
            )}
          </div>

          <div style={{ ...card, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={label}>Type</label>
              <select value={voiceType} onChange={e => setVoiceType(e.target.value as ReportType)} style={input}>
                {TYPES.map(t => <option key={t.value} value={t.value}>{t.icon} {t.label}</option>)}
              </select>
            </div>
            <div>
              <label style={label}>Severity</label>
              <select value={voiceSev} onChange={e => setVoiceSev(e.target.value as Severity)} style={input}>
                {SEVS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </div>

          <button onClick={handleVoiceSubmit} disabled={submitting || !voiceText.trim()}
            style={{
              width: '100%', padding: '13px', background: submitting || !voiceText.trim() ? '#ccc' : '#e94560',
              color: '#fff', border: 'none', borderRadius: 10, fontSize: '0.95rem', fontWeight: 700,
              cursor: submitting || !voiceText.trim() ? 'not-allowed' : 'pointer', fontFamily: 'Syne, sans-serif',
            }}>
            {submitting ? 'Agent is analyzing...' : '🚀 Send to Agent'}
          </button>
        </>
      )}

      {/* HISTORY TAB */}
      {activeTab === 'history' && (
        <div>
          {history.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--muted)' }}>
              <div style={{ fontSize: 36, marginBottom: '0.5rem' }}>📭</div>
              <p style={{ fontSize: '0.875rem' }}>No reports yet this session</p>
            </div>
          ) : history.map((h: any) => (
            <div key={h.id} style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span className={`sev-${h.severity}`} style={{ fontSize: '0.7rem', fontWeight: 600, padding: '2px 8px', borderRadius: 10 }}>
                  {h.severity}
                </span>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, flex: 1 }}>{h.type} — {h.component || 'general'}</span>
                <span style={{ fontSize: '0.7rem', color: 'var(--muted)', fontFamily: 'JetBrains Mono, monospace' }}>{h.timestamp}</span>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
                {h.description.slice(0, 120)}{h.description.length > 120 ? '...' : ''}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
