import { detail, route, stubBackend } from '../support/backend';

const openCreateModal = () => {
  cy.visit('/');
  cy.wait('@listSnippets');
  cy.contains('button', 'Add Snippet').click();
  cy.contains('li', 'Create snippet').click();
  cy.contains('h2', 'Add Snippet').should('be.visible');
};

describe('Add snippet', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
  });

  it('creates a snippet manually and sends name, description, language and version', () => {
    cy.intercept(route('POST', '/snippets'), (req) =>
      req.reply({ statusCode: 201, body: detail({ id: 's9', name: 'Some snippet name' }) }),
    ).as('createSnippet');

    openCreateModal();
    cy.get('#name').type('Some snippet name');
    cy.get('#description').type('Some snippet description');
    cy.get('[data-testid="add-snippet-code-editor"]').type('println("some snippet");');
    cy.contains('button', 'Save Snippet').click();

    cy.wait('@createSnippet').its('request.body').should('deep.equal', {
      name: 'Some snippet name',
      description: 'Some snippet description',
      content: 'println("some snippet");',
      language: 'printscript',
      version: '1.1',
    });
    cy.contains('h2', 'Add Snippet').should('not.exist');
  });

  it('requires a description', () => {
    cy.intercept(route('POST', '/snippets'), { statusCode: 201, body: detail() }).as(
      'createSnippet',
    );

    openCreateModal();
    cy.get('#name').type('No description');
    cy.get('[data-testid="add-snippet-code-editor"]').type('println(1);');

    // The save button stays disabled until a description is typed.
    cy.contains('button', 'Save Snippet').should('be.disabled');
    cy.get('#description').focus().blur();
    cy.contains('Description is required').should('be.visible');
    cy.get('#description').type('   ');
    cy.contains('button', 'Save Snippet').should('be.disabled');

    cy.get('#description').clear().type('Now it has one');
    cy.contains('Description is required').should('not.exist');
    cy.contains('button', 'Save Snippet').should('be.enabled');
    cy.get('@createSnippet.all').should('have.length', 0);
  });

  it('shows the backend syntax errors when the snippet is rejected', () => {
    cy.intercept(route('POST', '/snippets'), {
      statusCode: 400,
      body: {
        message: 'Snippet has syntax errors',
        details: [{ line: 1, column: 7, message: 'Unexpected token' }],
      },
    }).as('createSnippet');

    openCreateModal();
    cy.get('#name').type('Broken');
    cy.get('#description').type('Does not parse');
    cy.get('[data-testid="add-snippet-code-editor"]').type('let = ;');
    cy.contains('button', 'Save Snippet').click();

    cy.wait('@createSnippet');
    cy.contains('Snippet has syntax errors').should('be.visible');
    cy.contains('Line 1, Col 7: Unexpected token').should('be.visible');
    cy.contains('h2', 'Add Snippet').should('be.visible');
  });

  it('creates a snippet from a file', () => {
    cy.intercept(route('POST', '/snippets'), {
      statusCode: 201,
      body: detail({ id: 's9' }),
    }).as('createSnippet');

    cy.visit('/');
    cy.wait('@listSnippets');
    cy.get('[data-testid="upload-file-input"]').selectFile(
      { contents: 'cypress/fixtures/example_ps.ps', fileName: 'example.prs' },
      { force: true },
    );

    cy.get('#name').should('have.value', 'example');
    cy.get('#description').type('Snippet uploaded from a file');
    cy.contains('button', 'Save Snippet').click();

    cy.wait('@createSnippet')
      .its('request.body')
      .should((body) => {
        expect(body).to.include({ name: 'example', language: 'printscript' });
        expect(body.content).to.be.a('string').and.not.be.empty;
      });
  });

  it('rejects files with an unsupported extension', () => {
    cy.visit('/');
    cy.wait('@listSnippets');
    cy.get('[data-testid="upload-file-input"]').selectFile(
      { contents: 'cypress/fixtures/example.json', fileName: 'data.xyz' },
      { force: true },
    );

    cy.contains('File type xyz not supported').should('be.visible');
    cy.contains('h2', 'Add Snippet').should('not.exist');
  });
});
