import { siteConfig } from '../config/site';

const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const formatTime = (time: string) => {
  const [hour, minutes] = time.split(':').map(Number);
  return `${hour % 12 || 12}${minutes ? `:${String(minutes).padStart(2,'0')}` : ''} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
};
export default function BusinessHours() {
  return <div className="business-hours"><dl>{weekdays.map(day => {
    const hours = siteConfig.openingHours.find(item => item.days.includes(day));
    return <div key={day}><dt>{day}</dt><dd>{hours ? `${formatTime(hours.opens)}–${formatTime(hours.closes)}` : 'Closed'}</dd></div>;
  })}</dl><p className="discovery-note">Hours are in Eastern time. <a className="discovery-text-link" href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">Check Google Maps for holiday hours or changes.</a></p></div>;
}
