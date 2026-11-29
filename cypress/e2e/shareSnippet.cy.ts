import { expectRequestUrl, openSnippet, route, stubBackend, stubSnippet } from '../support/backend';

const USERS = [
  { id: 'auth0|alice', name: 'Alice Doe', email: 'alice@example.com' },
  { id: 'auth0|bob', name: 'Bob Roe', email: 'bob@example.com' },
];

const userInput = () => cy.contains('h5', 'Share your snippet').parent().find('input');

describe('Share snippet', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
    stubSnippet();
    cy.intercept(route('GET', '/users'), (req) => {
      const search = String(req.query.search ?? '').toLowerCase();
      req.reply({ body: USERS.filter((u) => u.name.toLowerCase().includes(search)) });
    }).as('searchUsers');
  });

  it('searches users, picks one and shares the snippet with them', () => {
    cy.intercept(route('POST', '/snippets/s1/share'), { statusCode: 204 }).as('shareSnippet');
    openSnippet();

    cy.get('[aria-label="Share"]').click();
    cy.contains('h5', 'Share your snippet').should('be.visible');
    cy.contains('button', 'Share').should('be.disabled');

    userInput().type('ali');
    // The search is debounced: wait for the filtered request before picking an option.
    expectRequestUrl('@searchUsers', 'search=ali');
    cy.contains('[role="option"]', 'Alice Doe (alice@example.com)').click();
    cy.contains('button', 'Share').should('be.enabled').click();

    cy.wait('@shareSnippet').its('request.body').should('deep.equal', { userId: 'auth0|alice' });
    // The snippet is reloaded after sharing.
    cy.wait('@getSnippet');
  });

  it('can be cancelled without calling the backend', () => {
    cy.intercept(route('POST', '/snippets/s1/share'), { statusCode: 204 }).as('shareSnippet');
    openSnippet();

    cy.get('[aria-label="Share"]').click();
    cy.contains('button', 'Cancel').click();

    cy.contains('h5', 'Share your snippet').should('not.exist');
    cy.get('@shareSnippet.all').should('have.length', 0);
  });

  it('keeps the share button disabled when no user is selected', () => {
    openSnippet();

    cy.get('[aria-label="Share"]').click();
    userInput().type('zzz');
    cy.contains('No options').should('be.visible');
    cy.contains('button', 'Share').should('be.disabled');
  });
});
