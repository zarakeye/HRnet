import CryptoJS from 'crypto-js';

/**
 * Cache local chiffré, dans le localStorage du navigateur.
 *
 * Les données sont chiffrées en AES-256-CBC avec une clé dérivée du mot de passe de l'application
 * (PBKDF2, 100 000 itérations, sel aléatoire). Le mot de passe n'est JAMAIS enregistré : il ne vit
 * qu'en mémoire (useAuthStore). Après un rechargement de la page, le cache reste donc illisible
 * jusqu'à la prochaine saisie du mot de passe, et l'application recharge depuis l'API.
 */

const KEY_SIZE = 256 / 32; // en mots de 32 bits
const ITERATIONS = 100000;

/** Forme enregistrée dans le localStorage : rien n'y est lisible sans le mot de passe. */
interface StoredCache {
  encrypted: string;
  salt: string;
  iv: string;
  expires: number;
}

const deriveKey = (password: string, salt: CryptoJS.lib.WordArray) =>
  CryptoJS.PBKDF2(password, salt, { keySize: KEY_SIZE, iterations: ITERATIONS });

const storageAvailable = (): boolean =>
  typeof window !== 'undefined' && window.localStorage !== undefined;

/**
 * Lit et déchiffre une entrée du cache. Renvoie null si elle est absente, expirée, ou si le
 * déchiffrement échoue (mauvais mot de passe, ancien format) : l'entrée est alors supprimée.
 */
export const getCachedData = <T>(key: string, password: string): T | null => {
  if (!storageAvailable()) return null;
  const raw = localStorage.getItem(key);
  if (!raw) return null;

  try {
    const stored: StoredCache = JSON.parse(raw);
    if (stored.expires < Date.now()) throw new Error('expired');
    const decrypted = CryptoJS.AES.decrypt(
      stored.encrypted,
      deriveKey(password, CryptoJS.enc.Hex.parse(stored.salt)),
      { iv: CryptoJS.enc.Hex.parse(stored.iv) },
    ).toString(CryptoJS.enc.Utf8);
    if (!decrypted) throw new Error('undecryptable');
    return JSON.parse(decrypted) as T;
  } catch {
    localStorage.removeItem(key);
    return null;
  }
};

/**
 * Chiffre et enregistre une entrée du cache pour `ttl` millisecondes. Un sel et un vecteur
 * d'initialisation neufs à chaque écriture.
 */
export const setCachedData = (key: string, data: unknown, ttl: number, password: string): void => {
  if (!storageAvailable()) return;
  const salt = CryptoJS.lib.WordArray.random(16);
  const iv = CryptoJS.lib.WordArray.random(16);
  const encrypted = CryptoJS.AES.encrypt(JSON.stringify(data), deriveKey(password, salt), { iv }).toString();
  const stored: StoredCache = {
    encrypted,
    salt: salt.toString(CryptoJS.enc.Hex),
    iv: iv.toString(CryptoJS.enc.Hex),
    expires: Date.now() + ttl,
  };
  localStorage.setItem(key, JSON.stringify(stored));
};

/** Supprime une entrée du cache. */
export const deleteCachedData = (key: string): void => {
  if (storageAvailable()) localStorage.removeItem(key);
};
