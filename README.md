# Surprise Maker (MERN)

## Setup
1. `server/.env` la edit pannunga: MONGO_URI, JWT_SECRET, ADMIN_EMAIL, PRICE, UPI_ID
2. Replace `client/public/qr.png` with your UPI QR
3. `npm run install-all`
4. Dev: `npm run dev`  -> open http://localhost:5173  (API on :5000)
5. Production: `npm run build` then `npm start` -> everything served from http://localhost:5000
   (deploy this one Node app on Render / Railway / VPS; set the same env vars there)

The production frontend uses `client/.env.production` to send API requests to the deployed server. Update `VITE_API_BASE_URL` there when the backend URL changes. This URL is public configuration, not a secret.

## Admin
Sign up in the app with the email you put in ADMIN_EMAIL -> that account is the admin (/admin page).

## Link approval
Users add a WhatsApp number with country code when signing up. Existing accounts without a saved number are asked for one when submitting payment details. The request appears in the admin page as pending. The admin can review the payment, approve the request to generate its link, then copy and send that link to the user's WhatsApp manually. The user sees a confirmation that the admin will send the link via WhatsApp after approval.
