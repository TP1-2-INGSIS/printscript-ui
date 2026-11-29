import { expectRequestUrl, page, route, stubBackend, summary } from '../support/backend';

describe('Home', () => {
  beforeEach(() => {
    cy.login();
    stubBackend([
      summary({ id: 's1', name: 'Cool Snippet' }),
      summary({
        id: 's2',
        name: 'Broken Snippet',
        lintStatus: 'NON_COMPLIANT',
        ownerId: 'auth0|x',
      }),
    ]);
  });

  it('renders the navbar, the search box and the snippet rows', () => {
    cy.visit('/');
    cy.wait('@listSnippets');

    cy.contains('Printscript').should('be.visible');
    cy.get('input[aria-label="search"]').should('be.visible');
    cy.contains('button', 'Add Snippet').should('be.visible');
    cy.get('[data-testid="snippet-row"]').should('have.length', 2);
    cy.contains('[data-testid="snippet-row"]', 'Cool Snippet').should('contain.text', 'compliant');
    cy.contains('[data-testid="snippet-row"]', 'Broken Snippet').should(
      'contain.text',
      'not-compliant',
    );
  });

  it('searches snippets by name (debounced) through the backend', () => {
    cy.visit('/');
    cy.wait('@listSnippets');

    cy.intercept(route('GET', '/snippets'), (req) =>
      req.reply({ body: page([summary({ id: 's1', name: 'Cool Snippet' })]) }),
    ).as('searchSnippets');
    cy.get('input[aria-label="search"]').type('Cool');

    expectRequestUrl('@searchSnippets', 'name=Cool');
    cy.get('[data-testid="snippet-row"]').should('have.length', 1);
  });

  it('filters by scope and compliance', () => {
    cy.visit('/');
    cy.wait('@listSnippets');

    cy.get('#relation-select-label').parent().find('[role="combobox"]').click();
    cy.contains('li', 'Shared with me').click();
    expectRequestUrl('@listSnippets', 'relation=SHARED');

    cy.get('#lint-status-select-label').parent().find('[role="combobox"]').click();
    cy.contains('li', 'Pending').click();
    expectRequestUrl('@listSnippets', 'lintStatus=PENDING');
  });

  it('polls the list while a snippet is pending and shows the final status', () => {
    let calls = 0;
    cy.intercept(route('GET', '/snippets'), (req) => {
      calls += 1;
      req.reply({
        body: page([summary({ lintStatus: calls < 2 ? 'PENDING' : 'COMPLIANT' })]),
      });
    }).as('pollSnippets');

    cy.visit('/');
    cy.get('[data-testid="snippet-row"]').should('contain.text', 'pending');
    cy.get('[data-testid="snippet-row"]', { timeout: 10000 }).should('contain.text', 'compliant');
    cy.get('@pollSnippets.all').should('have.length.at.least', 2);
  });
});
