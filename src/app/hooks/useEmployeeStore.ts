import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { Employee } from '../../common/types';
import { getEmployees, updateEmployee, deleteEmployee, createEmployee, getLastUpdateTimestamp } from '../api/employee.api';
import { getCachedData, setCachedData, deleteCachedData } from '../api/cache.api';
import { useAuthStore, EMPLOYEES_CACHE_KEY } from './useAuthStore';

const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 heures, en millisecondes

/** Contenu du cache local des employés. */
type EmployeesCache = { employees: Employee[]; lastUpdated: number };

export type EmployeesState = {
  employees: Employee[];
  loading: boolean;
  fetching: boolean;
  error: string | null;
  lastUpdate: number | null;
  isUpdateAvailable: boolean;
  loadEmployees: () => Promise<void>;
  fetchEmployees: () => Promise<void>;
  checkForUpdate: () => Promise<void>;
  acknowledgeUpdate: () => void;
  addEmployee: (employee: Omit<Employee, 'id'>) => Promise<void>;
  updateEmployee: (employee: Employee) => Promise<void>;
  removeEmployee: (id: string) => Promise<void>;
};

/**
 * Met le cache local à jour avec la liste actuelle. Sans mot de passe en mémoire (page rechargée
 * depuis la dernière connexion), le cache ne peut pas être chiffré : on le supprime plutôt que de
 * laisser une copie périmée.
 */
const saveCache = (employees: Employee[]): void => {
  const { encryptionPassword } = useAuthStore.getState();
  if (encryptionPassword) {
    setCachedData(EMPLOYEES_CACHE_KEY, { employees, lastUpdated: Date.now() }, CACHE_TTL, encryptionPassword);
  } else {
    deleteCachedData(EMPLOYEES_CACHE_KEY);
  }
};

const errorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

/*
 * Les appels à l'API passent par employee.api : une réponse 401 ou 403 y déconnecte déjà
 * l'utilisateur (la page d'accueil redemande alors le mot de passe). Ici, une erreur ne fait que
 * renseigner `error`.
 */
const useEmployeeStore = create<EmployeesState>()(
  devtools(
    (set, get) => ({
      employees: [],
      loading: false,
      fetching: false,
      error: null,
      lastUpdate: null,
      isUpdateAvailable: false,

      /**
       * Charge les employés : depuis le cache local s'il est lisible (mot de passe en mémoire),
       * puis vérifie auprès de l'API s'il y a plus récent ; sinon directement depuis l'API.
       */
      loadEmployees: async (): Promise<void> => {
        const { encryptionPassword } = useAuthStore.getState();
        set({ loading: true, error: null });

        const cached = encryptionPassword
          ? getCachedData<EmployeesCache>(EMPLOYEES_CACHE_KEY, encryptionPassword)
          : null;
        if (cached) {
          set({ employees: cached.employees, lastUpdate: cached.lastUpdated, loading: false });
          get().checkForUpdate();
          return;
        }

        await get().fetchEmployees();
        set({ loading: false });
      },

      /**
       * Recharge la liste depuis l'API, puis met le cache à jour.
       */
      fetchEmployees: async (): Promise<void> => {
        if (!useAuthStore.getState().token) {
          set({ error: 'Authentication required', fetching: false });
          return;
        }

        set({ fetching: true, error: null }, false, 'fetchEmployees/start');
        try {
          const freshEmployees = await getEmployees();
          if (!Array.isArray(freshEmployees)) {
            throw new Error('Invalid data received from server');
          }
          set({
            employees: freshEmployees,
            fetching: false,
            lastUpdate: Date.now(),
            isUpdateAvailable: false,
          }, false, 'fetchEmployees/success');
          saveCache(freshEmployees);
        } catch (error) {
          set({ error: errorMessage(error, 'Error fetching employees'), fetching: false }, false, 'fetchEmployees/error');
        }
      },

      /**
       * Compare la date de dernière modification connue de l'API à celle de la liste affichée :
       * si l'API a plus récent, signale qu'une mise à jour est disponible.
       */
      checkForUpdate: async (): Promise<void> => {
        const { lastUpdate } = get();
        if (!useAuthStore.getState().token || lastUpdate === null) return;

        try {
          const latest = await getLastUpdateTimestamp();
          set({ isUpdateAvailable: latest > lastUpdate }, false, 'checkForUpdate');
        } catch {
          set({ isUpdateAvailable: false }, false, 'checkForUpdate/error');
        }
      },

      /**
       * Prend acte de la mise à jour signalée.
       */
      acknowledgeUpdate: () => {
        set({ isUpdateAvailable: false }, false, 'acknowledgeUpdate');
      },

      /**
       * Crée un employé, l'ajoute à la liste et met le cache à jour.
       */
      addEmployee: async (employee: Omit<Employee, 'id'>): Promise<void> => {
        set({ loading: true, error: null }, false, 'addEmployee/start');
        try {
          const newEmployee = await createEmployee(employee);
          set((state) => ({
            employees: [...state.employees, newEmployee],
            loading: false,
            lastUpdate: Date.now(),
          }), false, 'addEmployee/success');
          saveCache(get().employees);
        } catch (error) {
          set({ error: errorMessage(error, 'Error adding employee'), loading: false }, false, 'addEmployee/error');
          throw error;
        }
      },

      /**
       * Modifie un employé, remplace sa fiche dans la liste et met le cache à jour.
       */
      updateEmployee: async (employee: Employee): Promise<void> => {
        set({ loading: true, error: null }, false, 'updateEmployee/start');
        try {
          const updatedEmployee = await updateEmployee(employee);
          set((state) => ({
            employees: state.employees.map((e) => (e.id === employee.id ? updatedEmployee : e)),
            loading: false,
            lastUpdate: Date.now(),
          }), false, 'updateEmployee/success');
          saveCache(get().employees);
        } catch (error) {
          set({ error: errorMessage(error, 'Error updating employee'), loading: false }, false, 'updateEmployee/error');
          throw error;
        }
      },

      /**
       * Supprime un employé, le retire de la liste et met le cache à jour.
       */
      removeEmployee: async (id: string): Promise<void> => {
        set({ loading: true, error: null }, false, 'removeEmployee/start');
        try {
          await deleteEmployee(id);
          set((state) => ({
            employees: state.employees.filter((e) => e.id !== id),
            loading: false,
            lastUpdate: Date.now(),
          }), false, 'removeEmployee/success');
          saveCache(get().employees);
        } catch (error) {
          set({ error: errorMessage(error, 'Error removing employee'), loading: false }, false, 'removeEmployee/error');
          throw error;
        }
      },
    }),
    {
      name: 'EmployeeStore',
      enabled: import.meta.env.DEV,
    }
  )
);

export default useEmployeeStore;
