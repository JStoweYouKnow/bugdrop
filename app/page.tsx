export default function Page() {
  return (
    <main style={{
      minHeight: '100vh',
      background: 'var(--background)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '2rem',
      fontFamily: 'Syne, system-ui, sans-serif',
    }}>
      <div style={{ maxWidth: 480, width: '100%', textAlign: 'center' }}>
        <div style={{
          width: 56, height: 56, background: '#e94560', borderRadius: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 28, margin: '0 auto 1.25rem',
        }}>🐛</div>

        <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 0.5rem', color: 'var(--text)' }}>
          BugDrop
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: '0.95rem', margin: '0 0 2rem', lineHeight: 1.6 }}>
          Submit bugs and notes directly to the coding agent — by text or voice.
          The agent analyzes every report and creates actionable fix plans instantly.
        </p>

        <div style={{
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 14, padding: '1.25rem', marginBottom: '1rem', textAlign: 'left',
        }}>
          {[
            { icon: '⌨️', title: 'Text reports', desc: 'Describe bugs with component, severity, and reproduction steps.' },
            { icon: '🎙️', title: 'Voice reports', desc: 'Speak your feedback — transcribed and sent to the agent instantly.' },
            { icon: '🤖', title: 'Agent analysis', desc: 'Claude diagnoses root causes and outlines specific fix steps.' },
            { icon: '🔗', title: 'Auto-triage', desc: 'Reports sync to GitHub Issues, Linear, and Slack automatically.' },
          ].map(f => (
            <div key={f.title} style={{ display: 'flex', gap: 12, marginBottom: '0.875rem' }}>
              <span style={{ fontSize: 20, flexShrink: 0, marginTop: 1 }}>{f.icon}</span>
              <div>
                <p style={{ fontWeight: 700, fontSize: '0.875rem', margin: '0 0 2px' }}>{f.title}</p>
                <p style={{ fontSize: '0.8rem', color: 'var(--muted)', margin: 0 }}>{f.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <a href="/report/demo"
          style={{
            display: 'block', width: '100%', padding: '13px',
            background: '#e94560', color: '#fff', borderRadius: 10,
            fontSize: '0.95rem', fontWeight: 700, textDecoration: 'none',
            textAlign: 'center', fontFamily: 'Syne, sans-serif',
          }}>
          Open demo report form →
        </a>

        <p style={{ marginTop: '1rem', fontSize: '0.75rem', color: 'var(--muted)', fontFamily: 'JetBrains Mono, monospace' }}>
          /report/:project-slug to embed in your beta
        </p>
      </div>
    </main>
  )
}
