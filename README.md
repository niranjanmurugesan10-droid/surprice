# Surprise Maker (MERN)

## Setup
1. `server/.env` la `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` set pannunga. Admin password minimum 6 characters irukkanum.
2. `npm run install-all`
3. Dev: `npm run dev`  -> open http://localhost:5173  (API on :5000)
4. Production: `npm run build` then `npm start` -> everything served from http://localhost:5000
   (deploy this one Node app on Render / Railway / VPS; set the same env vars there)

## Vercel deployment
Deploy the frontend and API as separate Vercel projects:

- Frontend: use the repository root as the Root Directory. The root `vercel.json` builds `client/dist`.
- API: use `server` as the Root Directory and select the Express Framework Preset. Leave Build Command and Output Directory overrides unset; Vercel detects the Express app in `server/index.js`. The server build script validates the entrypoint syntax.
- Add `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` to the API project's environment variables.
- Set `VITE_API_BASE_URL` in the frontend project's environment variables to the API deployment origin (no `/api` suffix), then redeploy the frontend.
- Verify the API deployment at `/api/health`; it should return `{"status":"ok","revision":"<commit-sha>"}`. If it returns 404, confirm the API project is deploying the latest commit with `server` as its Root Directory.

The API root may return `Cannot GET /`; its routes are under `/api`.

The production frontend uses `client/.env.production` to send API requests to the deployed server. Update `VITE_API_BASE_URL` there when the backend URL changes. This URL is public configuration, not a secret.

## Admin
Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` (and in your hosting provider's server environment settings). On server startup, the admin account is created or its password is synchronized from these values; the password is stored as a hash. Change `ADMIN_PASSWORD` there to change the admin login password. Sign in with that email and password; admins are sent to `/admin` after login. Do not sign up with the admin email.

## Link approval
Users add a WhatsApp number with country code when signing up. The application only submits a request. Requests appear in the admin dashboard, where the admin can contact applicants on WhatsApp, approve or reject requests, and share approved links. Submitting is safe to retry if the server saved the request but the browser did not receive the response.

Approved surprise links verify the four-digit PIN on the server before returning private surprise content. PINs are stored as bcrypt hashes, and each IP is limited to five attempts per surprise in a 15-minute window. The server trusts one reverse-proxy hop when identifying the client IP; configure the deployment with exactly one trusted proxy in front of the app.
