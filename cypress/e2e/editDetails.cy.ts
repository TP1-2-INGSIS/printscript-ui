import { detail, openSnippet, route, stubBackend, stubSnippet } from '../support/backend';

const openEditModal = () => {
  cy.get('[aria-label="Edit details"]').click();
  cy.contains('h2', 'Edit details').should('be.visible');
};

describe('Edit snippet details', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
    stubSnippet();
  });

  it('prefills the current details', () => {
    openSnippet();
    openEditModal();

    cy.get('#edit-name').should('have.value', 'Cool Snippet');
    cy.get('#edit-description').should('have.value', 'Prints a number');
    cy.get('#edit-language').should('contain.text', 'Printscript');
    cy.get('#edit-version').should('contain.text', '1.1');
  });

  it('updates name, description and version, sending only what changed', () => {
    cy.intercept(route('PUT', '/snippets/s1'), (req) =>
      req.reply({ body: detail({ ...req.body }) }),
    ).as('updateSnippet');
    openSnippet();
    openEditModal();

    cy.get('#edit-name').clear().type('Renamed Snippet');
    cy.get('#edit-description').clear().type('A better description');
    cy.get('#edit-version').click();
    cy.get('li[data-value="1.0"]').click();
    cy.contains('button', 'Save details').click();

    cy.wait('@updateSnippet').its('request.body').should('deep.equal', {
      name: 'Renamed Snippet',
      description: 'A better description',
      version: '1.0',
    });
    cy.contains('h2', 'Edit details').should('not.exist');
    cy.wait('@getSnippet');
  });

  it('changes the language and picks a version that exists for it', () => {
    cy.intercept(route('PUT', '/snippets/s1'), (req) =>
      req.reply({ body: detail({ ...req.body }) }),
    ).as('updateSnippet');
    openSnippet();
    openEditModal();

    cy.get('#edit-language').click();
    cy.get('li[data-value="java"]').click();
    cy.get('#edit-version').should('contain.text', '17');
    cy.contains('button', 'Save details').click();

    cy.wait('@updateSnippet')
      .its('request.body')
      .should('deep.equal', { language: 'java', version: '17' });
  });

  it('requires a description', () => {
    cy.intercept(route('PUT', '/snippets/s1'), { body: detail() }).as('updateSnippet');
    openSnippet();
    openEditModal();

    cy.get('#edit-description').clear();
    cy.contains('button', 'Save details').click();

    cy.contains('Description is required').should('be.visible');
    cy.contains('h2', 'Edit details').should('be.visible');
    cy.get('@updateSnippet.all').should('have.length', 0);

    cy.get('#edit-description').type('Fixed');
    cy.contains('Description is required').should('not.exist');
  });

  it('requires a name', () => {
    cy.intercept(route('PUT', '/snippets/s1'), { body: detail() }).as('updateSnippet');
    openSnippet();
    openEditModal();

    cy.get('#edit-name').clear();
    cy.contains('button', 'Save details').click();

    cy.contains('Name is required').should('be.visible');
    cy.get('@updateSnippet.all').should('have.length', 0);
  });

  it('shows the backend error when the update is rejected', () => {
    cy.intercept(route('PUT', '/snippets/s1'), {
      statusCode: 409,
      body: { message: 'A snippet with that name already exists' },
    }).as('updateSnippet');
    openSnippet();
    openEditModal();

    cy.get('#edit-name').clear().type('Taken');
    cy.contains('button', 'Save details').click();

    cy.wait('@updateSnippet');
    cy.contains('A snippet with that name already exists').should('be.visible');
    cy.contains('h2', 'Edit details').should('be.visible');
  });
});
