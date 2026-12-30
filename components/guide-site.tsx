'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight, Check, ChevronDown, Menu, X } from 'lucide-react'

const nav = [
  { title: 'Repair costs', href: '/garage-door-repair-cost-houston', price: '$180â€“$390', image: 'photo-1486006920555-c77dcf18193c' },
  { title: 'Spring replacement', href: '/garage-door-spring-replacement-houston', price: '$150â€“$350', image: 'photo-1621905251189-08b45d6a269e' },
  { title: 'Opener repair & motor replacement', href: '/garage-door-opener-repair-houston', price: '$100â€“$600', image: 'photo-1581092921461-eab62e97a780' },
  { title: 'New door installation', href: '/garage-door-installation-cost-houston', price: '$1,000â€“$3,500', image: 'photo-1600585154340-be6161a56a0c' },
  { title: 'Emergency repair', href: '/emergency-garage-door-repair-houston', price: 'Urgent repair guidance', image: 'photo-1519608487953-e999c86e7455' },
]
const jobs = [
  { name: 'General repair', low: 180, high: 390, typical: 285 },
  { name: 'Spring replacement (one door)', low: 150, high: 350, typical: 250 },
  { name: 'Opener repair', low: 100, high: 600, typical: 350 },
  { name: 'Opener motor replacement', low: 100, high: 600, typical: 350 },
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
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="kicker">Your quick estimate</p><h3 className="mt-2 text-2xl font-semibold">What might the job cost?</h3></div><span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/55">Houston â€¢ Dec 2026</span></div>
    <div className="mt-6 grid gap-3 sm:grid-cols-3"><label className="text-xs text-white/60">Job type<select aria-label="Job type" className="mt-2" value={job} onChange={e=>{setJob(Number(e.target.value));setShown(false)}}>{jobs.map((v,i)=><option key={v.name} value={i}>{v.name}</option>)}</select></label><label className="text-xs text-white/60">Door size<select aria-label="Door size" className="mt-2" value={door} onChange={e=>{setDoor(e.target.value);setShown(false)}}><option>Single door</option><option>Double door</option></select></label><label className="text-xs text-white/60">Houston ZIP (optional; does not change the planning range)<input aria-label="Houston ZIP (optional; does not change the planning range)" inputMode="numeric" maxLength={5} placeholder="e.g. 77002" className="mt-2" value={zip} onChange={e=>setZip(e.target.value.replace(/\D/g,'').slice(0,5))}/></label></div>
    <button onClick={()=>setShown(true)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff9a21] px-5 py-3.5 font-semibold text-[#101114] transition hover:bg-[#ffb347] sm:w-auto">Show my price range <ArrowRight size={17}/></button>
    {shown && <div className="mt-5 rounded-2xl border border-amber-400/25 bg-amber-400/[.07] p-5" role="status"><p className="text-sm text-white/60">Published planning range</p><div className="mt-1 flex flex-wrap items-end justify-between gap-2"><p className="text-3xl font-semibold text-amber-300">${Math.round(selected.low*multiplier).toLocaleString()} <span className="text-white/45">â€”</span> ${Math.round(selected.high*multiplier).toLocaleString()}</p><p className="text-sm text-white/60">Range midpoint: ${Math.round(selected.typical*multiplier).toLocaleString()}</p></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-700 via-amber-400 to-amber-200" style={{width:'76%', animation:'rise .7s both'}}/></div><p className="mt-3 text-xs leading-relaxed text-white/50">Planning estimate, not a contractor quote. Final price depends on parts, door weight, access, and after-hours timing.</p>{selected.name === 'Opener motor replacement' && <p className="mt-2 text-xs leading-relaxed text-white/50">This uses the general opener repair reference. Motor-only cost depends on opener model, compatible parts, and diagnosis.</p>}</div>}
  </div>
}

export function QuoteExperience() {
  const services = ['Garage Door Repair','Garage Door Installation','Garage Door Replacement','Garage Door Opener Repair','Garage Door Opener Installation','Garage Door Opener Motor Replacement','Broken Spring Repair','Cable Repair','Track and Roller Repair','Garage Door Maintenance','Commercial Garage Door Service','Other']
  const cities = ['Houston','Katy','Sugar Land','Pearland','Cypress','The Woodlands','Pasadena','Spring','Humble','Friendswood','Tomball','Richmond','Missouri City']
  const windows = ['Morning (8 AM-12 PM)','Afternoon (12-4 PM)','Late afternoon (4-7 PM)','No preference']
  const questions: Record<string,string[]> = {
    'Garage Door Repair':['Is the door completely stuck?','Does it open only partway?','Does it make unusual noises?','Is it off track?','Is a spring broken?','Is the opener malfunctioning?'],
    'Garage Door Installation':['Is this for a new opening or an existing door?','Do you know the door size or material you prefer?'],
    'Garage Door Replacement':['Is the existing door damaged or worn out?','Do you know the door size or material you prefer?'],
    'Garage Door Opener Repair':['Does the opener have power?','Does the door reverse or fail to move?','Are the remote or wall controls working?'],
    'Garage Door Opener Installation':['Is there an opener installed now?','Do you have a preferred opener type?'],
    'Garage Door Opener Motor Replacement':['Does the opener motor run without moving the door?','Is the opener making noise or not responding?','Do you know the opener brand or model?'],
    'Broken Spring Repair':['Is the door stuck closed?','Can you see a broken or separated spring?'],
    'Cable Repair':['Is a cable loose or visibly broken?','Is the door hanging unevenly?'],
    'Track and Roller Repair':['Is the door off track?','Are rollers visibly damaged or noisy?'],
    'Garage Door Maintenance':['When was the system last serviced?','Are there any specific noises or operation issues?'],
    'Commercial Garage Door Service':['What type of commercial door or gate is involved?','Is the opening currently secured?'],
  }
  type Draft = { zip:string; city:string; address:string; service:string; description:string; answers:Record<string,string>; urgency:string; date:string; window:string; name:string; phone:string; email:string; instructions:string; sharingConsent:boolean }
  const empty: Draft = {zip:'',city:'Houston',address:'',service:'',description:'',answers:{},urgency:'',date:'',window:'',name:'',phone:'',email:'',instructions:'',sharingConsent:false}
  const [step,setStep]=useState(0), [draft,setDraft]=useState<Draft>(empty), [photos,setPhotos]=useState<File[]>([]), [sent,setSent]=useState(false), [sending,setSending]=useState(false), [error,setError]=useState(''), [hp,setHp]=useState(''), [reference,setReference]=useState(''), [ready,setReady]=useState(false)
  const [submissionKey] = useState(() => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '')
  useEffect(()=>{ try { const saved=sessionStorage.getItem('hgd-booking-draft'); if(saved) setDraft({...empty,...JSON.parse(saved)}); const key=sessionStorage.getItem('hgd-booking-key'); if(key) setKey(key) } catch {} setReady(true) },[])
  const [key,setKey]=useState(submissionKey)
  useEffect(()=>{if(ready){const {name,phone,email,address,...safe}=draft; void name;void phone;void email;void address;sessionStorage.setItem('hgd-booking-draft',JSON.stringify(safe));if(key)sessionStorage.setItem('hgd-booking-key',key)}},[draft,key,ready])
  const set = (values:Partial<Draft>)=>setDraft(current=>({...current,...values}))
  const stepTitles=['Location','Service','Problem','Urgency','Preferred time','Your details','Review']
  const valid=()=>{
    if(step===0) return /^7\d{4}$/.test(draft.zip)&&draft.address.trim().length>=5&&!!draft.city || 'Enter a valid Houston-area ZIP code, city, and service address.'
    if(step===1) return !!draft.service || 'Choose the service you need.'
    if(step===2) return (draft.description.trim().length>=8 || (draft.service!=='Other'&&Object.values(draft.answers).some(Boolean))) || 'Add a short description of the problem.'
    if(step===3) return !!draft.urgency || 'Choose how soon you need service.'
    if(step===5) return (draft.name.trim().length>=2&&draft.phone.replace(/\D/g,'').length>=10&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)&&draft.sharingConsent) || 'Enter your contact details and agree to share them with a contractor assigned to this request.'
    return true
  }
  const submit=async()=>{
    setError(''); if(!valid()) {setError(String(valid()));return}
    if(!key){setError('Refresh the page to start a new request.');return}
    setSending(true)
    try {const form=new FormData(); Object.entries({name:draft.name,phone:draft.phone,email:draft.email,zip:draft.zip,city:draft.city,service_address:draft.address,job_type:draft.service,urgency:draft.urgency,message:draft.description,issue_answers:JSON.stringify(draft.answers),additional_instructions:draft.instructions,preferred_date:draft.date,preferred_window:draft.window,submission_key:key,share_consent:String(draft.sharingConsent),source_path:window.location.pathname,company:hp}).forEach(([k,v])=>form.append(k,v));photos.forEach(file=>form.append('photos',file)); const res=await fetch('/api/leads',{method:'POST',body:form});const json=await res.json().catch(()=>({}));if(!res.ok||!json.ok)throw new Error(json.error||'We could not save your request. Please try again.');setReference(json.reference||'');setSent(true);sessionStorage.removeItem('hgd-booking-draft');sessionStorage.removeItem('hgd-booking-key')}catch(e){setError(e instanceof Error?e.message:'Network error. Please try again.')}finally{setSending(false)}
  }
  const next=()=>{setError('');const result=valid();if(result!==true){setError(String(result));return}if(step===6){void submit();return}setStep(step+1)}
  const choice=(value:string,selected:boolean,onClick:()=>void)=><button type="button" key={value} onClick={onClick} aria-pressed={selected} className={`min-h-14 rounded-xl border p-4 text-left transition ${selected?'border-amber-400 bg-amber-400/10 text-amber-200':'border-white/10 hover:border-white/30'}`}>{value}</button>
  const field='mt-2 w-full rounded-xl border border-white/15 bg-[#101318] px-4 py-3 text-white placeholder:text-white/30 focus:border-amber-400 focus:outline-none'
  return <div className="glass rounded-3xl p-5 sm:p-6 md:p-8">
    {sent?<div className="py-8 text-center" role="status"><div className="mx-auto grid size-16 place-items-center rounded-full bg-amber-400 text-black"><Check size={30}/></div><h3 className="mt-5 text-2xl font-semibold">Your service request has been received!</h3><p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-white/65">Your request for {draft.service} in {draft.city} is in the private lead inbox. Your preferred date and time are requests only; they are pending confirmation by the service operator. No appointment is confirmed yet.</p>{reference&&<p className="mt-4 text-sm text-amber-300">Request reference: {reference}</p>}</div>:<>
      <div className="flex items-center justify-between gap-4"><div><p className="kicker">Service request</p><h3 className="mt-2 text-2xl font-semibold">{step===0?'Where do you need service?':step===1?'Select your service':step===2?'Describe the problem':step===3?'How soon do you need service?':step===4?'When would you prefer service?':step===5?'Your contact information': 'Review your request'}</h3></div><div className="shrink-0 text-sm text-amber-300">{step+1} <span className="text-white/40">/ 7</span></div></div>
      <div className="mt-5 flex gap-1" aria-label={`Step ${step+1} of 7`}>{stepTitles.map((title,i)=><div key={title} title={title} className={`h-1.5 flex-1 rounded-full ${i<=step?'bg-amber-400':'bg-white/10'}`}/>)}</div><p className="mt-2 text-xs text-white/40">Step {step+1}: {stepTitles[step]}</p>
      <div className="min-h-52 py-6" key={step} style={{animation:'rise .25s both'}}>
        {step===0&&<div className="grid gap-4 sm:grid-cols-2"><label className="text-sm text-white/65">ZIP code<input className={field} inputMode="numeric" maxLength={5} placeholder="77002" value={draft.zip} onChange={e=>set({zip:e.target.value.replace(/\D/g,'').slice(0,5)})}/></label><label className="text-sm text-white/65">City<select className={field} value={draft.city} onChange={e=>set({city:e.target.value})}>{cities.map(c=><option key={c}>{c}</option>)}</select></label><label className="text-sm text-white/65 sm:col-span-2">Service address<input className={field} autoComplete="street-address" placeholder="Street address" value={draft.address} onChange={e=>set({address:e.target.value})}/></label></div>}
        {step===1&&<div className="grid gap-2 sm:grid-cols-2">{services.map(x=>choice(x,draft.service===x,()=>set({service:x,answers:{},description:''})))}</div>}
        {step===2&&<div className="space-y-4">{(questions[draft.service]||[]).map(q=><label key={q} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-3 text-sm text-white/70">{q}<select className="max-w-32" value={draft.answers[q]||''} onChange={e=>set({answers:{...draft.answers,[q]:e.target.value}})}><option value="">Choose</option><option>Yes</option><option>No</option><option>Not sure</option></select></label>)}<label className="block text-sm text-white/65">Tell us a little more<textarea className={`${field} min-h-28`} maxLength={3000} placeholder="What is happening with the door or opener?" value={draft.description} onChange={e=>set({description:e.target.value})}/></label><label className="block text-sm text-white/65">Photos (optional, up to 3 JPG, PNG, or WebP images; 5 MB each)<input className="mt-2 block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{const files=Array.from(e.target.files||[]);setPhotos(files.slice(0,3));if(files.length>3)setError('Choose no more than 3 photos.')}}/></label>{photos.length>0&&<ul className="text-xs text-white/50">{photos.map((f,i)=><li key={`${f.name}-${i}`}>{f.name} ({Math.ceil(f.size/1024)} KB)</li>)}</ul>}</div>}
        {step===3&&<div className="grid gap-2 sm:grid-cols-2">{['Emergency','As soon as possible','Within this week','Flexible scheduling'].map(x=>choice(x,draft.urgency===x,()=>set({urgency:x}))) }<p className="text-xs leading-5 text-white/45 sm:col-span-2">Urgency is a request. Emergency service and arrival times depend on operator availability and require confirmation.</p></div>}
        {step===4&&<div className="grid gap-4 sm:grid-cols-2"><label className="text-sm text-white/65">Preferred date (optional)<input className={field} type="date" min={new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'})} value={draft.date} onChange={e=>set({date:e.target.value})}/></label><label className="text-sm text-white/65">Preferred time window (optional)<select className={field} value={draft.window} onChange={e=>set({window:e.target.value})}><option value="">Select a window</option>{windows.map(x=><option key={x}>{x}</option>)}</select></label><p className="text-xs leading-5 text-white/45 sm:col-span-2">These are preferred times only. No live calendar is connected; the operator must confirm the appointment.</p></div>}
        {step===5&&<div className="grid gap-4 sm:grid-cols-2"><label className="text-sm text-white/65">Full name<input className={field} autoComplete="name" value={draft.name} onChange={e=>set({name:e.target.value})}/></label><label className="text-sm text-white/65">Phone number<input className={field} type="tel" autoComplete="tel" value={draft.phone} onChange={e=>set({phone:e.target.value})}/></label><label className="text-sm text-white/65 sm:col-span-2">Email<input className={field} type="email" autoComplete="email" value={draft.email} onChange={e=>set({email:e.target.value})}/></label><label className="text-sm text-white/65 sm:col-span-2">Additional instructions (optional)<textarea className={`${field} min-h-20`} value={draft.instructions} onChange={e=>set({instructions:e.target.value})}/></label><label className="flex items-start gap-3 text-sm leading-6 text-white/65 sm:col-span-2"><input className="mt-1 size-4 shrink-0 accent-amber-400" type="checkbox" checked={draft.sharingConsent} onChange={e=>set({sharingConsent:e.target.checked})}/><span>I agree that my contact and service details may be shared with a contractor selected to handle this request. This does not confirm an appointment.</span></label><div className="hidden" aria-hidden="true"><label>Company<input tabIndex={-1} autoComplete="off" value={hp} onChange={e=>setHp(e.target.value)}/></label></div></div>}
        {step===6&&<div className="space-y-3 text-sm">{[['Service',draft.service,1],['Location',`${draft.address}, ${draft.city} ${draft.zip}`,0],['Problem',draft.description||Object.entries(draft.answers).filter(([,v])=>v).map(([q,v])=>`${q}: ${v}`).join('; '),2],['Urgency',draft.urgency,3],['Preferred time',`${draft.date||'No date selected'}; ${draft.window||'No time window selected'} (pending confirmation)`,4],['Customer',`${draft.name}; ${draft.phone}; ${draft.email}`,5],['Instructions',draft.instructions||'None',5]].map(([label,value,target])=><div key={String(label)} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/10 p-3"><div><span className="text-white/40">{label}</span><p className="mt-1 text-white/85">{value}</p></div><button type="button" className="text-amber-300 underline" onClick={()=>{setError('');setStep(Number(target))}}>Edit</button></div>)}{photos.length>0&&<p className="text-white/60">{photos.length} photo{photos.length===1?'':'s'} attached</p>}</div>}
      </div>
      {error&&<p className="mb-3 text-sm text-amber-300" role="alert">{error}</p>}
      <div className="flex gap-3">{step>0&&<button type="button" className="min-h-12 rounded-xl border border-white/15 px-5" onClick={()=>{setError('');setStep(step-1)}}>Back</button>}<button type="button" className="min-h-12 flex-1 rounded-xl bg-[#ff9a21] px-5 py-3 font-semibold text-black transition hover:bg-[#ffb347] disabled:opacity-60" disabled={sending} onClick={next}>{sending?'Submitting securely...':step===6?'Submit service request':'Continue'} {!sending&&<ArrowRight className="ml-2 inline" size={16}/>}</button></div>
    </>}
  </div>
}

export function FAQ({ items }: { items: string[] }) {
  const [active,setActive]=useState<number|null>(0)
  return <div className="divide-y divide-white/10">{items.map((q,i)=><div key={q} className="py-4"><button onClick={()=>setActive(active===i?null:i)} className="flex w-full items-center justify-between gap-4 text-left text-base font-medium"><span>{q}</span><ChevronDown className={`shrink-0 text-amber-400 transition-transform ${active===i?'rotate-180':''}`} size={18}/></button>{active===i&&<p className="mt-3 max-w-3xl text-sm leading-7 text-white/60" style={{animation:'rise .25s both'}}>{faqAnswer(q,i)}</p>}</div>)}</div>
}
const answers=[
'Houston homeowners commonly pay about $180â€“$390 for a garage door repair, with an average around $279. The exact amount depends on parts, door size, labor, and whether the work is scheduled after hours. Ask for a written estimate before authorizing repairs.',
'Angi reports spring replacement at $150â€“$350 for one Houston residential door. The source does not specify whether this is a single spring or a pair; ask the technician what the price includes. Springs are under high tension, so leave replacement to a professional.',
'Opener repairs generally run $100â€“$600, while a new chain- or belt-drive opener installed is often $211â€“$509. Motor-only replacement depends on the opener model, compatibility, and parts availability. Confirm whether the estimate includes remotes, rail, sensors, programming, and haul-away.',
'A new single garage door installed typically costs $1,000â€“$2,200; a double door is commonly $1,800â€“$3,500. Material, insulation, size, design, hardware, removal, and wind-load requirements affect the final price.',
'For urgent situations, keep people away from a damaged or unbalanced door and do not force it open or closed. If the opening is unsecured, request emergency service and ask about the dispatch fee and after-hours labor before confirming.',
'Garage door torsion springs are often rated for around 10,000 cycles, which may equal roughly seven years of typical use. Actual lifespan varies with daily cycles, spring quality, corrosion, and door balance.',
'Repair can make sense when the panels are sound and the failure is isolated. Consider a replacement estimate when panels or framing are badly damaged, the system repeatedly fails, or the cost of repairs approaches the value of a suitable new door.',
'Ask for the company name, an itemized written estimate, and an explanation of each recommended part. Be cautious of unusually low advertised prices that expand after arrival, pressure tactics, and work you did not approve.'
]
function faqAnswer(question:string,index:number){const q=question.toLowerCase();if(q.includes('spring')||q.includes('torsion'))return answers[1];if(q.includes('opener'))return answers[2];if(q.includes('new garage door')||q.includes('installation'))return answers[3];if(q.includes('emergency')||q.includes('urgent'))return answers[4];if(q.includes('last'))return answers[5];if(q.includes('replace')||q.includes('repair or'))return answers[6];if(q.includes('scam')||q.includes('avoid'))return answers[7];if(q.includes('service call'))return 'A Houston garage door service call is commonly $50â€“$75. Ask whether the diagnostic fee is applied to approved work and whether dispatch or after-hours charges are separate.';return answers[index%answers.length]}


