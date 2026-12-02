import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { initializeOfflineSupport } from "./lib/offlineApi";
import { getDB } from "./lib/db";

// Initialize offline support (IndexedDB + Sync Manager)
async function initializeApp() {
  try {
    // Initialize IndexedDB
    await getDB();
    console.log('✅ IndexedDB initialized');
    
    // Initialize sync manager
    initializeOfflineSupport();
    console.log('✅ Offline support initialized');
  } catch (error) {
    console.error('❌ Failed to initialize offline support:', error);
  }
}

// Register service worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        console.log('✅ Service Worker registered:', registration.scope);
        
        // Check for updates periodically
        setInterval(() => {
          registration.update();
        }, 60000); // Check every minute
      })
      .catch((error) => {
        console.error('❌ Service Worker registration failed:', error);
      });
  });
}

// Initialize offline support
initializeApp();

createRoot(document.getElementById("root")!).render(<App />);
