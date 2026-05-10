import ReportForm from '@/components/ReportForm'

// Next.js 15 requires awaiting params
export default async function ReportPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  
  return (
    <main style={{ minHeight: '100vh', background: 'var(--background)', paddingTop: '2rem' }}>
      <ReportForm 
        projectId="00000000-0000-0000-0000-000000000000" 
        projectName={`Demo App (${params.slug})`} 
        projectVersion="1.0.0-beta" 
        testerId={null} 
      />
    </main>
  )
}
