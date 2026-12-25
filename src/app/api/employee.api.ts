import type { Employee } from "../../common/types";
import { useAuthStore } from "../../app/hooks/useAuthStore";
import { lastUpdateResponseSchema } from "../../schemas/meta.schema";

const API_URL =
  import.meta.env.MODE === "development"
    ? import.meta.env.VITE_API_URL_DEVELOPMENT
    : import.meta.env.VITE_API_URL_PRODUCTION;

/**
 * Appel à l'API des employés, toujours avec le jeton de session.
 *
 * - Sans jeton : erreur immédiate, aucune requête.
 * - 401 ou 403 (jeton absent, expiré ou refusé) : déconnexion. `isAuthenticated` repasse à
 *   false, et la page d'accueil rouvre la fenêtre du mot de passe.
 * - Autre réponse en erreur : une Error avec le statut HTTP.
 */
const employeeFetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const { token, logout } = useAuthStore.getState();
  if (!token) {
    throw new Error("Authentication required");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });

  if (response.status === 401 || response.status === 403) {
    logout();
    throw new Error("Session expired");
  }
  if (!response.ok) {
    throw new Error(`Employees API error: ${response.status} ${response.statusText}`);
  }
  return response;
};

/**
 * Liste des employés.
 */
export const getEmployees = async (): Promise<Employee[]> => {
  const response = await employeeFetch("");
  return response.json();
};

/**
 * Crée un employé et renvoie la fiche créée (avec son id).
 */
export const createEmployee = async (employee: Omit<Employee, "id">): Promise<Employee> => {
  const response = await employeeFetch("/new", {
    method: "POST",
    body: JSON.stringify(employee),
  });
  return response.json();
};

/**
 * Modifie un employé et renvoie la fiche à jour.
 */
export const updateEmployee = async (employee: Employee): Promise<Employee> => {
  const { id, ...rest } = employee;
  const response = await employeeFetch(`/${id}`, {
    method: "PATCH",
    body: JSON.stringify(rest),
  });
  return response.json();
};

/**
 * Supprime un employé.
 */
export const deleteEmployee = async (id: string): Promise<void> => {
  await employeeFetch(`/${id}`, { method: "DELETE" });
};

/**
 * Date de la dernière modification d'un employé, en millisecondes (horodatage Unix) : le front la
 * compare à la sienne pour savoir s'il doit recharger la liste.
 */
export const getLastUpdateTimestamp = async (): Promise<number> => {
  const response = await employeeFetch("/meta/last-update");
  // Réponse validée par Zod : une forme inattendue lève une erreur explicite.
  const data = lastUpdateResponseSchema.parse(await response.json());
  if (!data.success) {
    throw new Error(data.message || "Last update unavailable");
  }
  return data.timestampUnix;
};
