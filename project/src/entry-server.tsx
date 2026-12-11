import { PassThrough } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth/AuthProvider';
import { getPageSeo, renderPageHead, renderedPageEntries, publicPageEntries } from './config/seo';

export { renderedPageEntries, publicPageEntries };

/** Render the normal app for every visitor, without user-agent-dependent content. */
export async function renderPage(pathname: string, preview = false) {
  const meta = getPageSeo(pathname, { preview });
  const body = await new Promise<string>((resolve, reject) => {
    const output = new PassThrough();
    let html = '';
    let renderError: unknown;
    const timeout = setTimeout(() => { stream.abort(); reject(new Error(`Rendering timed out for ${pathname}`)); }, 15000);
    output.on('data', chunk => { html += String(chunk); });
    output.on('error', error => { clearTimeout(timeout); reject(error); });
    output.on('end', () => { clearTimeout(timeout); if (renderError) reject(renderError); else resolve(html); });
    const stream = renderToPipeableStream(
      <StaticRouter location={pathname}><AuthProvider><App /></AuthProvider></StaticRouter>,
      {
        onAllReady() { stream.pipe(output); },
        onShellError(error) { clearTimeout(timeout); reject(error); },
        onError(error) { renderError = error; },
      },
    );
  });
  return { body, head: renderPageHead(meta), status: meta.status, canonical: meta.canonical, robots: meta.robots };
}
