# OT Chat (Expo + NativeWind)

This project was migrated from Next.js to **Expo (SDK 58)** with **Expo Router** and **NativeWind v4** for styling, while preserving all existing functions, hooks, state logic, Socket.IO events, WebRTC signaling, E2EE cryptography, and backend API endpoints.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables in `.env.local` (using `EXPO_PUBLIC_*` prefixes).

3. Start the Expo development server:
   ```bash
   npm start
   ```

   Or launch a specific platform:
   ```bash
   npm run android
   npm run ios
   npm run web
   ```

## Scripts

- `npm start` — Start Expo Dev Server
- `npm run android` — Launch on Android emulator/device
- `npm run ios` — Launch on iOS simulator/device
- `npm run web` — Launch Expo Web
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Run Expo ESLint checks
