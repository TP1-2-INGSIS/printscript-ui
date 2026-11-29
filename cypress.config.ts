import { defineConfig } from 'cypress';
import dotenv from 'dotenv';
import { FRONTEND_URL } from './src/utils/constants';
dotenv.config();

export default defineConfig({
  video: true,
  videoCompression: false,
  retries: { runMode: 1, openMode: 0 },
  viewportWidth: 1440,
  viewportHeight: 900,
  defaultCommandTimeout: 8000,
  // Visiting the app re-authenticates through an Auth0 SSO redirect round trip.
  requestTimeout: 20000,
  pageLoadTimeout: 60000,
  e2e: {
    setupNodeEvents(_, config) {
      // CYPRESS_* variables are already in config.env (without the prefix); keep them on top.
      config.env = { ...process.env, ...config.env };
      return config;
    },
    experimentalStudio: true,
    baseUrl: FRONTEND_URL,
  },
});
