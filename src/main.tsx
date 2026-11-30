import React from 'react';
import App from './App.tsx';
import './index.css';
import { createRoot } from 'react-dom/client';
import { PaginationProvider } from './contexts/paginationProvider.tsx';
import { SnackbarProvider } from './contexts/snackbarProvider.tsx';
import { Auth0Provider } from '@auth0/auth0-react';
import { buildAuth0Config } from './utils/auth0Config.ts';

// Built once: the same audience + scope must reach login and every getAccessTokenSilently() call.
const auth0Config = buildAuth0Config(import.meta.env, window.location.origin);

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Auth0Provider {...auth0Config}>
      <PaginationProvider>
        <SnackbarProvider>
          <App />
        </SnackbarProvider>
      </PaginationProvider>
    </Auth0Provider>
  </React.StrictMode>,
);
