# Surprise Maker (MERN)

## Setup
1. `server/.env` la edit pannunga: MONGO_URI, JWT_SECRET, ADMIN_EMAIL, PRICE, UPI_ID
2. `npm run install-all`
3. Dev: `npm run dev`  -> open http://localhost:5173  (API on :5000)
4. Production: `npm run build` then `npm start` -> everything served from http://localhost:5000
   (deploy this one Node app on Render / Railway / VPS; set the same env vars there)

The production frontend uses `client/.env.production` to send API requests to the deployed server. Update `VITE_API_BASE_URL` there when the backend URL changes. This URL is public configuration, not a secret.

## Admin
Set `ADMIN_EMAIL` in `server/.env`, then sign up in the app using that same email and a password you choose. That account gets admin access at `/admin`. There are no default admin credentials; passwords are stored as hashes and cannot be read back.

## Link approval
Users add a WhatsApp number with country code when signing up. The application form only submits the request; it does not collect payment or ask for UTR/payment screenshots. After submission, the request appears in the admin page as pending. The admin collects payment separately, verifies it, approves the request to generate its link, then sends that link to the user's WhatsApp manually.
