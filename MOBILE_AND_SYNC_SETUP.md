# MobileShop POS — Mobile APK & Supabase Sync Setup

## 1. Supabase Free Tier Setup (1-time, ~3 minutes)

1. Go to [supabase.com](https://supabase.com) and create a free account + New Project.
2. Open **SQL Editor** in your Supabase dashboard, paste the contents of `supabase/schema.sql`, and click **Run**.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public** key (`eyJhbGci...`)
4. In **MobileShop POS** (both Desktop and Mobile APK):
   - Go to **Settings → Offline & Backup → Supabase Two-Way Sync**
   - Paste the **Project URL** and **Anon Key**, enable **Auto-sync**, and click **Save & Test**, then **Sync Now**.

---

## 2. Build Android APK via GitHub Actions (100% Free)

1. Create a new repository on GitHub (e.g., `MobileShopPOS`).
2. Push this folder to GitHub:
   ```bash
   git remote add origin https://github.com/<YOUR_USERNAME>/MobileShopPOS.git
   git branch -M main
   git push -u origin main
   ```
3. Open your GitHub repository → **Actions** tab → **Build Android APK**.
4. Once the workflow finishes (~3–5 mins), click the run and download **MobileShopPOS-debug-apk** from **Artifacts**.
5. Unzip it and install `app-debug.apk` on your Android phone.
