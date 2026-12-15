import content from '../content/site.json';

const { business } = content;
const phoneDigits = business.phone.replace(/\D/g, '');

const clock = (time: string) => {
  const [hour, minutes] = time.split(':').map(Number);
  return `${hour % 12 || 12}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
};
const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const closed = days.filter(day => !business.openingHours.some(schedule => schedule.days.includes(day)));
const hoursSummary = business.openingHours.map(schedule => {
  const ordered = [...schedule.days].sort((a,b) => days.indexOf(a) - days.indexOf(b));
  const contiguous = ordered.every((day,index) => index === 0 || days.indexOf(day) === days.indexOf(ordered[index-1]) + 1);
  const label = ordered.length > 2 && contiguous ? `${ordered[0]}–${ordered[ordered.length-1]}` : ordered.join(', ');
  return `${label}, ${clock(schedule.opens)}–${clock(schedule.closes)}`;
}).concat(closed.length ? [`${closed.join(', ')} closed`] : []).join(' · ') + '.';

export const siteContent = content;
export const siteConfig = {
  ...business,
  hoursSummary,
  phoneHref: `tel:+${phoneDigits.length === 10 ? '1' : ''}${phoneDigits}`,
  emailHref: `mailto:${business.email}`,
  address: `${business.streetAddress}, ${business.city}, ${business.state} ${business.postalCode}`,
  defaultSocialImagePath: '/optimized/hero-storefront-dusk.jpg',
  logoPath: '/apple-touch-logo-full.png',
  name: business.name,
  siteUrl: 'https://upgradegamingpcs.com',
} as const;

