import { getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import {
  firebaseConfig,
  firebaseRecaptchaSiteKey,
  isFirebaseConfigured,
  isFirebaseAppCheckConfigured,
} from './firebaseConfig';

export const firebaseApp = isFirebaseConfigured
  ? (getApps().length ? getApp() : initializeApp(firebaseConfig))
  : null;

if (firebaseApp && isFirebaseAppCheckConfigured) {
  initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaV3Provider(firebaseRecaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

export const firebaseAuth = firebaseApp ? getAuth(firebaseApp) : null;
export const firebaseDb = firebaseApp ? getFirestore(firebaseApp) : null;
