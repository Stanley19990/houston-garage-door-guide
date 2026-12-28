'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight, Check, ChevronDown, Menu, X } from 'lucide-react'

const nav = [
  { title: 'Repair costs', href: '/garage-door-repair-cost-houston', price: '$180–$390', image: 'photo-1486006920555-c77dcf18193c' },
  { title: 'Spring replacement', href: '/garage-door-spring-replacement-houston', price: '$150–$350', image: 'photo-1621905251189-08b45d6a269e' },
  { title: 'Opener repair', href: '/garage-door-opener-repair-houston', price: '$100–$600', image: 'photo-1581092921461-eab62e97a780' },
  { title: 'New door installation', href: '/garage-door-installation-cost-houston', price: '$1,000–$3,500', image: 'photo-1600585154340-be6161a56a0c' },
  { title: 'Emergency repair', href: '/emergency-garage-door-repair-houston', price: 'Urgent repair guidance', image: 'photo-1519608487953-e999c86e7455' },
]
const jobs = [
  { name: 'General repair', low: 180, high: 390, typical: 285 },
  { name: 'Spring replacement (one door)', low: 150, high: 350, typical: 250 },
  { name: 'Opener repair', low: 100, high: 600, typical: 350 },
  { name: 'Opener installation', low: 211, high: 509, typical: 360 },
  { name: 'New garage door', low: 1000, high: 2200, typical: 1600 },
]

export function Navigation() {
  const [open, setOpen] = useState(false)
  return <>
    <button aria-label={open ? 'Close guide navigation' : 'Open guide navigation'} onClick={() => setOpen(!open)} className="glass fixed right-5 top-5 z-50 flex items-center gap-3 rounded-full px-5 py-3 text-sm hover:border-amber-400/60">
      {open ? <X size={17}/> : <Menu size={17}/>} <span className="hidden sm:inline">Explore the guide</span>
    </button>
    {open && <div className="fixed inset-0 z-40 overflow-y-auto bg-[#090b0f]/95 px-5 py-24 backdrop-blur-2xl">
      <div className="section-wrap"><div className="mb-8 flex items-end justify-between"><div><p className="kicker">Houston garage door guide</p><h2 className="mt-3 text-4xl font-semibold md:text-6xl">Find your answer.</h2></div><button onClick={() => setOpen(false)} className="rounded-full border border-white/15 p-3" aria-label="Close navigation"><X/></button></div>
        <div className="grid gap-3 md:grid-cols-2">{nav.map((item, i) => <Link onClick={() => setOpen(false)} href={item.href} key={item.href} className="card-lift glass group flex min-h-36 items-center gap-5 overflow-hidden rounded-2xl p-4" style={{animation:`rise .5s ${i*70}ms both`}}><div className="h-28 w-32 shrink-0 rounded-xl bg-cover bg-center transition-transform duration-700 group-hover:scale-105" style={{backgroundImage:`url(https://images.unsplash.com/${item.image}?auto=format&fit=crop&w=700&q=80)`}}/><div className="flex-1"><p className="text-xs text-white/50">{item.price}</p><h3 className="mt-2 text-xl font-semibold">{item.title}</h3><span className="mt-3 inline-flex items-center gap-2 text-sm text-amber-400">Open guide <ArrowRight size={15}/></span></div></Link>)}</div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">{[['Guides','/guides'],['Houston neighborhoods','/cost/katy'],['About this guide','/about']].map(([label,href])=><Link onClick={()=>setOpen(false)} className="glass rounded-xl p-4 text-sm text-white/80 hover:text-amber-300" key={href} href={href}>{label} <ArrowRight className="ml-2 inline" size={14}/></Link>)}</div>
      </div>
    </div>}
  </>
}

