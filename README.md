# ⛩️ OTAKU CHAT — Full Setup Guide

> Anonymous random chat platform with economy system, avatar shop, premium membership, and admin panel.

---

## 📁 Project Structure

```
otaku-chat/
├── backend/
│   ├── models/
│   │   ├── User.js             — User accounts, stones, premium
│   │   ├── ShopItem.js         — Avatar shop items
│   │   ├── Transaction.js      — Stone transaction history
│   │   ├── PaymentRequest.js   — WhatsApp payment requests
│   │   ├── Report.js           — User reports
│   │   └── PremiumPlan.js      — Admin-configurable plans
│   ├── routes/
│   │   ├── auth.js             — Google OAuth, guest login, daily reward
│   │   ├── shop.js             — Buy/equip avatars, buy premium with stones
│   │   ├── payment.js          — Payment request submission
│   │   ├── report.js           — Submit reports
│   │   └── admin.js            — Full admin control API
│   ├── middleware/
│   │   └── auth.js             — JWT protect, adminProtect, optionalAuth
│   ├── socket.js               — Socket.IO chat matchmaking engine
│   ├── server.js               — Express + Socket.IO entry point
│   ├── package.json
│   └── .env.example
│
└── frontend/
    ├── public/
    │   └── index.html
    ├── src/
    │   ├── context/
    │   │   └── AuthContext.js  — Global auth state
    │   ├── components/
    │   │   └── Navbar.js       — Navigation bar
    │   ├── pages/
    │   │   ├── LoginPage.js    — Google OAuth + Guest login
    │   │   ├── HomePage.js     — Landing + daily reward
    │   │   ├── ChatPage.js     — Real-time anonymous chat
    │   │   ├── ShopPage.js     — Avatar shop with buy/equip
    │   │   ├── MarketPage.js   — Buy premium & stones
    │   │   ├── ProfilePage.js  — User profile management
    │   │   └── AdminPage.js    — Full admin control panel
    │   ├── App.js              — Routing
    │   ├── index.js            — React entry point
    │   └── index.css           — Anime dark theme styles
    ├── package.json
    └── .env.example
```

---

## 🚀 Step-by-Step Setup

### STEP 1 — Prerequisites

Make sure you have installed:
- **Node.js** v18+ → https://nodejs.org
- **npm** (comes with Node.js)
- A **MongoDB Atlas** account (free) → https://mongodb.com/atlas
- A **Google Cloud Console** account (for OAuth)

---

### STEP 2 — MongoDB Atlas Setup

1. Go to https://mongodb.com/atlas and create a free account
2. Create a new **Cluster** (free M0 tier is fine)
3. Under **Database Access** → Add a new user with password
4. Under **Network Access** → Add IP Address → `0.0.0.0/0` (allow all)
5. Click **Connect** → **Connect your application**
6. Copy the connection string: `mongodb+srv://USERNAME:PASSWORD@cluster0.xxxxx.mongodb.net/`
7. Replace `<password>` with your actual password
8. Add `otakuchat` as the database name: `...mongodb.net/otakuchat?retryWrites=true`

---

### STEP 3 — Google OAuth Setup

1. Go to https://console.cloud.google.com
2. Create a new project (or select existing)
3. Go to **APIs & Services** → **Credentials**
4. Click **Create Credentials** → **OAuth 2.0 Client IDs**
5. Application type: **Web application**
6. Authorized JavaScript origins:
   - `http://localhost:3000`
   - `https://yourdomain.com` (for production)
7. Authorized redirect URIs: (leave empty for token-based flow)
8. Copy the **Client ID** — you'll need it for both backend and frontend

---

### STEP 4 — Backend Setup

```bash
# Navigate to backend folder
cd otaku-chat/backend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your values
nano .env   # or use any text editor
```

**Fill in your `.env`:**
```env
PORT=5000
NODE_ENV=development

# Your MongoDB Atlas connection string
MONGODB_URI=mongodb+srv://youruser:yourpassword@cluster0.xxxxx.mongodb.net/otakuchat?retryWrites=true&w=majority

# Change these secrets to long random strings!
JWT_SECRET=some_long_random_secret_string_here_123456
ADMIN_JWT_SECRET=another_long_random_secret_for_admin_789

# Your Google OAuth Client ID
GOOGLE_CLIENT_ID=123456789-abcdefg.apps.googleusercontent.com

FRONTEND_URL=http://localhost:3000

# Admin login credentials (CHANGE THESE!)
ADMIN_USERNAME=admin
ADMIN_PASSWORD=YourSecureAdminPassword123!

DAILY_STONE_REWARD=3

# Your WhatsApp number for payments
WHATSAPP_NUMBER=+8801619738500
```

```bash
# Start the backend
npm run dev
```

You should see:
```
✅ MongoDB connected
🚀 Otaku Chat server running on port 5000
📡 Socket.IO ready
```

---

### STEP 5 — Frontend Setup

```bash
# Open a NEW terminal tab/window
cd otaku-chat/frontend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env
nano .env
```

**Fill in your frontend `.env`:**
```env
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_SOCKET_URL=http://localhost:5000
REACT_APP_GOOGLE_CLIENT_ID=123456789-abcdefg.apps.googleusercontent.com
REACT_APP_WHATSAPP=+8801XXXXXXXXX
```

```bash
# Start the frontend
npm start
```

The app will open at http://localhost:3000 🎉

---

### STEP 6 — Access Admin Panel

1. Go to http://localhost:3000/admin
2. Login with:
   - **Username:** `admin` (or what you set in .env)
   - **Password:** `YourSecureAdminPassword123!`

