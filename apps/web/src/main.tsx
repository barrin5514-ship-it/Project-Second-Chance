import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import FoundationLanding from './foundation/FoundationLanding';
import AccountPage from './account/AccountPage';
import CasesPage from './cases/CasesPage';
import LegalPage from './legal/LegalPage';
import './styles.css';

const container = document.getElementById('root');
if (container === null) throw new Error('Missing #root');

const root = createRoot(container);
const path = window.location.pathname.replace(/\/+$/, '');

if (path === '/account') {
  root.render(
    <StrictMode>
      <AccountPage />
    </StrictMode>,
  );
} else if (path === '/legal') {
  root.render(
    <StrictMode>
      <LegalPage />
    </StrictMode>,
  );
} else if (path === '/cases') {
  root.render(
    <StrictMode>
      <CasesPage />
    </StrictMode>,
  );
} else if (path === '/myra') {
  // The conversation route is not deployed; the page uses the deterministic
  // simulated client, which makes no request and contacts no AI provider.
  void Promise.all([import('./myra/MyraPage'), import('./myra/myraConversationClient')])
    .then(([myra, conversation]) => {
      root.render(
        <StrictMode>
          <myra.default conversation={conversation.createSimulatedConversationClient()} />
        </StrictMode>,
      );
    })
    .catch(() => {
      root.render(
        <StrictMode>
          <main className="foundation-page">
            <h1>Myra guidance unavailable</h1>
            <p role="alert">The local Myra page could not be loaded.</p>
            <a href="/dashboard">Open the dashboard</a>
          </main>
        </StrictMode>,
      );
    });
} else if (path === '/dashboard/live') {
  // CP-P10 live local dashboard: real loopback API for the signed-in owner's
  // synthetic case/document. Never sends records to a provider.
  void import('./dashboard/DashboardLivePage')
    .then((live) => {
      root.render(
        <StrictMode>
          <live.default />
        </StrictMode>,
      );
    })
    .catch(() => {
      root.render(
        <StrictMode>
          <main className="foundation-page">
            <h1>Live dashboard unavailable</h1>
            <p role="alert">The live dashboard could not be loaded.</p>
            <p>
              <a href="/dashboard">Open the UI-only preview</a>
            </p>
          </main>
        </StrictMode>,
      );
    });
} else if (path === '/dashboard' || path.startsWith('/dashboard/')) {
  // UI-only dashboard preview: fictional data through a synthetic client
  // double; no extraction API or provider is called.
  void import('./dashboard/DashboardApp')
    .then((dashboard) => {
      root.render(
        <StrictMode>
          <dashboard.default initialView={dashboard.viewFromPath(path)} />
        </StrictMode>,
      );
    })
    .catch(() => {
      root.render(
        <StrictMode>
          <main className="foundation-page">
            <h1>Dashboard preview unavailable</h1>
            <p role="alert">The dashboard preview could not be loaded.</p>
            <p>
              <a href="/">Back to the foundation page</a>
            </p>
          </main>
        </StrictMode>,
      );
    });
} else if (path === '/mira') {
  // The separately approved Mira connection test is opt-in: load its page and
  // the provider SDK only here, never on the foundation landing.
  void Promise.all([import('./App'), import('./avatar/sdk'), import('@nuancelabs/js-sdk')])
    .then(([appModule, sdkModule, nuanceModule]) => {
      sdkModule.registerNuanceSdk(
        nuanceModule.createNuanceConversation as unknown as import('./avatar/sdk').NuanceFactory,
      );
      root.render(
        <StrictMode>
          <appModule.default />
        </StrictMode>,
      );
    })
    .catch(() => {
      root.render(
        <StrictMode>
          <main className="foundation-page">
            <h1>Mira connection test unavailable</h1>
            <p role="alert">The optional Mira connection test could not be loaded.</p>
            <p>
              <a href="/">Back to the foundation page</a>
            </p>
          </main>
        </StrictMode>,
      );
    });
} else {
  root.render(
    <StrictMode>
      <FoundationLanding />
    </StrictMode>,
  );
}
