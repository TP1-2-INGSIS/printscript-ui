describe('Protected routes', () => {
  it('redirects to the Auth0 login page when accessing the app unauthenticated', () => {
    cy.visit('/');

    // Verify redirection to the Auth0 Universal Login domain
    cy.url({ timeout: 30000 }).should('match', /auth0\.com|\/authorize|\/u\/login/);
  });

  it('renders the app and the logout button once authenticated', () => {
    cy.login();
    cy.visit('/');

    cy.url().should('not.match', /auth0\.com/);
    cy.contains('Printscript').should('exist');
    cy.contains('button', 'Logout').should('be.visible');
  });
});
