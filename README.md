# CredVault – Certificate Issuing & Verification Platform (Backend API)

Backend REST API for **CredVault**, built with **Node.js (ES Modules)**, **Express.js**, and **MongoDB (Mongoose)**. Designed as the backend API for CredVault, with frontend integration planned as part of Task 4.

---

## Project Structure

```text
├── config/
│   ├── db.js                  # MongoDB connection helper
│   └── env.js                 # Environment variable configuration
├── controllers/
│   ├── adminController.js     # Admin login, applications review, certificate revocation
│   ├── applicationController.js # Public application submission & tracking
│   └── certificateController.js # Public certificate verification
├── middleware/
│   ├── authMiddleware.js      # JWT Bearer authentication guard for admin routes
│   └── errorMiddleware.js     # 404 & centralized error handler
├── models/
│   ├── Admin.js               # Admin schema with bcrypt password hashing
│   ├── Application.js         # Applicant submission schema
│   ├── Certificate.js         # Issued certificate schema
│   └── Counter.js             # Atomic counter for sequential APP-/CERT- IDs
├── routes/
│   ├── adminRoutes.js         # /api/admin/*
│   ├── applicationRoutes.js   # /api/applications/*
│   ├── certificateRoutes.js   # /api/certificates/*
│   └── healthRoutes.js        # /api/health
├── tests/
│   └── api.test.js            # Automated integration test suite
├── utils/
│   ├── idGenerator.js         # Generates APP-0001 and CERT-0001 IDs
│   ├── seedAdmin.js           # CLI/env script to create an admin account
│   └── validators.js          # Request input validation & sanitization
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── server.js                  # Express app entrypoint
```

---

## Installation & Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Example `.env`:

```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/credvault?retryWrites=true&w=majority
JWT_SECRET=your_long_random_secret_here
JWT_EXPIRES_IN=8h
CORS_ORIGIN=http://localhost:5173,http://localhost:3000
```

---

## Configuring MongoDB Atlas

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/atlas) and create a free **M0** cluster.
2. Under **Database Access**, create a database user with **Read and write to any database** permissions and note the username and password.
3. Under **Network Access**, add your IP address (or `0.0.0.0/0` for development/cloud hosting).
4. Click **Connect** -> **Drivers** -> copy the Node.js connection string:
   ```text
   mongodb+srv://<username>:<password>@<cluster-url>/credvault?retryWrites=true&w=majority
   ```
5. Replace `<username>`, `<password>`, and `<cluster-url>`, and paste it into `MONGODB_URI` inside `.env`. Never commit `.env` to version control.

---

## Seeding an Admin User

Create an initial admin account using environment variables or command-line arguments:

```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD=StrongPassword123 npm run seed
```

Or pass arguments directly:

```bash
node utils/seedAdmin.js admin StrongPassword123
```

---

## Running the Server

```bash
# Start server
npm start

# Or run in development mode
npm run dev
```

The server listens on `http://localhost:3000` (or `PORT` from `.env`).

---

## Running Automated Tests

Run the full API integration test suite (uses an isolated in-memory MongoDB engine to verify every endpoint and business rule):

```bash
npm test
```

---

## API Endpoints

### Health Check
- **`GET /api/health`** — Returns server status and MongoDB connection state.

### Public Endpoints
- **`POST /api/applications`**
  - Body: `{ name, phone, gender, city, state }`
  - Returns `201`: `{ success, message, applicationId, status }`
- **`GET /api/applications/track/:applicationId`**
  - Returns `200`: `{ success, applicationId, name, status, submittedAt }` (`404` if not found)
- **`GET /api/certificates/verify/:certificateId`**
  - Returns `200`: `{ success, certificateId, applicationId, name, phone, issuedOn, status }` (`404` if not found; `Revoked` certificates still return `200` with `status: "Revoked"`)

### Admin Endpoints
All `/api/admin/*` routes except `/api/admin/login` require header:
`Authorization: Bearer <token>`

- **`POST /api/admin/login`**
  - Body: `{ username, password }`
  - Returns `200`: `{ success, message, token, admin }` (`401` on invalid credentials)
- **`GET /api/admin/applications`**
  - Returns all applications (optional `?status=Pending|Approved|Rejected`).
- **`PATCH /api/admin/applications/:applicationId/approve`**
  - Approves a `Pending` application and generates a unique `CERT-XXXX` certificate with `Valid` status.
- **`PATCH /api/admin/applications/:applicationId/reject`**
  - Rejects a `Pending` application with optional `{ rejectionReason }`. Does not create a certificate.
- **`GET /api/admin/certificates`**
  - Returns all issued certificates (optional `?status=Valid|Revoked`).
- **`GET /api/admin/certificates/:certificateId/revoke`**
  - Changes a `Valid` certificate's status to `Revoked` without modifying the original application record.
