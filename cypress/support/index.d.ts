declare namespace Cypress {
  interface Chainable {
    /**
     * Logs in through the real Auth0 Universal Login page (cy.origin) and caches the session.
     * Defaults to the CYPRESS_AUTH0_USERNAME / CYPRESS_AUTH0_PASSWORD env vars.
     * @example cy.login()
     */
    login(username?: string, password?: string): Chainable<void>;
  }
}
