import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type StaffPerson = {
  id: string
  full_name: string
  role?: string
  teacher_id?: string | null
}
type ConversationMember = {
  staff_id: string
  staff_accounts?: { display_name?: string; role?: string } | null
}
type Conversation = {
  id: string
  conversation_type: 'direct' | 'group' | string
  title?: string | null
  last_message?: { body?: string; created_at?: string } | null
  last_message_at?: string | null
  members?: ConversationMember[]
}
type ChatMessage = {
  id: string
  sender_staff_id: string
  body: string
  created_at: string
  edited_at?: string | null
  deleted_at?: string | null
}
type Props = {
  staff: {
    id: string
    display_name?: string
    school?: { name?: string }
    branch?: { name?: string }
  } | null
  token: string
}

async function callCommunication(action: string, payload: Record<string, unknown>, token: string) {
  if (!token) throw new Error('Kikao cha mtumishi hakipo. Ingia tena.')
  const { data, error } = await supabase.functions.invoke('staff-communication', {
    body: { action, ...payload },
    headers: { 'x-staff-token': token },
  })
  if (error) {
    let message = error.message || 'Ombi la mawasiliano halikufanikiwa.'
    try {
      const response = error.context?.clone?.()
      const body = response ? await response.json() : null
      if (body?.error) message = body.error
    } catch {}
    throw new Error(message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

function titleFor(conversation: Conversation, currentStaffId: string) {
  if (conversation.title) return conversation.title
  const other = (conversation.members || []).find(member => member.staff_id !== currentStaffId)
  return other?.staff_accounts?.display_name || 'Mazungumzo binafsi'
}

function timeLabel(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('sw-TZ', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function StaffCommunication({ staff, token }: Props) {
  const [people, setPeople] = useState<StaffPerson[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [showPeople, setShowPeople] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    const [peopleData, conversationData] = await Promise.all([
      callCommunication('list_people', {}, token),
      callCommunication('list_conversations', {}, token),
    ])
    setPeople(peopleData.people || [])
    const list: Conversation[] = (conversationData.conversations || []).map((item: Conversation) => ({
      ...item,
      display_title: titleFor(item, staff?.id || ''),
    }))
    setConversations(list)
    return list
  }, [token, staff?.id])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    refresh()
      .then(list => {
        if (active && !selectedId && list.length) setSelectedId(list[0].id)
      })
      .catch(err => { if (active) setError(err.message || 'Imeshindikana kupakia mawasiliano ya shule.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  useEffect(() => {
    if (!selectedId) {
      setMessages([])
      return
    }
    let active = true
    callCommunication('list_messages', { conversation_id: selectedId, limit: 80 }, token)
      .then(result => { if (active) setMessages(result.messages || []) })
      .catch(err => { if (active) setError(err.message || 'Imeshindikana kupakia ujumbe.') })
    return () => { active = false }
  }, [selectedId, token])

  const filteredPeople = useMemo(() => people.filter(person =>
    [person.full_name, person.role].join(' ').toLowerCase().includes(search.toLowerCase().trim())
  ), [people, search])

  const selected = conversations.find(item => item.id === selectedId) || null

  async function startConversation(person: StaffPerson) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await callCommunication('create_conversation', {
        participant_staff_ids: [person.id],
        conversation_type: 'direct',
      }, token)
      const conversationId = String(result.conversation_id || '')
      if (!conversationId) throw new Error('Mazungumzo hayakuanzishwa. Jaribu tena.')
      await refresh()
      setSelectedId(conversationId)
      setShowPeople(false)
      setSearch('')
      setNotice('Mazungumzo na ' + person.full_name + ' yamefunguliwa.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kuanzisha mazungumzo.')
    } finally {
      setBusy(false)
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = draft.trim()
    if (!selectedId || !value || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await callCommunication('send_message', {
        conversation_id: selectedId,
        body: value,
      }, token)
      if (result.message) setMessages(current => [...current, result.message])
      setDraft('')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kutuma ujumbe.')
    } finally {
      setBusy(false)
    }
  }

  const schoolName = staff?.school?.name || 'ShuleHub'
  const branchName = staff?.branch?.name || 'Tawi la shule'

  return (
    <AppLayout>
      <main className="mx-auto max-w-7xl space-y-5">
        <header className="rounded-2xl bg-gradient-to-r from-slate-950 to-indigo-900 p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-200">{schoolName} · {branchName}</p>
          <h1 className="mt-2 text-2xl font-bold">Mawasiliano ya Watumishi</h1>
          <p className="mt-1 text-sm text-indigo-100">Wasiliana na walimu na watumishi walio kwenye shule na tawi hili.</p>
        </header>

        {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
        {notice && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700" role="status">{notice}</div>}

        <section className="grid min-h-[560px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-[300px_1fr]">
          <aside className="border-b border-slate-200 md:border-b-0 md:border-r">
            <div className="space-y-3 border-b border-slate-100 p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-bold text-slate-900">Mazungumzo</h2>
                <button type="button" className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50" disabled={busy} onClick={() => { setShowPeople(value => !value); setSearch('') }}>
                  {showPeople ? 'Rudi kwenye chat' : 'Ujumbe mpya'}
                </button>
              </div>
              <button type="button" onClick={() => refresh().catch(err => setError(err.message))} className="text-xs font-semibold text-indigo-700">↻ Sasisha orodha</button>
            </div>

            {showPeople ? (
              <div className="p-3">
                <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Tafuta mtumishi..." className="mb-3 w-full rounded-lg border border-slate-200 p-2.5 text-sm" />
                <div className="space-y-1">
                  {filteredPeople.map(person => (
                    <button key={person.id} type="button" disabled={busy} onClick={() => startConversation(person)} className="flex w-full items-center justify-between gap-2 rounded-xl p-3 text-left hover:bg-slate-50 disabled:opacity-50">
                      <span><b className="block text-sm text-slate-800">{person.full_name}</b><small className="text-slate-500">{person.role || 'Mtumishi'}</small></span>
                      <span className="text-indigo-600">›</span>
                    </button>
                  ))}
                  {!filteredPeople.length && <p className="p-3 text-sm text-slate-500">Hakuna watumishi wengine kwenye tawi hili.</p>}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {loading ? <p className="p-4 text-sm text-slate-500">Inapakia mazungumzo…</p> : conversations.map(conversation => (
                  <button key={conversation.id} type="button" onClick={() => setSelectedId(conversation.id)} className={'w-full p-4 text-left hover:bg-slate-50 ' + (selectedId === conversation.id ? 'bg-indigo-50' : '')}>
                    <b className="block text-sm text-slate-900">{titleFor(conversation, staff?.id || '')}</b>
                    <span className="mt-1 block truncate text-xs text-slate-500">{conversation.last_message?.body || (conversation.conversation_type === 'group' ? 'Kundi la watumishi' : 'Anza mazungumzo')}</span>
                    <small className="mt-1 block text-[11px] text-slate-400">{timeLabel(conversation.last_message?.created_at || conversation.last_message_at)}</small>
                  </button>
                ))}
                {!loading && !conversations.length && <p className="p-4 text-sm text-slate-500">Bado hakuna mazungumzo. Chagua “Ujumbe mpya” kuwasiliana na mtumishi.</p>}
              </div>
            )}
          </aside>

          <div className="flex min-h-[520px] flex-col">
            {selected ? (
              <>
                <div className="border-b border-slate-100 p-4">
                  <h2 className="font-bold text-slate-900">{titleFor(selected, staff?.id || '')}</h2>
                  <p className="text-xs text-slate-500">{selected.conversation_type === 'group' ? 'Kundi la watumishi' : 'Mazungumzo binafsi ya shule'}</p>
                </div>
                <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
                  {messages.map(message => {
                    const own = message.sender_staff_id === staff?.id
                    const senderName = own ? (staff?.display_name || 'Mimi') : (people.find(person => person.id === message.sender_staff_id)?.full_name || 'Mtumishi')
                    return <div key={message.id} className={'max-w-[85%] rounded-2xl p-3 ' + (own ? 'ml-auto bg-indigo-600 text-white' : 'bg-white text-slate-800 shadow-sm')}>
                      {!own && <small className="mb-1 block font-bold">{senderName}</small>}
                      <p className="whitespace-pre-wrap break-words text-sm">{message.deleted_at ? 'Ujumbe umefutwa.' : message.body}</p>
                      <small className={'mt-1 block text-right text-[10px] ' + (own ? 'text-indigo-100' : 'text-slate-400')}>{timeLabel(message.created_at)}</small>
                    </div>
                  })}
                  {!messages.length && <p className="text-center text-sm text-slate-500">Tuma ujumbe wa kwanza kwenye mazungumzo haya.</p>}
                </div>
                <form onSubmit={sendMessage} className="flex gap-2 border-t border-slate-100 p-3">
                  <textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={4000} rows={2} placeholder="Andika ujumbe..." className="min-w-0 flex-1 resize-y rounded-xl border border-slate-200 p-3 text-sm" />
                  <button disabled={busy || !draft.trim()} className="self-end rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Inatuma…' : 'Tuma'}</button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-center">
                <div><div className="text-4xl">✉</div><h2 className="mt-3 font-bold text-slate-900">Mawasiliano ya Watumishi</h2><p className="mt-1 text-sm text-slate-500">Chagua mazungumzo au anzisha ujumbe mpya kwa mtumishi wa shule hii.</p></div>
              </div>
            )}
          </div>
        </section>
      </main>
    </AppLayout>
  )
}
