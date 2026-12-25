/**
 * Mobile Secure Storage Abstraction (Segment 15)
 * Uses hardware-backed Expo SecureStore (Keychain / Keystore) on native devices.
 * Never persists sensitive tokens or biometrics in plaintext browser localStorage.
 */

export interface ISecureStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

interface ExpoSecureStoreModule {
  isAvailableAsync(): Promise<boolean>;
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export class MobileSecureStorage implements ISecureStorage {
  private static instance: MobileSecureStorage;
  // Ephemeral in-memory fallback strictly for non-native web preview / unit tests.
  private inMemoryFallback: Map<string, string> = new Map();
  private nativeStorePromise: Promise<ExpoSecureStoreModule | null> | null = null;
  private warnedNonNative = false;

  public static getInstance(): MobileSecureStorage {
    if (!MobileSecureStorage.instance) {
      MobileSecureStorage.instance = new MobileSecureStorage();
    }
    return MobileSecureStorage.instance;
  }

  private async getNativeStore(): Promise<ExpoSecureStoreModule | null> {
    if (!this.nativeStorePromise) {
      this.nativeStorePromise = (async () => {
        try {
          const modName = 'expo-secure-store';
          const mod = (await import(/* @vite-ignore */ modName)) as Partial<ExpoSecureStoreModule>;
          if (
            typeof mod?.isAvailableAsync === 'function' &&
            typeof mod?.getItemAsync === 'function' &&
            typeof mod?.setItemAsync === 'function' &&
            typeof mod?.deleteItemAsync === 'function'
          ) {
            const available = await mod.isAvailableAsync();
            return available ? (mod as ExpoSecureStoreModule) : null;
          }
          return null;
        } catch {
          return null;
        }
      })();
    }
    return this.nativeStorePromise;
  }

  private warnNonNativeOnce(): void {
    if (!this.warnedNonNative) {
      this.warnedNonNative = true;
      console.warn(
        '[MobileSecureStorage] Expo SecureStore unavailable; falling back to volatile in-memory storage (never localStorage).'
      );
    }
  }

  async getItem(key: string): Promise<string | null> {
    const native = await this.getNativeStore();
    if (native) {
      return native.getItemAsync(`secure_${key}`);
    }
    this.warnNonNativeOnce();
    return this.inMemoryFallback.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    const native = await this.getNativeStore();
    if (native) {
      await native.setItemAsync(`secure_${key}`, value);
      return;
    }
    this.warnNonNativeOnce();
    this.inMemoryFallback.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    const native = await this.getNativeStore();
    if (native) {
      await native.deleteItemAsync(`secure_${key}`);
      return;
    }
    this.inMemoryFallback.delete(key);
  }
}
