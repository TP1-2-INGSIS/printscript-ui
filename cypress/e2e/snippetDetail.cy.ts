import {
  detail,
  openSnippet,
  page,
  route,
  stubBackend,
  stubSnippet,
  summary,
} from '../support/backend';

describe('Snippet detail', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
    stubSnippet();
  });

  it('shows the name, description, content and the compliance banner', () => {
    openSnippet();

    cy.contains('h4', 'Cool Snippet').should('be.visible');
    cy.contains('Prints a number').should('be.visible');
    cy.contains('Snippet complies with all linting rules.').should('be.visible');
    cy.get('.npm__react-simple-code-editor__textarea').should('have.value', detail().content);
  });

  it('lists the lint violations', () => {
    stubSnippet(
      detail({
        lintStatus: 'NON_COMPLIANT',
        lintViolations: [{ rule: 'camelCase', message: 'Use camelCase', line: 1, column: 5 }],
      }),
    );
    openSnippet();

    cy.contains('Linting Violations (1)').should('be.visible');
    cy.contains('Line 1, Col 5 [camelCase]: Use camelCase').should('be.visible');
  });

  it('saves the edited content', () => {
    cy.intercept(route('PUT', '/snippets/s1'), (req) =>
      req.reply({ body: detail({ content: req.body.content }) }),
    ).as('updateSnippet');
    openSnippet();

    cy.get('[aria-label="Save changes"]').should('be.disabled');
    cy.get('.npm__react-simple-code-editor__textarea').focus().type('{moveToEnd}\n// edited');
    cy.get('[aria-label="Save changes"]').should('be.enabled').click();

    cy.wait('@updateSnippet').its('request.body.content').should('contain', '// edited');
    cy.contains('Snippet changes saved successfully.').should('be.visible');
  });

  it('shows the backend errors when saving fails', () => {
    cy.intercept(route('PUT', '/snippets/s1'), {
      statusCode: 400,
      body: {
        message: 'Snippet has syntax errors',
        details: [{ line: 3, column: 1, message: 'Unexpected token' }],
      },
    }).as('updateSnippet');
    openSnippet();

    cy.get('.npm__react-simple-code-editor__textarea').focus().type('{moveToEnd} oops');
    cy.get('[aria-label="Save changes"]').click();

    cy.wait('@updateSnippet');
    cy.contains('Snippet has syntax errors').should('be.visible');
    cy.contains('Line 3, Col 1: Unexpected token').should('be.visible');
  });

  it('formats the snippet through the backend', () => {
    cy.intercept(route('POST', '/snippets/format'), { body: { content: 'println( 1 );' } }).as(
      'formatSnippet',
    );
    openSnippet();

    cy.get('[aria-label="Format"]').click();

    cy.wait('@formatSnippet')
      .its('request.body')
      .should('include', { language: 'printscript', version: '1.1' });
    cy.get('.npm__react-simple-code-editor__textarea').should('have.value', 'println( 1 );');
  });

  it('deletes the snippet after confirmation and closes the drawer', () => {
    cy.intercept(route('DELETE', '/snippets/s1'), { statusCode: 204 }).as('deleteSnippet');
    openSnippet();
    cy.intercept(route('GET', '/snippets'), { body: page([]) }).as('listAfterDelete');

    cy.get('[aria-label="Delete"]').click();
    cy.contains('Are you sure you want to delete this snippet?').should('be.visible');
    cy.contains('button', 'Delete').click();

    cy.wait('@deleteSnippet');
    cy.wait('@listAfterDelete');
    cy.contains('h4', 'Cool Snippet').should('not.exist');
    cy.get('[data-testid="snippet-row"]').should('not.exist');
  });

  it('keeps the snippet when the deletion is cancelled', () => {
    cy.intercept(route('DELETE', '/snippets/s1'), { statusCode: 204 }).as('deleteSnippet');
    openSnippet();

    cy.get('[aria-label="Delete"]').click();
    cy.contains('button', 'Cancel').click();

    cy.contains('Are you sure').should('not.exist');
    cy.contains('h4', 'Cool Snippet').should('exist');
    cy.get('@deleteSnippet.all').should('have.length', 0);
  });

  it('polls the snippet while the lint is pending', () => {
    let calls = 0;
    cy.intercept(route('GET', '/snippets/s1'), (req) => {
      calls += 1;
      req.reply({ body: detail({ lintStatus: calls < 2 ? 'PENDING' : 'COMPLIANT' }) });
    }).as('getSnippet');
    cy.intercept(route('GET', '/snippets'), { body: page([summary()]) }).as('listSnippets');
    openSnippet();

    cy.contains('Snippet complies with all linting rules.', { timeout: 10000 }).should(
      'be.visible',
    );
  });
});
