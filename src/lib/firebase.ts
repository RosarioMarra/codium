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
function makeDb() {
  if (!emulators) {
    try {
      return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    } catch {
      // IndexedDB non disponibile (navigazione privata, browser datati): cache in memoria
    }
  }
  return initializeFirestore(app, { localCache: memoryLocalCache() });
}
export const db = makeDb();
export const rtdb = getDatabase(app);
if (emulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectDatabaseEmulator(rtdb, '127.0.0.1', 9000);
}
