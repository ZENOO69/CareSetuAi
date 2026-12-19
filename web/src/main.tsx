import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/index.css';

async function enableDevelopmentMocks() {
  if (!import.meta.env.DEV || import.meta.env.VITE_USE_LIVE_API === 'true') {
    return;
  }
  const { worker } = await import('./mocks/browser');
  await worker.start({
    onUnhandledFrame: 'bypass',
  });
}

void enableDevelopmentMocks().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
