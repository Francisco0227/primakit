import type { Persistence, ReactNativeAsyncStorage } from 'firebase/auth';

// firebase/auth ships this function only in its React Native build, so the default (web) types lack it.
declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}