
import axios, {
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from "axios";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "/api/v1"
).replace(/\/+$/, "");

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10_000,
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

interface AuthSessionHandlers {
  getAccessToken: () => string | null;
  refreshAccessToken: () => Promise<string>;
  clearSession: () => void;
}

type RetriableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
};

let authSessionHandlers: AuthSessionHandlers | null = null;

export function registerAuthSessionHandlers(
  handlers: AuthSessionHandlers,
): () => void {
  authSessionHandlers = handlers;

  const interceptorId = apiClient.interceptors.response.use(
    (response) => response,


    async (error: unknown) => {
      if (!axios.isAxiosError(error)) {
        throw error;
      }

      const requestConfig = error.config as
        | RetriableRequestConfig
        | undefined;

      if (
        error.response?.status !== 401 ||
        !requestConfig
      ) {
        throw error;
      }

      // A refreshed request was rejected as well.
      if (requestConfig._retry) {
        authSessionHandlers?.clearSession();
        throw error;
      }

      const authorization =
        requestConfig.headers.get("Authorization");

      if (
        typeof authorization !== "string" ||
        !authorization.startsWith("Bearer ")
      ) {
        throw error;
      }

      const handlers = authSessionHandlers;

      if (!handlers) {
        throw error;
      }

      requestConfig._retry = true;

      const failedToken = authorization.slice(7).trim();

      let newToken: string;

      try {
        const latestToken = handlers.getAccessToken();

        newToken =
          latestToken && latestToken !== failedToken
            ? latestToken
            : await handlers.refreshAccessToken();
      } catch (refreshError) {
        handlers.clearSession();
        throw refreshError;
      }

      requestConfig.headers = AxiosHeaders.from(
        requestConfig.headers,
      );

      requestConfig.headers.set(
        "Authorization",
        `Bearer ${newToken}`,
      );

      return apiClient.request(requestConfig);
    }

  );

  // Prevent duplicate interceptors during effect cleanup
  // and React Strict Mode remounts.
  return () => {
    if (authSessionHandlers === handlers) {
      authSessionHandlers = null;
    }

    apiClient.interceptors.response.eject(interceptorId);
  };
}
