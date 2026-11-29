import { openSnippet, route, stubBackend, stubSnippet, tab } from '../support/backend';

type TestView = {
  id: string;
  name: string;
  inputs: string[];
  expectedOutputs: string[];
  lastStatus: string;
};

const testView = (overrides: Partial<TestView> = {}): TestView => ({
  id: 't1',
  name: 'Sum test',
  inputs: ['2', '3'],
  expectedOutputs: ['5'],
  lastStatus: 'NOT_RUN',
  ...overrides,
});

const panel = () => cy.get('[role="tabpanel"]');
const openTests = () => {
  cy.get('[aria-label="Test"]').click();
  cy.contains('h5', 'Test snippet').should('be.visible');
};

/** In-memory test case store behind the /tests endpoints. */
const stubTests = (initial: TestView[]) => {
  let tests = [...initial];
  cy.intercept(route('GET', '/snippets/s1/tests'), (req) => req.reply({ body: tests })).as(
    'getTests',
  );
  cy.intercept(route('POST', '/snippets/s1/tests'), (req) => {
    const created = testView({ id: `t${tests.length + 1}`, ...req.body });
    tests = [...tests, created];
    req.reply({ statusCode: 201, body: created });
  }).as('createTest');
  cy.intercept(route('PUT', '/snippets/s1/tests/*'), (req) => {
    const id = req.url.split('/').pop();
    const updated = testView({ ...req.body, id });
    tests = tests.map((t) => (t.id === id ? updated : t));
    req.reply({ body: updated });
  }).as('updateTest');
  cy.intercept(route('DELETE', '/snippets/s1/tests/*'), (req) => {
    const id = req.url.split('/').pop();
    tests = tests.filter((t) => t.id !== id);
    req.reply({ statusCode: 204 });
  }).as('deleteTest');
};

describe('Snippet test cases', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
    stubSnippet();
  });

  it('creates a test case', () => {
    stubTests([]);
    openSnippet();
    openTests();

    panel().find('input').eq(0).type('Sum test');
    panel().find('input').eq(1).type('2{enter}3{enter}');
    panel().find('input').eq(2).type('5{enter}');
    panel().contains('button', 'Save').click();

    cy.wait('@createTest')
      .its('request.body')
      .should('deep.equal', {
        name: 'Sum test',
        inputs: ['2', '3'],
        expectedOutputs: ['5'],
      });
    tab('Sum test').should('be.visible');
    cy.contains('[role="tab"]', 'Sum test')
      .find('[data-testid="test-status"]')
      .should('contain.text', 'Not run');
  });

  it('does not allow saving a test case without a name', () => {
    stubTests([]);
    openSnippet();
    openTests();

    panel().contains('button', 'Save').should('be.disabled');
    panel().find('input').eq(0).type('x');
    panel().contains('button', 'Save').should('be.enabled');
  });

  it('edits an existing test case', () => {
    stubTests([testView()]);
    openSnippet();
    openTests();

    tab('Sum test').click();
    panel().find('input').eq(0).should('have.value', 'Sum test').clear().type('Sum of two');
    panel().find('input').eq(2).type('6{enter}');
    panel().contains('button', 'Save').click();

    cy.wait('@updateTest').then(({ request }) => {
      expect(request.url).to.match(/\/snippets\/s1\/tests\/t1$/);
      expect(request.body).to.deep.equal({
        name: 'Sum of two',
        inputs: ['2', '3'],
        expectedOutputs: ['5', '6'],
      });
    });
    tab('Sum of two').should('be.visible');
  });

  it('removes a test case', () => {
    stubTests([testView(), testView({ id: 't2', name: 'Other test' })]);
    openSnippet();
    openTests();

    tab('Sum test').click();
    panel().contains('button', 'Remove').click();

    cy.wait('@deleteTest')
      .its('request.url')
      .should('match', /\/snippets\/s1\/tests\/t1$/);
    cy.contains('[role="tab"]', 'Sum test').should('not.exist');
    tab('Other test').should('be.visible');
  });

  it('shows the status chip of each test case', () => {
    stubTests([
      testView({ id: 't1', name: 'Never run', lastStatus: 'NOT_RUN' }),
      testView({ id: 't2', name: 'Green', lastStatus: 'PASSED' }),
      testView({ id: 't3', name: 'Red', lastStatus: 'FAILED' }),
    ]);
    openSnippet();
    openTests();

    tab('Never run').find('[data-testid="test-status"]').should('contain.text', 'Not run');
    tab('Green').find('[data-testid="test-status"]').should('contain.text', 'Passed');
    tab('Red').find('[data-testid="test-status"]').should('contain.text', 'Failed');
  });

  it('polls while a test is PENDING until it settles', () => {
    let calls = 0;
    cy.intercept(route('GET', '/snippets/s1/tests'), (req) => {
      calls += 1;
      req.reply({ body: [testView({ lastStatus: calls < 3 ? 'PENDING' : 'PASSED' })] });
    }).as('getTests');
    openSnippet();
    openTests();

    tab('Sum test').find('[data-testid="test-status"]').should('contain.text', 'Pending');
    tab('Sum test')
      .find('[data-testid="test-status"]', { timeout: 15000 })
      .should('contain.text', 'Passed');
    cy.get('@getTests.all').should('have.length.at.least', 3);
  });
});
