import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type School = { id: string; name: string; slug: string; logo_path: string | null }
type Branch = { id: string; school_id: string; name: string; slug: string }

export default function SchoolSelector() {
  const [schools, setSchools] = useState<School[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.from('schools').select('id,name,slug,logo_path').order('name')
      const { data: b } = await supabase.from('branches').select('id,school_id,name,slug').order('name')
      setSchools(s || [])
      setBranches(b || [])
      setLoading(false)
    })()
  }, [])

  const go = (slug: string) => { window.location.href = `/${slug}/login` }

  if (loading) return <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center">Inapakia...</main>

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold mb-6 text-center">Chagua Shule</h1>
        {schools.map(s => {
          const sb = branches.filter(b => b.school_id === s.id)
          return (
            <div key={s.id} className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5">
              <h2 className="text-lg font-semibold mb-3">{s.name}</h2>
              <div className="grid gap-2 sm:grid-cols-3">
                {sb.map(b => (
                  <button key={b.id} onClick={() => go(`${s.slug}-${b.slug}`)}
                    className="rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm hover:bg-white/20">
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </main>
  )
}
