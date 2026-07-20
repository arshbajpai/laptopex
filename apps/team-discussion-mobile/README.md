# Laptopex Team Discussion (Android APK)

Dedicated mobile app for **Team Discussion only**:
- Login
- Thread list
- Chat
- Logout
- User-wise push notifications via **FCM**

No admin left menu and no other admin modules.

## 1. Prerequisites

1. Node.js 20+
2. Expo account (`npx expo login`)
3. EAS CLI:
   - `npm install -g eas-cli`
4. Firebase project (Android app created)

## 2. Mobile App Setup

Run inside app directory:

```bash
cd /var/www/laptopex/apps/team-discussion-mobile
cp .env.example .env
npm install
```

## 3. Firebase (FCM) Setup - Step by Step

### A) Create Android app in Firebase
1. Firebase Console -> Project Settings -> Add app -> Android
2. Package name must be exactly:
   - `com.laptopex.teamdiscussion`
3. Download `google-services.json`
4. Place it here:
   - `/var/www/laptopex/apps/team-discussion-mobile/google-services.json`

### B) Create Firebase service account for backend
1. Firebase Console -> Project Settings -> Service accounts
2. Generate new private key (JSON)
3. On server, set one of these env vars for admin app:
   - `FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'`
   - OR `FIREBASE_SERVICE_ACCOUNT_BASE64='<base64-json>'`

This is required because backend sends message push to recipient users.

## 4. Backend APIs Used

Mobile auth:
- `POST /api/mobile/auth/login`
- `GET /api/mobile/auth/me`
- `POST /api/mobile/auth/logout`

Team discussion:
- `GET /api/admin/team-discussion/threads`
- `POST /api/admin/team-discussion/threads` (`open_direct`)
- `GET /api/admin/team-discussion/threads/:threadId/messages`
- `POST /api/admin/team-discussion/threads/:threadId/messages`
- `POST /api/admin/team-discussion/threads/:threadId/state`

Push token registration:
- `POST /api/mobile/team-discussion/device-token`
- `DELETE /api/mobile/team-discussion/device-token`

## 5. Build APK (Direct Install)

```bash
cd /var/www/laptopex/apps/team-discussion-mobile
eas build:configure
eas build --platform android --profile preview
```

`preview` profile is configured to produce **APK** in `eas.json`.

After build completes:
1. Download APK from EAS build URL
2. Share with team users
3. On phone: enable "Install unknown apps" and install APK

## 6. Notes

1. Only active admin users can log in.
2. Notifications are user-wise and token-wise.
3. If token becomes invalid, backend auto-disables it.
