import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Phone } from 'lucide-react';
import { siteConfig } from '../config/site';

let directory: Promise<string[]> | undefined;
function loadStreets() {
  return directory ??= fetch('/genesee-streets.txt').then(async result => {
    if (!result.ok) throw new Error('No street list');
    return (await result.text()).trim().split('\n');
  }).catch(() => {
    directory = undefined;
    return [];
  });
}

function suggestions(value: string, streets: string[]) {
  const [, number = '', street] = /^(\d+[a-z]?\s+)?(.*)$/i.exec(value.trim()) ?? [];
  if (!street || street.length < 2 || street.includes(',')) return [];
  const prefix = street.toLowerCase();
  const results: string[] = [];
  for (const line of streets) {
    if (!line.toLowerCase().startsWith(prefix)) continue;
    const [road, codes] = line.split('|');
    if (!codes) continue;
    for (const zip of codes.split(' ')) {
      const suggestion = number + road + ', MI ' + zip;
      if (zip === siteConfig.postalCode) results.unshift(suggestion);
      else results.push(suggestion);
    }
    if (results.length >= 20) break;
  }
  return results.slice(0, 5);
}

export default function StoreDirections() {
  const [streets, setStreets] = useState<string[]>([]);
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const route = useRef<HTMLFormElement>(null);
  const start = useRef<HTMLDetailsElement>(null);
  // A closed details element still submits its controls. Inspect the native open
  // flag at serialization time, even if the browser has not fired toggle yet.
  useEffect(() => {
    const form = route.current;
    const omitUnusedOrigin = (event: FormDataEvent) => {
      if (!start.current?.open || !String(event.formData.get('origin') ?? '').trim()) {
        event.formData.delete('origin');
      }
    };
    form?.addEventListener('formdata', omitUnusedOrigin);
    return () => form?.removeEventListener('formdata', omitUnusedOrigin);
  }, []);
  const [active, setActive] = useState(-1);
  const matches = focused ? suggestions(value, streets) : [];
  function choose(address: string) {
    setValue(address);
    setActive(-1);
    setFocused(false);
  }
  return <form ref={route} className="shop-route" action="https://www.google.com/maps/dir/" method="get" target="_blank" rel="noopener noreferrer">
    <input type="hidden" name="api" value="1" />
    <input type="hidden" name="destination" value={siteConfig.address} />
    <details ref={start} onToggle={event => {
      if (event.currentTarget.open) void loadStreets().then(setStreets);
    }}>
      <summary>Add a starting address <ChevronDown aria-hidden="true" size={16} /></summary>
      <label htmlFor="origin">Starting address (optional)</label>
      <input id="origin" role="combobox" type="text" name="origin"
        maxLength={160} value={value} autoComplete="street-address" aria-autocomplete="list"
        aria-controls="local-roads" aria-expanded={!!matches.length} aria-describedby="origin-help"
        aria-activedescendant={matches[active] ? 'road-' + active : undefined}
        onChange={event => { setValue(event.target.value); setActive(-1); setFocused(true); }}
        onFocus={() => setFocused(true)}
        onBlur={() => { setActive(-1); setFocused(false); }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') { setFocused(false); setActive(-1); return; }
          if (!matches.length) return;
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setActive(event.key === 'ArrowDown' ? (active + 1) % matches.length : active <= 0 ? matches.length - 1 : active - 1);
          } else if (event.key === 'Enter' && matches[active]) {
            event.preventDefault();
            choose(matches[active]);
          }
        }} />
      <ul id="local-roads" role="listbox" aria-label="Genesee County streets" hidden={!matches.length}>
        {matches.map((address, index) => <li key={address} id={'road-' + index}
          role="option" aria-selected={active === index} onMouseDown={event => event.preventDefault()}
          onClick={() => choose(address)}>{address}</li>)}
      </ul>
      <p id="origin-help">Choose a Genesee County street or type any address. Shared with Google Maps when you get directions.</p>
    </details>
    <div className="story-actions">
      <button type="submit" className="studio-button">Get directions <ArrowUpRight size={17} aria-hidden="true" /></button>
      <a className="studio-button-secondary" href={siteConfig.phoneHref}><Phone size={16} aria-hidden="true" /> Call {siteConfig.phone}</a>
    </div>
  </form>;
}
