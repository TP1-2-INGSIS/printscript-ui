/// <reference types="cypress" />

/**
 * Real Auth0 login: drives the Universal Login page exactly like a user would. There is no
 * bypass in the application, so the credentials of a dedicated Auth0 test user are required
 * (CYPRESS_AUTH0_USERNAME / CYPRESS_AUTH0_PASSWORD, plus the Auth0 domain, which is read from
 * CYPRESS_AUTH0_DOMAIN or, as a fallback, from VITE_AUTH0_DOMAIN).
 */
const auth0Domain = (): string => {
  const raw = Cypress.env('AUTH0_DOMAIN') || Cypress.env('VITE_AUTH0_DOMAIN');
  if (!raw) {
    throw new Error('cy.login(): set CYPRESS_AUTH0_DOMAIN (or VITE_AUTH0_DOMAIN)');
  }
  return /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
};

const loginViaAuth0Ui = (username: string, password: string) => {
  // The app redirects unauthenticated users to the Auth0 Universal Login page.
  cy.visit('/');

  cy.origin(auth0Domain(), { args: { username, password } }, ({ username, password }) => {
    cy.get('input#username', { timeout: 30000 }).type(username);
    // "Identifier first" tenants show the password on a second step.
    cy.get('body').then(($body) => {
      if ($body.find('input#password').length === 0) {
        cy.get('button[name=action][value=default]').click();
      }
    });
    cy.get('input#password').type(password, { log: false });
    cy.get('button[name=action][value=default]').click();
  });

  // Back in the app (callback handled by the Auth0 SDK): the navbar shows the logout button.
  cy.contains('button', 'Logout', { timeout: 30000 }).should('be.visible');
};

Cypress.Commands.add('login', (username?: string, password?: string) => {
  const user = username ?? Cypress.env('AUTH0_USERNAME');
  const pass = password ?? Cypress.env('AUTH0_PASSWORD');
  if (!user || !pass) {
    throw new Error('cy.login(): set CYPRESS_AUTH0_USERNAME and CYPRESS_AUTH0_PASSWORD');
  }

  cy.session(
    ['auth0', user],
    () => {
      loginViaAuth0Ui(user, pass);
    },
    {
      cacheAcrossSpecs: true,
      validate: () => {
        // The e2e build sets VITE_AUTH0_CACHE_LOCATION=localstorage, so the Auth0 SDK keeps its
        // tokens in localStorage and cy.session can restore them: no new Auth0 round trip (nor
        // consent screen, which Auth0 always shows for localhost) is needed in each spec.
        cy.window().then((win) => {
          const keys = Object.keys(win.localStorage).filter((k) => k.startsWith('@@auth0spajs@@'));
          expect(keys.length, 'Auth0 SDK tokens in localStorage').to.be.greaterThan(0);
        });
      },
    },
  );
});
