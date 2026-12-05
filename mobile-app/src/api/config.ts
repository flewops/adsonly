/**
 * The API and the sign-in service. With no EXPO_PUBLIC_API_URL the phone app runs on its built-in simulation, as before.
 * On an Android emulator the computer is 10.0.2.2, not localhost.
 */
export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
export const LIVE = API_URL !== '';
/** Off until the payment stage is ready: the booking step is a request, with no card details. Must match the API's PAYMENTS_ENABLED. */
export const PAYMENTS = process.env.EXPO_PUBLIC_PAYMENTS === 'true';

const KC_URL = (process.env.EXPO_PUBLIC_KEYCLOAK_URL ?? 'http://localhost:8180').replace(/\/$/, '');
const REALM = process.env.EXPO_PUBLIC_KEYCLOAK_REALM ?? 'adsonly';
export const KEYCLOAK = {
  clientId: process.env.EXPO_PUBLIC_KEYCLOAK_CLIENT ?? 'adsonly-mobile',
  endpoints: {
    authorizationEndpoint: `${KC_URL}/realms/${REALM}/protocol/openid-connect/auth`,
    tokenEndpoint: `${KC_URL}/realms/${REALM}/protocol/openid-connect/token`,
    endSessionEndpoint: `${KC_URL}/realms/${REALM}/protocol/openid-connect/logout`,
  },
};
