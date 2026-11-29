describe('debug', () => {
  it('dumps state', () => {
    cy.login();
    cy.getAllCookies().then((cs) => {
      const names = cs.map((c) => `${c.domain}|${c.name}|${c.sameSite}|${c.secure}`).join('\n');
      cy.visit('/');
      cy.wait(15000);
      cy.url().then((u) => {
        cy.then(() => {
          throw new Error(
            `DEBUG url=${u.replace(/^(https:\/\/)[^/]+/, '$1HOST')}\ncookies:\n${names}`,
          );
        });
      });
    });
  });
});