export function Estimator({ initialCity = '' }: { initialCity?: string }) {
  const [job, setJob] = useState(0)
  const [door, setDoor] = useState('Single door')
  const [zip, setZip] = useState(initialCity === 'Houston' ? '77002' : '')
  const [shown, setShown] = useState(false)
  const selected = jobs[job]
  const multiplier = selected.name === 'New garage door' && door === 'Double door' ? 1.8 : 1
  return <div className="glass rounded-3xl p-5 md:p-7">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="kicker">Your quick estimate</p><h3 className="mt-2 text-2xl font-semibold">What might the job cost?</h3></div><span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/55">Houston • Dec 2026</span></div>
    <div className="mt-6 grid gap-3 sm:grid-cols-3"><label className="text-xs text-white/60">Job type<select aria-label="Job type" className="mt-2" value={job} onChange={e=>{setJob(Number(e.target.value));setShown(false)}}>{jobs.map((v,i)=><option key={v.name} value={i}>{v.name}</option>)}</select></label><label className="text-xs text-white/60">Door size<select aria-label="Door size" className="mt-2" value={door} onChange={e=>{setDoor(e.target.value);setShown(false)}}><option>Single door</option><option>Double door</option></select></label><label className="text-xs text-white/60">Houston ZIP (optional; does not change the planning range)<input aria-label="Houston ZIP (optional; does not change the planning range)" inputMode="numeric" maxLength={5} placeholder="e.g. 77002" className="mt-2" value={zip} onChange={e=>setZip(e.target.value.replace(/\D/g,'').slice(0,5))}/></label></div>
    <button onClick={()=>setShown(true)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff9a21] px-5 py-3.5 font-semibold text-[#101114] transition hover:bg-[#ffb347] sm:w-auto">Show my price range <ArrowRight size={17}/></button>
    {shown && <div className="mt-5 rounded-2xl border border-amber-400/25 bg-amber-400/[.07] p-5" role="status"><p className="text-sm text-white/60">Published planning range</p><div className="mt-1 flex flex-wrap items-end justify-between gap-2"><p className="text-3xl font-semibold text-amber-300">${Math.round(selected.low*multiplier).toLocaleString()} <span className="text-white/45">—</span> ${Math.round(selected.high*multiplier).toLocaleString()}</p><p className="text-sm text-white/60">Range midpoint: ${Math.round(selected.typical*multiplier).toLocaleString()}</p></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-700 via-amber-400 to-amber-200" style={{width:'76%', animation:'rise .7s both'}}/></div><p className="mt-3 text-xs leading-relaxed text-white/50">Planning estimate, not a contractor quote. Final price depends on parts, door weight, access, and after-hours timing.</p></div>}
  </div>
}

export function QuoteExperience() {
  const [step,setStep]=useState(0)
  const [job,setJob]=useState('')
  const [zip,setZip]=useState('')
  const [urgency,setUrgency]=useState('')
  const [name,setName]=useState('')
  const [phone,setPhone]=useState('')
  const [email,setEmail]=useState('')
  const [consent,setConsent]=useState(false)
  const [sent,setSent]=useState(false)
  const [sending,setSending]=useState(false)
  const [hp,setHp]=useState('')
  const [error,setError]=useState('')
  const advance=async()=>{setError(''); if(step===0&&!job)return setError('Choose the work you need first.'); if(step===1&&!/^7\d{4}$/.test(zip))return setError('Enter a valid Houston-area ZIP code.'); if(step===2&&!urgency)return setError('Choose a timing that works for you.'); if(step===3){if(name.trim().length<2)return setError('Enter your name.');if(phone.replace(/\D/g,'').length<10)return setError('Enter a valid phone number.');if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return setError('Enter a valid email address or leave it blank.');if(!consent)return setError('Please confirm the contact consent to continue.');setSending(true);try{const res=await fetch('/api/leads',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,phone,email,zip,job_type:job,urgency,company:hp,source_path:typeof window!=='undefined'?window.location.pathname:''})});const json=await res.json().catch(()=>({}));if(!res.ok||!json.ok){setError(json.error||'We could not send your request. Please try again.');setSending(false);return}setSent(true);setSending(false);return}catch{setError('Network error. Please check your connection and try again.');setSending(false);return}}setStep(s=>s+1)}
  return <div className="glass rounded-3xl p-6 md:p-8">
    {sent ? <div className="py-8 text-center"><div className="mx-auto grid size-16 place-items-center rounded-full bg-amber-400 text-black"><Check size={30}/></div><h3 className="mt-5 text-2xl font-semibold">Request received.</h3><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/60">Thanks{name.trim()?`, ${name.trim().split(/\s+/)[0]}`:''} — your request is in. The guide operator has received your request for {job.toLowerCase()} in ZIP {zip}. No obligation, and no purchase required.</p></div> : <>
      <div className="flex items-center justify-between"><div><p className="kicker">Service request form</p><h3 className="mt-2 text-2xl font-semibold">Tell us what you need.</h3></div><div className="grid size-12 place-items-center rounded-full border-2 border-amber-400 text-sm text-amber-300">{Math.min(step+1,4)}<span className="text-[9px] text-white/40">/ 4</span></div></div>
      <div className="mt-6 h-1 overflow-hidden rounded bg-white/10"><div className="h-full bg-amber-400 transition-all duration-500" style={{width:`${(step+1)*25}%`}}/></div>
      <div className="min-h-48 py-6" key={step} style={{animation:'rise .35s both'}}>
        {step===0&&<><p className="mb-4 text-white/65">What kind of help are you looking for?</p><div className="grid gap-2 sm:grid-cols-2">{['Repair','Spring replacement','Opener service','New door installation'].map(x=><button key={x} onClick={()=>setJob(x)} className={`rounded-xl border p-4 text-left transition ${job===x?'border-amber-400 bg-amber-400/10':'border-white/10 hover:border-white/30'}`}>{x}</button>)}</div></>}
        {step===1&&<label className="block text-white/70">What is your ZIP code?<input className="mt-3" inputMode="numeric" maxLength={5} placeholder="77002" value={zip} onChange={e=>setZip(e.target.value.replace(/\D/g,'').slice(0,5))}/></label>}
        {step===2&&<><p className="mb-4 text-white/65">When do you need service?</p><div className="grid gap-2 sm:grid-cols-2">{['Emergency','This week','Next month','Just researching'].map(x=><button key={x} onClick={()=>setUrgency(x)} className={`rounded-xl border p-4 text-left transition ${urgency===x?'border-amber-400 bg-amber-400/10':'border-white/10 hover:border-white/30'}`}>{x}</button>)}</div></>}
        {step===3&&<div className="grid gap-3 sm:grid-cols-2"><div className="hidden" aria-hidden="true"><label>Company<input tabIndex={-1} autoComplete="off" value={hp} onChange={e=>setHp(e.target.value)}/></label></div><label className="text-sm text-white/65">Name<input className="mt-2" placeholder="Your name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label><label className="text-sm text-white/65">Phone<input className="mt-2" placeholder="(713) 555-0100" type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label><label className="text-sm text-white/65 sm:col-span-2">Email (optional)<input className="mt-2" placeholder="you@example.com" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="flex items-start gap-3 text-xs leading-5 text-white/55 sm:col-span-2"><input className="mt-1 size-4 shrink-0 accent-amber-400" type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I agree that the site operator may store my request in its private inbox and use it to respond about this request. The form does not currently send my details to contractors.</span></label></div>}
      </div>
      {error&&<p className="mb-3 text-sm text-amber-300" role="alert">{error}</p>}
      <div className="flex gap-3">{step>0&&<button className="rounded-xl border border-white/15 px-5 py-3" onClick={()=>{setError('');setStep(s=>s-1)}}>Back</button>}<button className="flex-1 rounded-xl bg-[#ff9a21] px-5 py-3 font-semibold text-black transition hover:bg-[#ffb347]" disabled={sending} onClick={advance}>{sending?'Sending…':step===3?'Send my request':'Continue'} <ArrowRight className="ml-2 inline" size={16}/></button></div>
    </>}
  </div>
}

