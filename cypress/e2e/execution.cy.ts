import { openSnippet, route, stubBackend, stubSnippet, tab } from '../support/backend';
import { WsHandler } from '../support/fakeWebSocket';

const output = () => cy.get('[data-testid="execution-output"]');
const sentFrames = () => cy.window().its('__fakeWs.sent');
/** Asserts that the app opened a WebSocket whose URL matches (ignores e.g. the Vite HMR socket). */
const expectSocketUrl = (pattern: RegExp) =>
  cy
    .window()
    .its('__fakeWs.urls')
    .should((urls: string[]) => {
      expect(
        urls.some((url) => pattern.test(url)),
        urls.join(', '),
      ).to.eq(true);
    });

describe('Interactive execution (WebSocket)', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
    stubSnippet();
  });

  it('streams the output, asks for input and finishes', () => {
    const ws: WsHandler = (socket) => {
      socket.onClientMessage((message) => {
        if (message.type === 'input') {
          socket.play([{ type: 'output', value: `Hello, ${message.value}` }, { type: 'finished' }]);
        }
      });
      socket.play([
        { type: 'output', value: 'Starting' },
        { type: 'input-request', prompt: 'What is your name?' },
      ]);
    };
    openSnippet('Cool Snippet', { ws });

    cy.get('[data-testid="run-button"]').click();

    expectSocketUrl(/\/snippets\/s1\/run\?access_token=/);
    output().should('contain.text', 'Starting');
    // The input box is enabled and shows the prompt sent by the interpreter.
    cy.get('input[placeholder="What is your name?"]').should('be.enabled').type('Ana{enter}');

    output().should('contain.text', '> Ana').and('contain.text', 'Hello, Ana');
    cy.contains('Execution finished').should('exist');
    sentFrames().should('deep.include', { type: 'input', value: 'Ana' });
    cy.get('[data-testid="run-button"]').should('have.attr', 'aria-label', 'Run');
  });

  it('shows the error reported by the interpreter with its position', () => {
    const ws: WsHandler = (socket) =>
      socket.play([
        { type: 'output', value: 'before the error' },
        { type: 'error', message: 'Unexpected token', line: 2, column: 5 },
      ]);
    openSnippet('Cool Snippet', { ws });

    cy.get('[data-testid="run-button"]').click();

    output().should('contain.text', 'before the error');
    cy.contains('Unexpected token (line 2, col 5)').should('exist');
    cy.contains('Execution finished').should('not.exist');
  });

  it('stops a running execution', () => {
    const ws: WsHandler = (socket) => socket.play([{ type: 'output', value: 'working...' }]);
    openSnippet('Cool Snippet', { ws });

    cy.get('[data-testid="run-button"]').click();
    output().should('contain.text', 'working...');
    cy.get('[data-testid="run-button"]').should('have.attr', 'aria-label', 'Stop run').click();

    sentFrames().should('deep.include', { type: 'stop' });
    cy.get('[data-testid="run-button"]').should('have.attr', 'aria-label', 'Run');
  });
});

describe('Test run streaming (WebSocket)', () => {
  const testView = { id: 't1', name: 'Sum test', inputs: ['2'], expectedOutputs: ['3'] };

  beforeEach(() => {
    cy.login();
    stubBackend();
    stubSnippet();
    cy.intercept(route('GET', '/snippets/s1/tests'), {
      body: [{ ...testView, lastStatus: 'NOT_RUN' }],
    }).as('getTests');
  });

  const runTest = (ws: WsHandler) => {
    openSnippet('Cool Snippet', { ws });
    cy.get('[aria-label="Test"]').click();
    tab('Sum test').click();
    cy.get('[role="tabpanel"]')
      .contains('button', /^Test$/)
      .click();
  };

  it('shows the live output and a passing result', () => {
    runTest((socket) =>
      socket.play([
        { type: 'output', value: 'adding' },
        { type: 'output', value: 'done' },
        { type: 'result', status: 'PASSED', expectedOutputs: ['3'], actualOutputs: ['3'] },
      ]),
    );

    expectSocketUrl(/\/snippets\/s1\/tests\/t1\/run\?access_token=/);
    cy.get('[data-testid="test-live-output"]').should('contain.text', 'adding');
    cy.get('[data-testid="test-live-output"]').should('contain.text', 'done');
    cy.get('[data-testid="test-result"]').should('contain.text', 'Expected output');
    cy.get('[role="tabpanel"]').contains('Pass').should('be.visible');
    // The test list is refreshed once the run ends.
    cy.get('@getTests.all').should('have.length.at.least', 2);
  });

  it('shows a failing result with the interpreter error', () => {
    runTest((socket) =>
      socket.play([
        {
          type: 'result',
          status: 'FAILED',
          expectedOutputs: ['3'],
          actualOutputs: ['4'],
          error: { message: 'Output mismatch', line: 1, column: 1 },
        },
      ]),
    );

    cy.get('[role="tabpanel"]').contains('Fail').should('be.visible');
    cy.get('[data-testid="test-result"]')
      .should('contain.text', 'Line 1, Col 1: Output mismatch')
      .and('contain.text', '4');
  });

  it('shows the error when the run cannot be completed', () => {
    runTest((socket) => socket.play([{ type: 'error', message: 'Interpreter crashed' }]));

    cy.get('[role="tabpanel"]').contains('Interpreter crashed').should('be.visible');
    cy.get('[data-testid="test-result"]').should('not.exist');
  });
});
