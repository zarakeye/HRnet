import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { login, verifyToken } from '../api/auth.api';
import { deleteCachedData } from '../api/cache.api';

/** Clé du cache local des employés (voir useEmployeeStore). */
export const EMPLOYEES_CACHE_KEY = 'employees';

interface AuthState {
  token: string | null;
  isAuthenticated: boolean;
  error: string | null;
  isInitialized: boolean;
  /** Mot de passe de l'application, gardé EN MÉMOIRE seulement : il chiffre le cache local. */
  encryptionPassword: string | null;
  login: (password: string) => Promise<boolean>;
  logout: () => void;
  initialize: () => void;
}

export const useAuthStore = create<AuthState>()(
  devtools(
    (set/*, get*/) => ({
      token: null,
      isAuthenticated: false,
      error: null,
      encryptionPassword: null,

      /**
       * Logs in the user using the provided password.
       * If the login is successful, sets the `token`, `isAuthenticated` and `encryptionPassword` states.
       * Only the token is saved to local storage: the password stays in memory, so the encrypted
       * cache cannot be read by anyone who reads the local storage.
       * Returns a boolean indicating whether the login was successful or not.
       * @param {string} password The password to use for logging in.
       * @returns {Promise<boolean>} A promise resolving to a boolean indicating whether the login was successful or not.
       */
      login: async (password: string): Promise<boolean> => {
        try {
          const { token } = await login(password);
          set({ token, isAuthenticated: true, error: null, encryptionPassword: password });
          localStorage.setItem('authToken', token);
          return true;
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Login failed', isAuthenticated: false });
          return false;
        }
      },

      /**
       * Logs the user out: forgets the token and the password, and deletes the encrypted cache.
       */
      logout: () => {
        set({ token: null, isAuthenticated: false, encryptionPassword: null });
        localStorage.removeItem('authToken');
        deleteCachedData(EMPLOYEES_CACHE_KEY);
      },

      /**
       * Initializes the authentication state from the token saved in local storage.
       * A valid token keeps the user logged in (without the password: the encrypted cache stays
       * unreadable until the next login, and the employees come from the API). An invalid token is
       * removed.
       */
      initialize: async () => {
        // Les anciennes versions enregistraient le mot de passe en clair : on l'efface.
        localStorage.removeItem('encryptionPassword');
        const token = localStorage.getItem('authToken');

        if (token) {
          try {
            await verifyToken(token);
            set({ token, isAuthenticated: true, isInitialized: true });
          } catch {
            localStorage.removeItem('authToken');
            set({ token: null, isAuthenticated: false, isInitialized: true, encryptionPassword: null });
          }
        } else {
          set({ isInitialized: true });
        }
      }
    }),
    {
      name: 'AuthStore',
      version: 1,
      // Les outils de développement de Zustand n'existent qu'en développement : en production, l'état
      // (jeton, mot de passe en mémoire) ne doit pas être exposé à une extension du navigateur.
      enabled: import.meta.env.DEV
    }
  )
);

useAuthStore.getState().initialize();