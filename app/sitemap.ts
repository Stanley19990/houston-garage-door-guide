import type { MetadataRoute } from 'next'
const root='https://houston-garage-door-costs.vercel.app'
const staticRoutes=['','garage-door-repair-cost-houston','garage-door-spring-replacement-houston','garage-door-opener-repair-houston','garage-door-installation-cost-houston','emergency-garage-door-repair-houston','get-quotes','guides','about','how-we-vet-contractors','contact','privacy-policy','terms','disclaimer']
const cities=['katy','sugar-land','pearland','cypress','the-woodlands','pasadena','spring','humble','friendswood','tomball','richmond','missouri-city']
const stories=['how-long-garage-door-springs-last','garage-door-wont-close','noisy-garage-door-diagnosis','hurricane-prep-garage-doors','storm-damage-insurance-claims','torsion-vs-extension-springs']
export default function sitemap(): MetadataRoute.Sitemap { return [...staticRoutes,...cities.map(c=>`cost/${c}`),...stories.map(s=>`guides/${s}`)].map(path=>({url:`${root}/${path}`,lastModified:new Date('2026-12-01'),changeFrequency:'monthly',priority:path===''?1:.7})) }
