import { Link } from 'react-router-dom';
export default function NotFoundPage() {
  return <section className="studio-page studio-wrap"><p className="studio-kicker">404</p>
    <h1 className="studio-page-title">Page not found</h1>
    <div className="agency-actions"><Link className="studio-button" to="/products">Shop PCs</Link>
    <Link className="studio-button-secondary" to="/">Back to home</Link></div></section>;
}
