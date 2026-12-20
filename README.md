# SpendMate — Personal Expense Tracker & Group Expense Splitter

SpendMate is a full-stack INR expense management and Splitwise-style group expense splitting application.

## Project Structure

```
.
├── backend/                  # Standalone Node.js + Express + Mongoose REST API
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── config/           # Environment & MongoDB connection
│       ├── data/             # Unified MongoDB/Mongoose + local JSON fallback store
│       ├── middleware/       # JWT auth middleware
│       ├── models/           # 9 Mongoose models (Users, Categories, Expenses, Budgets,
│       │                     #   Groups, GroupMembers, GroupExpenses, ExpenseSplits, Payments)
│       ├── routes/           # Complete REST API routes
│       ├── utils/            # Integer paise math, dates, cumulative engine, CSV export
│       ├── app.ts            # Reusable Express app factory
│       └── server.ts         # Standalone API server (port 5000)
├── frontend/                 # React Native + Expo TypeScript app (Android & iOS)
│   ├── .env.example
│   ├── app.json
│   ├── eas.json
│   ├── package.json
│   ├── tsconfig.json
│   ├── App.tsx
│   └── src/
│       ├── api/              # SecureStore-backed API client
│       ├── context/          # AuthContext
│       └── screens/          # Auth, Dashboard, Expenses, Budgets, Groups, Reports
├── src/                      # Live interactive responsive web app (Vite + React + Tailwind)
└── server.ts                 # Root Express + Vite server (port 3000)
```

## Key Features

- **Authentication**: Register, sign in, sign out, profile updates, password changes, and hashed forgot-password tokens with bcrypt password hashing and JWT Bearer authentication.
- **Personal Expense Tracker**: Add, edit, and delete INR expenses (stored as integer paise) with Cash, UPI, or Card payment methods, 9 default categories, and custom category support.
- **Daily Cumulative Engine**: Automatically calculates day totals, running month-to-date cumulative totals, previous day vs. selected day spending, and excludes future-dated entries.
- **Budgets & Overspending Alerts**: Configure daily and monthly category limits. Highlights overspent categories in red with the exact ₹ exceeded and actionable feedback.
- **Group Expense Splitter**: Create/join groups with invite codes, add/invite members, split bills equally (with deterministic remainder paise allocation) or by custom shares, track partial payments, prevent duplicate payment recording via idempotency keys, and enforce an explicit verification workflow (`unpaid` → `pending_verification` → `partial` / `paid`).
- **Reports & CSV Export**: Daily, weekly, monthly, category-wise, group, and outstanding reports with date-range filtering and RFC 4180 CSV export protected against formula injection.
- **Light & Dark Themes**: Complete light and dark mode support.

## Running Locally

### 1. Live Web Preview (Root)
```bash
npm install
npm run dev
```
Runs on `http://localhost:3000`. When `MONGODB_URI` is not set, data persists in `.data/spendmate.json`. Set `MONGODB_URI` in `.env` to persist in MongoDB via Mongoose.

### 2. Standalone Backend API (`backend/`)
```bash
cd backend
cp .env.example .env
# Add MONGODB_URI and optional JWT_SECRET / CORS_ORIGIN
npm install
npm run dev
```

### 3. React Native + Expo Mobile App (`frontend/`)
```bash
cd frontend
cp .env.example .env
# Set EXPO_PUBLIC_API_URL to your running backend URL
npm install
npx expo start
```
Press `a` for Android emulator, `i` for iOS simulator, or build APK/AAB/IPA packages via EAS:
```bash
npx eas build --platform android --profile preview
npx eas build --platform ios --profile production
```
