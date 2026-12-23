# JH Digital Invitation — Auto-Sync Setup Guide

Is setup ke baad jab bhi aap **CraftyArt** (`https://jhdigitalinvitation.online/`) par naya design add karoge, yeh portfolio **apne aap update** ho jaayega — roz **subah 9 baje aur raat 9 baje IST**, aur jab chaho **1-click** se bhi!

---

## Step 1: GitHub Repository Banao (5 Minute)
1. [github.com](https://github.com) par free account banao (agar pehle se hai toh login karo).
2. Top-right **`+` → New repository** click karo.
   - Name: `jh-digital-invitation-portfolio`
   - Public (ya Private — agar GitHub Pages free chahiye toh **Public** rakho).
3. Is poori directory ki files upload karo (Git ya GitHub upload se — dhyan rahe `.github/workflows/sync-portfolio.yml` aur `scripts/sync_from_craftyart.mjs` bhi upload hon!).

---

## Step 2: Website Live Karo (Free Hosting)

### Option A: GitHub Pages (Sabse Simple, Free)
1. Repo ke **Settings → Pages** mein jao.
2. **Source:** `Deploy from a branch` → Branch: `main` → Folder: `/ (root)` → **Save**.
3. 1 minute mein aapko live URL mil jaayega: `https://<your-username>.github.io/jh-digital-invitation-portfolio/`

### Option B: Netlify / Vercel (Custom Domain ke liye Best!)
1. [netlify.com](https://netlify.com) ya [vercel.com](https://vercel.com) pe GitHub account se login karo.
2. **Import repository** → `jh-digital-invitation-portfolio` select karo.
3. Build command **khali chhod do** (kyunki ye pure HTML/CSS/JS site hai!) aur Publish directory `.` rakho → **Deploy**.
4. Chaho toh apna custom subdomain connect kar lo: e.g. **`portfolio.jhdigitalinvitation.online`** ya **`studio.jhdigitalinvitation.online`**.

---

## Step 3: Auto-Sync ON Karo (1-Click)
1. Apne GitHub repo ke **Actions** tab mein jao.
2. Left side mein **"Sync CraftyArt Designs to Portfolio"** click karo.
3. **Enable workflow** (agar pooche) → phir **Run workflow** dabake ek baar test kar lo.
4. Ab jab bhi `jhdigitalinvitation.online` pe naya design aayega:
   - Script sirf **naye designs** dhoondhegi (purane 95 safe rahenge, duplicate nahi hoga).
   - Category (`Gujarati Wedding`, `Simant & Baby Shower`, `Royal & Indian`, `Krishna & Divine`, `Caricature & Couple`) automatically assign hogi.
   - **Naye designs portfolio mein sabse upar (`featured`)** aur updated total count (`96`, `97`, `100`...) ke saath dikhenge!
   - GitHub automatic commit karega → GitHub Pages / Netlify / Vercel 30 second mein live update ho jaayega.

> **Important Note:** Agar kabhi CraftyArt apna layout badal de ya bot check laga de, toh script safely ruk jaayegi aur aapka purana data **bilkul delete nahi hoga**.

---

## Prices ya Text Kaise Badlein?
Sirf [`data.js`](data.js) file edit karo (GitHub pe file kholke pencil icon dabao):
- **Packages / Prices:** `packages:` section mein `₹499`, `₹1,199`, `₹2,499` apne hisaab se badal lo.
- **WhatsApp / Email:** `brand:` section mein update karo.
- Save karte hi live site update ho jaayegi!
