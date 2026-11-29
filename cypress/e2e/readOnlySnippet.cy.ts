import { detail, openSnippet, route, stubBackend, stubSnippet, summary } from '../support/backend';

const SHARED_WITH_ME = { ownerId: 'auth0|someone-else', role: 'READ' as const };

describe('Snippet shared with me (read-only)', () => {
  beforeEach(() => {
    cy.login();
    stubBackend([summary(SHARED_WITH_ME)]);
    stubSnippet(detail(SHARED_WITH_ME));
  });

  it('hides share, edit details and delete', () => {
    openSnippet();

    cy.contains('h4', 'Cool Snippet').should('be.visible');
    cy.get('[aria-label="Share"]').should('not.exist');
    cy.get('[aria-label="Edit details"]').should('not.exist');
    cy.get('[aria-label="Delete"]').should('not.exist');
    // Still allowed: running, testing and downloading.
    cy.get('[data-testid="run-button"]').should('be.enabled');
    cy.get('[aria-label="Test"]').should('be.visible');
    cy.get('[aria-label="Download"]').should('be.visible');
  });

  it('cannot edit, format or save the content', () => {
    openSnippet();

    cy.get('.npm__react-simple-code-editor__textarea').should('have.attr', 'readonly');
    cy.get('[aria-label="Format"]').should('be.disabled');
    cy.get('[aria-label="Save changes"]').should('be.disabled');
  });

  it('can only view and run the test cases', () => {
    cy.intercept(route('GET', '/snippets/s1/tests'), {
      body: [
        {
          id: 't1',
          name: 'Sum test',
          inputs: ['2'],
          expectedOutputs: ['3'],
          lastStatus: 'PASSED',
        },
      ],
    }).as('getTests');
    openSnippet();

    cy.get('[aria-label="Test"]').click();
    cy.contains('[role="tab"]', 'Sum test').click();

    cy.get('[data-testid="AddRoundedIcon"]').should('not.exist');
    cy.get('[role="tabpanel"]').contains('button', 'Save').should('not.exist');
    cy.get('[role="tabpanel"]').contains('button', 'Remove').should('not.exist');
    cy.get('[role="tabpanel"]').find('input').first().should('be.disabled');
    cy.get('[role="tabpanel"]')
      .contains('button', /^Test$/)
      .should('be.enabled');
  });
});
