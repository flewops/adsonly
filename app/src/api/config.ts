/** The API and sign-in service. With no VITE_API_URL the app runs on its built-in simulation, as before. */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const LIVE = API_URL !== '';
/** Off until the payment stage is ready: booking is a request and no payment is taken. Must match the API's PAYMENTS_ENABLED. */
export const PAYMENTS = import.meta.env.VITE_PAYMENTS === 'true';

export const KEYCLOAK = {
  url: (import.meta.env.VITE_KEYCLOAK_URL as string | undefined) ?? 'http://localhost:8180',
  realm: (import.meta.env.VITE_KEYCLOAK_REALM as string | undefined) ?? 'adsonly',
  clientId: (import.meta.env.VITE_KEYCLOAK_CLIENT as string | undefined) ?? 'adsonly-web',
};

/** A photo or file the API serves, from its storage key. */
export const mediaUrl = (key: string): string => `${API_URL}/api/v1/media/${key}`;
