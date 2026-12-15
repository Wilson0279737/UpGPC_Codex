import {
  ArrowLeftRight,
  ArrowUpRight,
  Store,
  ChevronDown,
  Cpu,
  Gamepad2,
  MapPin,
  Menu,
  Monitor,
  Phone,
  UserRound,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { servicePages } from '../config/services';
import { siteConfig } from '../config/site';
import { usePageNavigation } from '../lib/navigation';
import './navigation.css';

import { Signature, LogoPulse } from './Brand';

const icons = new Map([
  ['repairs', Wrench],
  ['upgrades', Zap],
  ['custom-builds', Cpu],
  ['trade-ins', ArrowLeftRight],
]);
const destinations = [
  {
    to: '/products',
    label: 'Shop PCs', icon: Gamepad2,
    links: [
      { to: '/products?type=gaming#inventory', label: 'Gaming PCs', Icon: Gamepad2 },
      { to: '/products?type=everyday#inventory', label: 'Everyday PCs', Icon: Monitor },
    ],
  },
  {
    to: '/services',
    label: 'Repairs & more', icon: Wrench,
    links: servicePages.map(({ slug, title }) => ({
      to: '/services?service=' + slug + '#repair-inquiry',
      label: title,
      Icon: icons.get(slug) || Monitor,
    })),
  },
  { to: '/visit', label: 'Visit us', icon: Store },
];

type Navigate = (event: MouseEvent<HTMLAnchorElement>, to: string) => void;

/** A destination and its disclosure stay separate so each works in one tap. */
function Navigation({ mobile = false, navigate }: { mobile?: boolean; navigate: Navigate }) {
  const [expanded, setExpanded] = useState('');
  const container = useRef<HTMLElement>(null);
  const name = mobile ? 'mobile' : 'main';

  useEffect(() => {
    if (!mobile || !expanded) return;
    const sheet = container.current?.closest('dialog');
    const reset = () => setExpanded('');
    sheet?.addEventListener('close', reset);
    return () => sheet?.removeEventListener('close', reset);
  }, [mobile, expanded]);

  useEffect(() => {
    if (!expanded || mobile) return;
    const group = container.current?.querySelector('[aria-expanded="true"]')?.parentElement;
    const dismiss = (event: Event) => {
      if (!group?.contains(event.target as Node)) setExpanded('');
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [expanded, mobile]);

  return (
    <nav
      ref={container}
      className={mobile ? 'sheet-nav' : 'mast-nav'}
      aria-label={mobile ? 'Mobile navigation' : 'Main navigation'}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !expanded || mobile) return;
        container.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
        setExpanded('');
      }}
    >
      {destinations.map(({ to, label, links, icon: Symbol }) => {
        const open = expanded === to;
        const panel = name + '-' + to.slice(1);
        return (
          <div key={to} className="mast-group">
            <NavLink
              to={to}
              className="mast-link"
              onClick={(event) => {
                setExpanded('');
                navigate(event, to);
              }}
            >
              <Symbol size={19} aria-hidden="true"/> {label}
              {mobile && !links && <ArrowUpRight size={18} aria-hidden="true" />}
            </NavLink>
            {links && (
              <>
                <button
                  className="mast-expand"
                  type="button"
                  aria-label={label + ' menu'}
                  aria-expanded={open}
                  aria-controls={panel}
                  onClick={() => setExpanded(open ? '' : to)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    setExpanded(to);
                    requestAnimationFrame(() =>
                      document.querySelector<HTMLAnchorElement>('#' + panel + ' a')?.focus(),
                    );
                  }}
                >
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
                <div className="mast-panel" id={panel} hidden={!open}>
                  {links.map(({ to: path, label: text, Icon }) => (
                    <Link
                      key={path}
                      to={path}
                      state={path.includes('#') ? { focusAnchor: true } : null}
                      onClick={(event) => {
                        setExpanded('');
                        navigate(event, path);
                      }}
                    >
                      <Icon size={19} aria-hidden="true" />
                      <span>{text}</span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export default function Header() {
  const location = useLocation();
  const navigateToPage = usePageNavigation();
  const { user, googleEnabled } = useAuth();
  const account = user ? 'Saved PCs' : googleEnabled ? 'Sign in' : '';
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const dragStart = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const navigate: Navigate = (event, path) => {
    dialog.current?.close?.();
    navigateToPage(event, path);
  };

  useEffect(() => {
    // A plain jump link to the full footer navigation works before hydration.
    setReady(typeof dialog.current?.showModal === 'function');
    const breakpoint = window.matchMedia('(min-width: 1024px)');
    const close = () => dialog.current?.close?.();
    if (!breakpoint.addEventListener) {
      breakpoint.addListener(close);
      return () => breakpoint.removeListener(close);
    }
    breakpoint.addEventListener('change', close);
    return () => breakpoint.removeEventListener('change', close);
  }, []);
  useEffect(() => {
    dialog.current?.close?.();
  }, [location.key]);

  return (
    <header className="masthead">
      <div className="mast-row">
        <Link
          to="/"
          className="mast-home"
          aria-label="Upgrade Gaming PCs home"
          onClick={(event) => navigate(event, '/')}
        >
          <Signature />
        </Link>
        <Navigation navigate={navigate} />
        <div className="mast-actions">
          {account && (
            <NavLink
              className="mast-account"
              to="/account"
              title={account}
              aria-label={account}
              onClick={(event) => navigate(event, '/account')}
            >
              <UserRound size={19} aria-hidden="true" />{account}
            </NavLink>
          )}
          <a
            className="mast-phone"
            href={siteConfig.phoneHref}
            aria-label={'Call the shop at ' + siteConfig.phone}
          >
            <Phone size={17} aria-hidden="true" />
            <span>{siteConfig.phone}</span><b>Call</b>
          </a>
          {ready ? (
            <button
              type="button"
              ref={toggle}
              className="mast-toggle"
              aria-label="Open navigation menu"
              aria-controls="mobile-navigation"
              aria-expanded="false"
              aria-haspopup="dialog"
              onClick={() => {
                // Safari does not focus tapped buttons. Give the native dialog a return point.
                toggle.current?.focus({ preventScroll: true });
                dialog.current?.showModal();
                toggle.current?.setAttribute('aria-expanded', 'true');
              }}
            >
              <Menu size={20} aria-hidden="true" /> Menu
            </button>
          ) : (
            <a className="mast-toggle" href="#footer-navigation" aria-label="Open navigation menu">
              <Menu size={20} aria-hidden="true" /> Menu
            </a>
          )}
        </div>
      </div>
      <dialog
        ref={dialog}
        id="mobile-navigation"
        className="mast-sheet"
        aria-label="Store menu"
        onClose={() => toggle.current?.setAttribute('aria-expanded', 'false')}
        onClick={(event) => {
          if (
            event.target === event.currentTarget &&
            event.clientY < event.currentTarget.getBoundingClientRect().top
          ) {
            dialog.current?.close?.();
          }
        }}
      >
        <div
          className="sheet-bar"
          onPointerDown={(event) => {
            if (!event.isPrimary || (event.target as HTMLElement).closest('button')) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            dragStart.current = event.clientY;
          }}
          onPointerCancel={() => {
            dragStart.current = null;
          }}
          onPointerUp={(event) => {
            if (dragStart.current !== null && event.clientY - dragStart.current > 45)
              dialog.current?.close?.();
            dragStart.current = null;
          }}
        >
          {ready && <LogoPulse scope="sheet"/>}
          <button type="button" aria-label="Close navigation" onClick={() => dialog.current?.close?.()}>
            <X size={19} aria-hidden="true" />Close
          </button>
        </div>
        {/* Mount before the first tap so showModal measures the finished sheet once. */}
        {ready && <Navigation mobile navigate={navigate} />}
        {account && (
          <Link className="sheet-account" to="/account" onClick={(event) => navigate(event, '/account')}>
            <UserRound size={18} aria-hidden="true" />
            {account}
          </Link>
        )}
        <div className="sheet-actions">
          <a href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">
            <MapPin size={17} aria-hidden="true" />
            Directions
          </a>
          <a href={siteConfig.phoneHref}>
            <Phone size={16} aria-hidden="true" />
            Call shop
          </a>
        </div>
      </dialog>
    </header>
  );
}
