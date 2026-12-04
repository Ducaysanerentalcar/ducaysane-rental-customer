# Ducaysane Rental Car – Customer Android App

React + Vite + Capacitor customer-facing app starter. It is a separate project from the existing admin app.

## Features included
- Somali customer-facing car catalog
- Search and car details
- Rental date selection
- Customer name + phone (no account required)
- Rental request saved to a separate `rental_requests` table in Supabase
- Mobile responsive UI

## Setup
1. Create a NEW GitHub repository for this project (do not replace the admin repository).
2. Upload these project files to the new repository.
3. In Vercel, import the new repo and set Root Directory to `./`.
4. Add environment variables from `.env.example`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Deploy the website to test it on a phone.
6. To build Android, install Node.js and Android Studio on a computer, then run:
   ```bash
   npm install
   npm run build
   npx cap add android
   npx cap sync android
   npx cap open android
   ```
   Android Studio can build an APK for testing and an AAB for Play Store.

## Supabase SQL
Run `supabase-rental-requests.sql` in Supabase SQL Editor.
The app reads your existing `cars` table and inserts customer requests into `rental_requests`.
Because the existing `cars`/`rentals` schema may have required columns and RLS policies, this starter intentionally does not write directly into the admin `rentals` table. Link requests to the admin workflow after verifying your schema.

## Important
- Keep the Supabase anon key in frontend env only; never place a service-role key in the app.
- Configure RLS before public launch.
- Car data fields are read flexibly, but adjust `src/App.jsx` mapping if your `cars` table uses different field names.
- Google Play publication requires a Play Console account, store listing, privacy policy, and Google review.
