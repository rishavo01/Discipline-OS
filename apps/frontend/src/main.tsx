import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/react';
import { registerSW } from 'virtual:pwa-register';
import {
  CLERK_PUBLISHABLE_KEY,
  getDisciplineClerkAppearance,
  isClerkConfigured,
  isDocumentDarkTheme,
} from '@/lib/clerkConfig';
import './index.css';
import App from './App';

let swReloading = false;

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    void updateSW(true);
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    const checkForUpdates = () => {
      if (navigator.onLine) {
        void registration.update().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdates();
    });
    window.addEventListener('online', checkForUpdates);
  },
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloading) return;
    if (navigator.serviceWorker.controller) {
      const key = 'dos-sw-reloaded-at';
      const last = Number(sessionStorage.getItem(key) ?? '0');
      if (Date.now() - last > 10_000) {
        swReloading = true;
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    }
  });
}

const rootElement = document.getElementById('root')!;

createRoot(rootElement).render(
  <StrictMode>
    {isClerkConfigured ? (
      <ClerkProvider
        publishableKey={CLERK_PUBLISHABLE_KEY}
        afterSignOutUrl="/"
        appearance={getDisciplineClerkAppearance(isDocumentDarkTheme())}
      >
        <App />
      </ClerkProvider>
    ) : (
      <App />
    )}
  </StrictMode>
);
