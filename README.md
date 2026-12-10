# TripSangi

TripSangi is a MERN travel marketplace for hotel and transport discovery and booking. The Express server provides the API and serves the built React application in production.

## Project map

The repository keeps the React application and API in separate folders:

| Path | Responsibility |
| --- | --- |
| `project/src/App.tsx` | Browser routes, page composition and authentication guards. |
| `project/src/pages/User/` | Public discovery, hotel details, transport and customer booking pages. |
| `project/src/pages/HotelOwner/` | Hotel owner dashboard, team management and hotel inventory. |
| `project/src/pages/HotelManager/` | Hotel operations, bookings, room status and availability. |
| `project/src/pages/HotelManager/ManagerAvailabilityPanel.tsx` | Date search, live room totals and expandable physical-room availability UI. |
| `project/src/pages/admin/` | Admin and Super Admin tools. |
| `project/src/components/` | Shared navigation, access guards and verification workflows. |
| `project/src/contexts/` | Authentication and theme state. |
| `server/routes/` | HTTP endpoints; route files delegate core business rules to services. |
| `server/services/` | Reusable authorization, booking, payout and secure-storage rules. |
| `server/models/` | Mongoose models and data validation. |
| `server/middleware/` | Authentication, uploads and request-level access checks. |
| `server/tests/` | Fast unit tests for security and marketplace invariants. |

### Change workflow

1. Find the route in `project/src/App.tsx` and page/component in the relevant feature folder. Keep complex dashboard tabs in focused feature components, as with `ManagerAvailabilityPanel`.
2. Find the matching API registration in `server/index.js`, then its route and service.
3. Keep role and record ownership checks in the API. UI visibility is not authorization.
4. Add fields to the relevant model and API response type together. Keep private fields excluded by default.
5. Run `npm run lint`, `npm run typecheck`, `npm run test:unit`, and `npm run build` before shipping. The database-backed `npm test` additionally needs a working test MongoDB URI.

Hotel owner verification pages live at `/hotel-owner/dashboard/verification/:step`. KYC approval is the backend gate for bank submission and Razorpay Route onboarding. Razorpay status remains provider-confirmed; do not use a frontend flag to enable payouts.

### Responsive layout conventions

- Start with the narrow-screen layout, then add `sm:`, `md:`, `lg:`, `xl:` and `2xl:` changes only when content benefits from more space.
- `PartnerDashboardNav` owns the partner sidebar and phone bottom bar. Keep page content clear of the fixed navigation with `safe-bottom-content`; use `md:pl-64` when the desktop sidebar is present.
- `AdminLayout` owns the admin desktop sidebar and phone drawer. Feature pages should not add another sidebar.
- Wide data tables may scroll inside their own `overflow-x-auto` wrapper. Avoid setting a minimum width on the page or body.
- Modals should fit the dynamic viewport and scroll internally, so forms remain reachable on short phone screens.
- Test key user flows at 320px, 390px, 768px, 1024px and 1440px widths. Check that navigation remains reachable, forms do not overflow, and only intentionally wide tables scroll horizontally.

## Requirements

- Node.js 20 or later
- MongoDB database (MongoDB Atlas for production)
- Razorpay credentials for online payments
- A stable 32-byte encryption key for private hotel-owner documents

## Local setup

1. Install dependencies from the repository root:

   ```sh
   npm ci
   ```

2. Copy `.env.example` to `server/.env` and fill in the local values. Keep `server/.env` private and do not commit it.

3. Start the API and Vite development server:

   ```sh
   npm run dev
   ```

   The web app runs at `http://localhost:5173`; the API runs at `http://localhost:5000`.

## Environment variables

Set these in `server/.env` locally and in your hosting provider's private environment settings in production:

| Variable | Purpose |
| --- | --- |
| `PORT` | API port; production platforms may assign this automatically. |
| `MONGO_URI` | MongoDB connection string. Use a restricted production database user. |
| `JWT_SECRET` | Long, random secret for authentication tokens. |
| `VENDOR_PII_ENCRYPTION_KEY` | Exactly 64 hex characters (32 random bytes) for encrypting owner documents. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Keep a secure backup and never rotate it without a data migration. |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Server-side Razorpay API credentials. Never expose the secret in frontend variables. |
| `RAZORPAY_ROUTE_ENABLED` | Keep `false` until Razorpay approves Route for the platform and the transfer flow is verified. |
| `RAZORPAY_WEBHOOK_SECRET` | Secret used to verify Razorpay webhook requests. |
| `CLOUDINARY_CLOUD`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary image storage credentials. `CLOUDINARY_CLOUD_NAME` remains supported as a legacy alias. |
| `GEOAPIFY_API_KEY` | Optional map/routing integration key. |
| `FRONTEND_URL`, `CORS_ORIGINS` | Public app origin(s), required for production cross-origin requests and invitation links. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional email delivery for manager invitations. |

The document encryption key must be identical across deploys. Losing it makes encrypted owner documents unreadable. Set all secrets using the host's environment-variable interface, not in Git or frontend `VITE_*` variables.

## Checks

```sh
npm run typecheck
npm run test:unit
npm run build
```

`npm test` runs database-backed API tests and requires a reachable test MongoDB instance configured through `MONGO_URI`.

## Production hosting

The app needs a Node.js web-app service because the Express API handles authentication, bookings, Razorpay payments, and encrypted uploads. A static-only hosting target is not sufficient. The root scripts used by a Node host are:

- Build: `npm ci && npm run build`
- Start: `npm start`
- Health check: `/api/health`

The server serves `project/dist` when it exists. Since frontend and API share one origin in this deployment, leave `VITE_BACKEND_SERVER` and `VITE_API_BASE_URL` unset when building.

Before going live, configure MongoDB Atlas network access and credentials, Cloudinary, HTTPS, CORS origins, Razorpay production credentials and webhook URL, and a durable backup of `VENDOR_PII_ENCRYPTION_KEY`. Confirm hotel owner KYC and Razorpay Route settlement eligibility before allowing marketplace bookings.

### Hostinger deployment

On a Hostinger plan that supports Node.js Web Apps, create a Web App from hPanel and import this GitHub repository. Set the build command to `npm ci && npm run build`, the start command to `npm start`, and add the production variables above in the app's environment settings. Use the temporary domain to test `/api/health`, account creation, and booking flows before connecting the real domain.

If the domain is registered in another Hostinger account, add it to the hosting account's Web App setup and complete the ownership verification Hostinger requests (usually a TXT record). Then update DNS from the account that controls the domain. Use the exact DNS records Hostinger displays; keep existing MX records if email is hosted elsewhere. See [Hostinger's Node.js Web App guide](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) and [domain ownership verification guide](https://www.hostinger.com/support/4771440-how-to-verify-domain-ownership-at-hostinger/).
