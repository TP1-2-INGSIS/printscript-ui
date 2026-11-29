describe('debug', () => {
  it('dumps state', () => {
    cy.login();
    cy.visit('/');
    cy.wait(15000);
    const host = Cypress.env('VITE_AUTH0_DOMAIN');
    cy.origin(`https://${host}`, () => {
      cy.get('body').then(($b) => {
        const text = $b.text().replace(/\s+/g, ' ').slice(0, 600);
        const inputs = Array.from($b.find('input,button'))
          .map((e) => `${e.tagName}#${e.id}[${e.getAttribute('name')}=${e.getAttribute('value')}]`)
          .join(' ');
        throw new Error(
          `DEBUG path=${location.pathname} search=${location.search.slice(0, 200)}\ntext=${text}\nels=${inputs}`,
        );
      });
    });
  });
});
