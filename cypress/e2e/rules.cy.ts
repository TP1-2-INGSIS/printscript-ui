import { route, stubBackend } from '../support/backend';

const LINT_CONFIG = {
  identifierFormat: 'camel case',
  maxLineLength: 80,
  printlnOnlyLiterals: true,
  readInputOnlyLiterals: false,
};

const FORMAT_CONFIG = {
  spaceBeforeColon: false,
  spaceAfterColon: true,
  lineBreaksAfterPrintln: 1,
};

const rulesResponse = (kind: string, config: Record<string, unknown>) => ({
  language: 'printscript',
  kind,
  isDefault: false,
  config,
});

const card = (title: string) => cy.contains('h6', title).parent();
const rule = (title: string, name: string) => card(title).contains('li', name);

describe('Rules screens', () => {
  beforeEach(() => {
    cy.login();
    stubBackend();
    cy.intercept(route('GET', '/rules/printscript/lint'), {
      body: rulesResponse('lint', LINT_CONFIG),
    }).as('getLintRules');
    cy.intercept(route('GET', '/rules/printscript/format'), {
      body: rulesResponse('format', FORMAT_CONFIG),
    }).as('getFormatRules');
  });

  const openRules = () => {
    cy.visit('/');
    cy.contains('button', 'Rules').click();
    cy.url().should('match', /\/rules$/);
    cy.wait(['@getLintRules', '@getFormatRules']);
  };

  it('loads the linting and formatting rules', () => {
    openRules();

    cy.contains('h3', 'Rules').should('be.visible');
    rule('Linting rules', 'identifierFormat')
      .find('input[type="text"]')
      .should('have.value', 'camel case');
    rule('Linting rules', 'maxLineLength').find('input[type="number"]').should('have.value', '80');
    rule('Linting rules', 'printlnOnlyLiterals')
      .find('input[type="checkbox"]')
      .should('be.checked');
    rule('Linting rules', 'readInputOnlyLiterals')
      .find('input[type="checkbox"]')
      .should('not.be.checked');
    rule('Formatting rules', 'spaceBeforeColon')
      .find('input[type="checkbox"]')
      .should('not.be.checked');
    rule('Formatting rules', 'lineBreaksAfterPrintln')
      .find('input[type="number"]')
      .should('have.value', '1');
  });

  it('toggles linting rules, saves them and handles the 202 response', () => {
    cy.intercept(route('PUT', '/rules/printscript/lint'), { statusCode: 202 }).as('putLintRules');
    openRules();

    rule('Linting rules', 'readInputOnlyLiterals').find('input[type="checkbox"]').check();
    rule('Linting rules', 'printlnOnlyLiterals').find('input[type="checkbox"]').uncheck();
    rule('Linting rules', 'maxLineLength').find('input[type="number"]').type('{selectall}120');
    rule('Linting rules', 'identifierFormat').find('input[type="text"]').clear().type('snake case');
    card('Linting rules').contains('button', 'Save').click();

    cy.wait('@putLintRules')
      .its('request.body')
      .should('deep.equal', {
        config: {
          identifierFormat: 'snake case',
          maxLineLength: 120,
          printlnOnlyLiterals: false,
          readInputOnlyLiterals: true,
        },
      });
    cy.contains('Las reglas se están aplicando en segundo plano').should('be.visible');
    // The screen reloads the rules after the 202.
    cy.wait('@getLintRules');
  });

  it('toggles formatting rules, saves them and handles the 202 response', () => {
    cy.intercept(route('PUT', '/rules/printscript/format'), { statusCode: 202 }).as(
      'putFormatRules',
    );
    openRules();

    rule('Formatting rules', 'spaceBeforeColon').find('input[type="checkbox"]').check();
    rule('Formatting rules', 'lineBreaksAfterPrintln')
      .find('input[type="number"]')
      .type('{selectall}2');
    card('Formatting rules').contains('button', 'Save').click();

    cy.wait('@putFormatRules')
      .its('request.body')
      .should('deep.equal', {
        config: { spaceBeforeColon: true, spaceAfterColon: true, lineBreaksAfterPrintln: 2 },
      });
    cy.contains('Las reglas se están aplicando en segundo plano').should('be.visible');
  });
});
