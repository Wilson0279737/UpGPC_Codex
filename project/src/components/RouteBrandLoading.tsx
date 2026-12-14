import { Component, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useShopMotion } from './experience/useExperienceMotion';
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
      <span/>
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
