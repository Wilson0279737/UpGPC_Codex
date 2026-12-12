import { Component, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import ResponsiveImage from './ui/ResponsiveImage';
import { useShopMotion } from './ShopEffects';
/** The branded fallback only exists during a genuine Suspense wait. No minimum duration. */
export function RouteBrandLoading({ message }: { message: string }) {
  const [show, setShow] = useState(false);
  const motion = useShopMotion();
  useEffect(() => {
    const timer = window.setTimeout(() => setShow(true), 180);
    return () => window.clearTimeout(timer);
  }, []);
  return <div className="route-brand-loading">
    {show && motion?.enabled && <div className="route-brand-art" aria-hidden="true">
      <div className="brand-halo"/>
      <svg className="brand-circuit" viewBox="0 0 360 190" fill="none" aria-hidden="true">
        <g className="brand-circuit-base" stroke="currentColor" strokeWidth="1"><path d="M0 25H53L82 54H125M0 165H53L82 136H125M360 25H307L278 54H235M360 165H307L278 136H235"/><circle cx="180" cy="95" r="85" strokeDasharray="2 6"/></g>
        <g className="brand-circuit-live" stroke="currentColor" strokeWidth="2"><path pathLength="1" d="M0 25H53L82 54H125"/><path pathLength="1" d="M0 165H53L82 136H125"/><path pathLength="1" d="M360 25H307L278 54H235"/><path pathLength="1" d="M360 165H307L278 136H235"/></g>
      </svg>
      <div className="brand-plate"><div className="brand-plate-inner"><ResponsiveImage src="/ChatGPT Image Jun 9, 2025, 12_57_49 PM.png" alt="" sizes="290px" className="brand-logo" loading="eager"/><span className="brand-light-sweep"/></div></div>
    </div>}
    <p className="route-brand-status" role="status">{show ? message : <span className="sr-only">{message}</span>}</p>
  </div>;
}
export class RouteLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="route-load-error" aria-labelledby="route-load-error-title">
      <h1 id="route-load-error-title">This page couldn’t open.</h1>
      <p>Reload to try again, or keep browsing the shop.</p>
      <div className="agency-actions"><button type="button" className="studio-button" onClick={()=>window.location.reload()}>Reload page</button><Link to="/products" className="studio-button-secondary">Shop PCs</Link></div>
    </section>;
  }
}
