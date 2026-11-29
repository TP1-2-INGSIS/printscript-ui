describe('debug', () => {
  beforeEach(() => {
    cy.login();
  });
  it('first', () => {
    cy.visit('/');
    cy.contains('button', 'Logout', { timeout: 20000 }).should('be.visible');
  });
  it('second', () => {
    cy.visit('/', { failOnStatusCode: false });
  });
});
