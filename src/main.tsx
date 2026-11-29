import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';

let swReloading = false;

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    // Seamlessly activate new service worker on iPhone PWA without clearing IndexedDB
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
    // Reload once when an updated service worker takes control so installed iOS PWAs pick up UI fixes cleanly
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
