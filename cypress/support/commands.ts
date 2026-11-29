/// <reference types="cypress" />

/**
 * Real Auth0 login: drives the Universal Login page exactly like a user would. There is no
 * bypass in the application, so the credentials of a dedicated Auth0 test user are required
 * (CYPRESS_AUTH0_USERNAME / CYPRESS_AUTH0_PASSWORD, plus the Auth0 domain, which is read from
 * CYPRESS_AUTH0_DOMAIN or, as a fallback, from VITE_AUTH0_DOMAIN).
 */
const auth0Domain = (): string => {
  const raw = Cypress.env('AUTH0_DOMAIN') || Cypress.env('VITE_AUTH0_DOMAIN');
  if (!raw) {
    throw new Error('cy.login(): set CYPRESS_AUTH0_DOMAIN (or VITE_AUTH0_DOMAIN)');
  }
  return /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
};

const loginViaAuth0Ui = (username: string, password: string) => {
  // The app redirects unauthenticated users to the Auth0 Universal Login page.
  cy.visit('/');

  cy.origin(auth0Domain(), { args: { username, password } }, ({ username, password }) => {
    cy.get('input#username', { timeout: 30000 }).type(username);
    // "Identifier first" tenants show the password on a second step.
    cy.get('body').then(($body) => {
      if ($body.find('input#password').length === 0) {
        cy.get('button[name=action][value=default]').click();
      }
    });
    cy.get('input#password').type(password, { log: false });
    cy.get('button[name=action][value=default]').click();
  });

  // Back in the app (callback handled by the Auth0 SDK): the navbar shows the logout button.
  cy.contains('button', 'Logout', { timeout: 30000 }).should('be.visible');
};

/**
 * The Auth0 SDK keeps its tokens in memory, so every page load re-authenticates through the
 * Auth0 session cookie (SSO) restored by cy.session. For `localhost` redirect URIs Auth0 never
 * skips (nor remembers) the consent of the API, so that silent round trip lands on an
 * "Authorize App" page that has to be accepted. The consent page and the callback are both
 * observed on the network because the page cannot be queried while it moves between origins.
 */
let sessionActive = false;
Cypress.on('test:before:run', () => {
  sessionActive = false;
});

Cypress.Commands.overwrite('visit', (originalFn, ...args) => {
  if (!sessionActive) {
    return originalFn(...args);
  }
  let consentShown = false;
  let callbackSeen = false;
  cy.intercept({ method: 'GET', pathname: '/u/consent' }, () => {
    consentShown = true;
  });
  cy.intercept({ method: 'GET', url: /^https?:\/\/localhost(:\d+)?\/\?(.*&)?code=/ }, () => {
    callbackSeen = true;
  });

  originalFn(...args);
  cy.wait(15000);
  cy.then(() => {
    if (!consentShown && !callbackSeen) {
      cy.origin(auth0Domain(), () => {
        cy.get('body').then(($b) => {
          const els = Array.from($b.find('input,button'))
            .map(
              (e) =>
                e.tagName +
                '#' +
                e.id +
                '[' +
                e.getAttribute('name') +
                '=' +
                e.getAttribute('value') +
                ']',
            )
            .join(' ');
          throw new Error(
            'DEBUG path=' +
              location.pathname +
              ' text=' +
              $b.text().replace(/\s+/g, ' ').slice(0, 200) +
              ' els=' +
              els,
          );
        });
      });
    }
  });
  cy.then(() => {
    if (consentShown) {
      cy.origin(auth0Domain(), () => {
        cy.get('button[name=action][value=accept]', { timeout: 30000 }).click();
      });
    }
  });
});

Cypress.Commands.add('login', (username?: string, password?: string) => {
  const user = username ?? Cypress.env('AUTH0_USERNAME');
  const pass = password ?? Cypress.env('AUTH0_PASSWORD');
  if (!user || !pass) {
    throw new Error('cy.login(): set CYPRESS_AUTH0_USERNAME and CYPRESS_AUTH0_PASSWORD');
  }

  cy.session(
    ['auth0', user],
    () => {
      loginViaAuth0Ui(user, pass);
    },
    {
      cacheAcrossSpecs: true,
      validate: () => {
        // The Auth0 SDK keeps the tokens in memory, so what survives between specs is the Auth0
        // session (SSO) cookie of the tenant: the app silently re-authenticates with it when
        // visited. Checking the cookie avoids navigating (and racing the redirect round trip).
        const host = new URL(auth0Domain()).hostname;
        cy.getAllCookies().then((cookies) => {
          expect(
            cookies.some((c) => host.endsWith(c.domain.replace(/^[.]/, ''))),
            'Auth0 session cookie',
          ).to.eq(true);
        });
      },
    },
  );
  cy.then(() => {
    sessionActive = true;
  });
});