export function FAQ({ items }: { items: string[] }) {
  const [active,setActive]=useState<number|null>(0)
  return <div className="divide-y divide-white/10">{items.map((q,i)=><div key={q} className="py-4"><button onClick={()=>setActive(active===i?null:i)} className="flex w-full items-center justify-between gap-4 text-left text-base font-medium"><span>{q}</span><ChevronDown className={`shrink-0 text-amber-400 transition-transform ${active===i?'rotate-180':''}`} size={18}/></button>{active===i&&<p className="mt-3 max-w-3xl text-sm leading-7 text-white/60" style={{animation:'rise .25s both'}}>{faqAnswer(q,i)}</p>}</div>)}</div>
}
const answers=[
'Houston homeowners commonly pay about $180–$390 for a garage door repair, with an average around $279. The exact amount depends on parts, door size, labor, and whether the work is scheduled after hours. Ask for a written estimate before authorizing repairs.',
'Angi reports spring replacement at $150–$350 for one Houston residential door. The source does not specify whether this is a single spring or a pair; ask the technician what the price includes. Springs are under high tension, so leave replacement to a professional.',
'Opener repairs generally run $100–$600, while a new chain- or belt-drive opener installed is often $211–$509. Confirm whether the estimate includes remotes, rail, sensors, programming, and haul-away.',
'A new single garage door installed typically costs $1,000–$2,200; a double door is commonly $1,800–$3,500. Material, insulation, size, design, hardware, removal, and wind-load requirements affect the final price.',
'For urgent situations, keep people away from a damaged or unbalanced door and do not force it open or closed. If the opening is unsecured, request emergency service and ask about the dispatch fee and after-hours labor before confirming.',
'Garage door torsion springs are often rated for around 10,000 cycles, which may equal roughly seven years of typical use. Actual lifespan varies with daily cycles, spring quality, corrosion, and door balance.',
'Repair can make sense when the panels are sound and the failure is isolated. Consider a replacement estimate when panels or framing are badly damaged, the system repeatedly fails, or the cost of repairs approaches the value of a suitable new door.',
'Ask for the company name, an itemized written estimate, and an explanation of each recommended part. Be cautious of unusually low advertised prices that expand after arrival, pressure tactics, and work you did not approve.'
]
function faqAnswer(question:string,index:number){const q=question.toLowerCase();if(q.includes('spring')||q.includes('torsion'))return answers[1];if(q.includes('opener'))return answers[2];if(q.includes('new garage door')||q.includes('installation'))return answers[3];if(q.includes('emergency')||q.includes('urgent'))return answers[4];if(q.includes('last'))return answers[5];if(q.includes('replace')||q.includes('repair or'))return answers[6];if(q.includes('scam')||q.includes('avoid'))return answers[7];if(q.includes('service call'))return 'A Houston garage door service call is commonly $50–$75. Ask whether the diagnostic fee is applied to approved work and whether dispatch or after-hours charges are separate.';return answers[index%answers.length]}
