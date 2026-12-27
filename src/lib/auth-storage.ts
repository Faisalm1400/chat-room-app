import AsyncStorage from "@react-native-async-storage/async-storage";

const ACCESS_TOKEN_KEY = "accessToken";
const REFRESH_TOKEN_KEY = "refreshToken";

let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;
let hydrated = false;

function hasWebLocalStorage(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined" &&
    typeof window.localStorage.getItem === "function"
  );
}

export const authStorage = {
  async hydrate(): Promise<void> {
    if (hydrated) {
      return;
    }

    try {
      if (hasWebLocalStorage()) {
        memoryAccessToken = window.localStorage.getItem(ACCESS_TOKEN_KEY);
        memoryRefreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY);
      } else {
        const [access, refresh] = await Promise.all([
          AsyncStorage.getItem(ACCESS_TOKEN_KEY),
          AsyncStorage.getItem(REFRESH_TOKEN_KEY),
        ]);
        memoryAccessToken = access;
        memoryRefreshToken = refresh;
      }
    } catch {
      // Fall back to in-memory tokens if persistent storage is unavailable.
    } finally {
      hydrated = true;
    }
  },

  getAccessToken(): string | null {
    if (memoryAccessToken !== null) {
      return memoryAccessToken;
    }

    if (hasWebLocalStorage()) {
      return window.localStorage.getItem(ACCESS_TOKEN_KEY);
    }

    return null;
  },

  getRefreshToken(): string | null {
    if (memoryRefreshToken !== null) {
      return memoryRefreshToken;
    }

    if (hasWebLocalStorage()) {
      return window.localStorage.getItem(REFRESH_TOKEN_KEY);
    }

    return null;
  },

  setTokens(accessToken: string, refreshToken: string) {
    memoryAccessToken = accessToken;
    memoryRefreshToken = refreshToken;
    hydrated = true;

    if (hasWebLocalStorage()) {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    } else {
      void Promise.all([
        AsyncStorage.setItem(ACCESS_TOKEN_KEY, accessToken),
        AsyncStorage.setItem(REFRESH_TOKEN_KEY, refreshToken),
      ]).catch(() => {});
    }
  },

  setAccessToken(accessToken: string) {
    memoryAccessToken = accessToken;
    hydrated = true;

    if (hasWebLocalStorage()) {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    } else {
      void AsyncStorage.setItem(ACCESS_TOKEN_KEY, accessToken).catch(() => {});
    }
  },

  clear() {
    memoryAccessToken = null;
    memoryRefreshToken = null;

    if (hasWebLocalStorage()) {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    } else {
      void Promise.all([
        AsyncStorage.removeItem(ACCESS_TOKEN_KEY),
        AsyncStorage.removeItem(REFRESH_TOKEN_KEY),
      ]).catch(() => {});
    }
  },
};
