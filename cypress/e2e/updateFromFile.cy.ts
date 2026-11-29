import { detail, openSnippet, route, stubBackend, stubSnippet, summary } from '../support/backend';

const NEW_CONTENT = 'println("from file");';
const UPDATE_INPUT = '[data-testid="update-file-input"]';

describe('Update snippet from file', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
    stubSnippet();
  });

  it('uploads the file as multipart and shows the new content', () => {
    let uploaded = false;
    cy.intercept(route('GET', '/snippets/s1'), (req) =>
      req.reply({ body: detail({ content: uploaded ? NEW_CONTENT : detail().content }) }),
    ).as('getSnippet');
    cy.intercept(route('PUT', '/snippets/s1/upload'), (req) => {
      uploaded = true;
      req.reply({ body: detail({ content: NEW_CONTENT }) });
    }).as('uploadSnippet');
    openSnippet();

    cy.get('[aria-label="Update from file"]').should('be.enabled');
    cy.get(UPDATE_INPUT).selectFile(
      { contents: Cypress.Buffer.from(NEW_CONTENT), fileName: 'new.prs' },
      { force: true },
    );

    cy.wait('@uploadSnippet').then(({ request }) => {
      expect(request.headers['content-type']).to.match(/^multipart\/form-data; boundary=/);
      expect(request.headers.authorization).to.match(/^Bearer /);
      const raw = request.body as string | ArrayBuffer;
      const body = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
      expect(body).to.contain('name="file"');
      expect(body).to.contain('filename="new.prs"');
      expect(body).to.contain(NEW_CONTENT);
    });
    cy.contains('Snippet updated from file').should('be.visible');
    cy.get('.npm__react-simple-code-editor__textarea').should('have.value', NEW_CONTENT);
  });

  it('shows the validation errors with line and column on 422', () => {
    cy.intercept(route('PUT', '/snippets/s1/upload'), {
      statusCode: 422,
      body: {
        error: 'INVALID_SNIPPET',
        message: 'Snippet is not valid',
        details: [{ rule: 'syntax', message: 'Unexpected token', line: 4, column: 9 }],
      },
    }).as('uploadSnippet');
    openSnippet();

    cy.get(UPDATE_INPUT).selectFile(
      { contents: Cypress.Buffer.from('let = ;'), fileName: 'bad.prs' },
      { force: true },
    );

    cy.wait('@uploadSnippet');
    cy.contains('Snippet is not valid').should('be.visible');
    cy.contains('Line 4, Col 9: Unexpected token').should('be.visible');
    cy.get('.npm__react-simple-code-editor__textarea').should('have.value', detail().content);
  });

  it('rejects an unsupported extension without calling the backend', () => {
    cy.intercept(route('PUT', '/snippets/s1/upload'), { body: detail() }).as('uploadSnippet');
    openSnippet();

    cy.get(UPDATE_INPUT).selectFile(
      { contents: Cypress.Buffer.from('x'), fileName: 'data.xyz' },
      { force: true },
    );

    cy.contains('File type xyz not supported').should('be.visible');
    cy.get('@uploadSnippet.all').should('have.length', 0);
  });

  it('rejects a file of another language', () => {
    cy.intercept(route('PUT', '/snippets/s1/upload'), { body: detail() }).as('uploadSnippet');
    openSnippet();

    cy.get(UPDATE_INPUT).selectFile(
      { contents: Cypress.Buffer.from('class A {}'), fileName: 'A.java' },
      { force: true },
    );

    cy.contains('does not match the snippet language').should('be.visible');
    cy.get('@uploadSnippet.all').should('have.length', 0);
  });

  it('is not offered to a user with the READ role', () => {
    const shared = { ownerId: 'auth0|someone-else', role: 'READ' as const };
    stubBackend([summary(shared)]);
    stubSnippet(detail(shared));
    openSnippet();

    cy.contains('h4', 'Cool Snippet').should('be.visible');
    cy.get('[aria-label="Update from file"]').should('not.exist');
    cy.get(UPDATE_INPUT).should('not.exist');
  });
});