**From the admin panel you can:**
- View all users, ban/unban, edit stones/premium
- Add avatar items to the shop (paste image URLs)
- Approve/reject payment requests
- Review user reports
- See transaction history

---

### STEP 7 — Add Shop Items (First Time)

1. Login to Admin Panel → Shop Management
2. Click **"+ Add Item"**
3. Fill in:
   - **Name:** e.g. "Nezuko Avatar"
   - **Image URL:** Paste any anime image URL (e.g. from Pinterest, Pexels, etc.)
   - **Price:** e.g. `50` (Magical Stones)
   - **Category:** anime / cool / vip / rare / premium / general
   - **Premium Only:** ✓ check for exclusive items
4. Click **Create**

> 💡 Tip: Use high-quality square anime images (400x400px or larger) for best results.

---

## 🔐 Default Admin Credentials

| Field | Default Value |
|-------|--------------|
| URL | http://localhost:3000/admin |
| Username | `admin` |
| Password | Set in your `.env` file |

**⚠️ IMPORTANT: Change the default password before going to production!**

---

## 💎 Economy System Summary

| Action | Stones |
|--------|--------|
| Welcome bonus (new account) | +10 ✨ |
| Daily login reward | +3 ✨ |
| Buy avatar from shop | -varies ✨ |
| Buy 30-day premium | -250 ✨ |
| Admin can grant/deduct | any amount |

---

## 👑 Premium System

| Plan | Price (Taka) | Price (Stones) |
|------|-------------|----------------|
| 7 Days | ৳15 | — |
| 30 Days | ৳50 | 250 ✨ |

**Premium benefits:**
- ★ "Premium Otaku" badge next to name
- Access to premium-only avatar items
- Can upload custom profile pictures
- Golden avatar glow effect

---

## 💳 Payment Flow (WhatsApp)

1. User visits **Market** page
2. Selects a plan → clicks **"Buy via WhatsApp"**
3. Sends money to your WhatsApp number
4. User enters their Transaction ID in the form
5. Admin sees the request in **Admin Panel → Payments**
6. Admin clicks **Approve** → user is automatically credited

---

## 🔌 API Endpoints Reference

### Auth
| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/auth/google` | Google OAuth login |
| POST | `/api/auth/guest` | Guest login |
| GET | `/api/auth/me` | Get current user |
| POST | `/api/auth/daily-reward` | Claim daily stones |
| PUT | `/api/auth/profile` | Update name/bio |

### Shop
| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/shop` | List shop items |
| POST | `/api/shop/buy/:id` | Buy an item |
| POST | `/api/shop/equip/:id` | Equip avatar |
| POST | `/api/shop/unequip` | Use default avatar |
| POST | `/api/shop/buy-premium-stones` | Buy premium with stones |

### Admin (requires admin JWT)
| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/admin/login` | Admin login |
| GET | `/api/admin/stats` | Dashboard stats |
| GET | `/api/admin/users` | List users |
| PUT | `/api/admin/users/:id` | Edit user |
| POST | `/api/admin/users/:id/stones` | Add/remove stones |
| POST | `/api/admin/users/:id/premium` | Grant premium |
| GET/POST/PUT/DELETE | `/api/admin/shop` | Manage shop items |
| GET | `/api/admin/payments` | View payment requests |
| POST | `/api/admin/payments/:id/approve` | Approve payment |
| POST | `/api/admin/payments/:id/reject` | Reject payment |
| GET | `/api/admin/reports` | View reports |
| GET | `/api/admin/transactions` | Transaction history |

---

## 🌐 Production Deployment

### Backend (e.g. Railway, Render, Heroku):
1. Push code to GitHub
2. Connect to Railway/Render
3. Set all environment variables
4. Set `NODE_ENV=production`
5. Change `FRONTEND_URL` to your actual domain

### Frontend (e.g. Vercel, Netlify):
1. Push frontend code to GitHub
2. Connect to Vercel
3. Set environment variables:
   - `REACT_APP_API_URL=https://your-backend.railway.app/api`
   - `REACT_APP_SOCKET_URL=https://your-backend.railway.app`
   - `REACT_APP_GOOGLE_CLIENT_ID=your_client_id`
4. Add your Vercel domain to Google OAuth allowed origins

---

## 🛡️ Security Checklist

- [ ] Change default admin username & password
- [ ] Use strong, unique JWT secrets (32+ random characters)
- [ ] Set `NODE_ENV=production` in production
- [ ] Restrict MongoDB Atlas IP to your server IP in production
- [ ] Add your production domain to Google OAuth console
- [ ] Enable HTTPS (handled automatically by Vercel/Railway)

---

## 🐛 Troubleshooting

**"Cannot connect to MongoDB"**
→ Check your MONGODB_URI in .env, ensure IP 0.0.0.0/0 is whitelisted in Atlas

**"Google login failed"**
→ Ensure GOOGLE_CLIENT_ID matches in both .env files, check Google Console origins

**"Socket.IO not connecting"**
→ Make sure REACT_APP_SOCKET_URL points to the backend, check CORS settings

**"Admin login fails"**
→ Double-check ADMIN_USERNAME and ADMIN_PASSWORD in backend .env

---

## 📞 Support

This is a fully working foundation. You can extend it with:
- Image upload via Cloudinary (for avatar uploads without URLs)
- Email notifications for payment approvals
- Chat message history database storage
- User blocking system
- Emoji reactions in chat
- Voice/video chat (WebRTC)

---

*Built with ❤️ for the otaku community*
