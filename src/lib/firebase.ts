import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import config from './firebase-config.json';

// La configurazione web di Firebase è pubblica per natura: la protezione dei dati
// è garantita dalle regole di sicurezza (firestore.rules, database.rules.json).
export const app = initializeApp(config);
export const auth = getAuth(app);
auth.languageCode = 'it';
// solo per i test automatici: emulatori locali di Firebase
const emulators = import.meta.env.VITE_FIREBASE_EMULATORS === '1';
export const db = initializeFirestore(app, {
  localCache: emulators ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
export const rtdb = getDatabase(app);
if (emulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectDatabaseEmulator(rtdb, '127.0.0.1', 9000);
}
