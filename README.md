# Uni Care (Vercel + Neon)
1. Create a Neon project and copy its connection string.
2. `npm install`, then `DATABASE_URL="..." SEED_PASSWORD="your-password" npm run setup` (Windows: set the two variables first).
3. Push to GitHub, import in Vercel (framework preset: Other), add DATABASE_URL, AUTH_SECRET, MACHINE_API_KEY from .env.example, deploy.
4. Log in as admin and change every password in Settings. Set ECG and Echo prices.

Machine bridge: POST /api/machine, header x-api-key, body {"bill":"UC-00001","machine":"name","results":[{"parameter":"Hemoglobin","value":"13.2"}]}
