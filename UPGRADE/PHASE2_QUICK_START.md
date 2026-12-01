# Phase 2: PWA Quick Start Guide

## What You Got

Your AttendSync app is now a **Progressive Web App (PWA)**! 

✅ **Installable** - Add to home screen like a native app  
✅ **Offline-capable** - Works without internet after first load  
✅ **Fast** - Cached resources load instantly  
✅ **Mobile-optimized** - Perfect for phones and tablets  

---

## How to Install the App

### On Desktop (Chrome/Edge)

1. Open http://localhost:5000
2. Look for the install icon in the address bar (⊕ or ⬇)
3. Click **"Install AttendSync"**
4. App opens in its own window (no browser UI!)
5. Find it in your Start Menu or Desktop

### On Mobile (Phone/Tablet)

1. **Get your computer's IP address**:
   ```powershell
   ipconfig
   ```
   Look for "IPv4 Address" (e.g., 192.168.1.100)

2. **On your phone**, open browser and visit:
   ```
   http://YOUR-IP:5000
   ```
   Example: `http://192.168.1.100:5000`

3. **Install the app**:
   - **iPhone/iPad**: Tap Share → "Add to Home Screen"
   - **Android**: Tap menu (⋮) → "Add to Home Screen" or "Install app"

4. **Open from home screen** - runs like a native app!

---

## Verify It's Working

### Check Service Worker

1. Open http://localhost:5000
2. Press **F12** (DevTools)
3. Go to **Application** tab
4. Click **Service Workers** in sidebar
5. You should see: `sw.js` - **activated and running** ✅

### Check Manifest

1. In DevTools → **Application** tab
2. Click **Manifest** in sidebar
3. You should see:
   - Name: AttendSync
   - Icons: 8 icons loaded
   - Start URL: /
   - Display: standalone

### Test Offline Mode

1. Visit http://localhost:5000 (loads normally)
2. In DevTools → **Network** tab
3. Check **"Offline"** checkbox
4. Reload the page
5. App still loads! ✅ (from service worker cache)

---

## What Changed

| File | What It Does |
|------|-------------|
| `client/public/manifest.json` | App metadata (name, icons, colors) |
| `client/public/sw.js` | Service worker (offline caching) |
| `client/src/main.tsx` | Registers service worker on load |
| `client/index.html` | PWA meta tags for mobile |
| `client/public/icons/` | App icons (8 sizes) |

---

## Troubleshooting

**"No install button appears"**
- PWA requires HTTPS or localhost
- Check console for manifest errors
- Try Chrome or Edge (best PWA support)

**"Service worker not registering"**
- Check browser console for errors
- Clear cache: DevTools → Application → Clear storage
- Reload page

**"Icons not showing"**
- Icons are placeholders (copied from favicon)
- For custom icons: Open `UPGRADE/generate-icons.html`
- Download icons and replace in `client/public/icons/`

**"Offline mode doesn't work"**
- Visit app online first (to cache assets)
- Check DevTools → Application → Cache Storage
- Should see `attendsync-v1` cache

---

## Next Steps

### Option 1: Test Current Setup
- Install on your phone
- Test offline functionality
- Share with team for testing

### Option 2: Customize Icons
1. Open `UPGRADE/generate-icons.html` in browser
2. Download all icons
3. Replace files in `client/public/icons/`
4. Reload app to see new icons

### Option 3: Start Phase 3
Phase 3 adds full offline functionality:
- Local database (IndexedDB)
- Offline check-ins with sync queue
- Automatic sync when back online
- No internet required for participants

---

## Production Deployment

Ready to deploy? Your PWA can be hosted anywhere:

**Netlify (Recommended - Free)**
```powershell
npm install -g netlify-cli
npm run build
netlify deploy --prod
```

**Vercel**
```powershell
npm install -g vercel
vercel --prod
```

Your app will be live at `https://your-app.netlify.app` and installable from any device worldwide!

---

*Phase 2 complete - Your app is now a PWA!*
