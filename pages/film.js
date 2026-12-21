// The landing page only needs the three credits for After Rain.
// Keep the full graph and its layout engines behind the demo links.
(() => {
  const film = document.querySelector('.film');
  const modes = film.querySelectorAll('.film-switch button');
  const nodes = film.querySelectorAll('[data-record]');
  const edges = film.querySelectorAll('[data-edge]');
  const dialog = film.querySelector('#film-node');

  for (const button of modes) {
    button.addEventListener('click', () => {
      for (const mode of modes) {
        mode.setAttribute('aria-pressed', mode === button);
        document.getElementById(mode.getAttribute('aria-controls')).hidden = mode !== button;
      }
      film.querySelector('#film-mode').textContent =
        film.querySelector('#film-schema').hidden ? 'Property graph' : 'Schema structure';
    });
  }

  const demo = (record, edgeKey) => 'demo.html#' + new URLSearchParams({record, edgeKey});
  const [actor, movie] = nodes;
  const credits = Array.from(edges, button => ({
    edgeKey: button.dataset.edge,
    role: button.querySelector('span').textContent,
    order: button.dataset.billing,
    person: actor.querySelector('strong').textContent,
  }));

  for (const [index, button] of edges.entries()) {
    button.addEventListener('click', () => {
      const {edgeKey, role, order} = credits[index];
      for (const other of edges) other.setAttribute('aria-pressed', other === button);
      film.querySelector('#credit-role').textContent = role;
      film.querySelector('#credit-order').textContent = order;
      film.querySelector('#credit-link').href = demo(actor.dataset.record, edgeKey);
    });
  }

  for (const node of nodes) {
    node.addEventListener('click', () => {
      const byMovie = node === movie;
      dialog.querySelector('h2').textContent = node.querySelector('strong').textContent;
      dialog.querySelector('#record-info').textContent = byMovie ? 'Movie · Released 2025' : 'Person · Born 1988';
      dialog.querySelector('#neighbor').textContent = byMovie ? 'Person' : 'Movie';
      const rows = dialog.querySelector('tbody');
      rows.replaceChildren();
      const selected = film.querySelector('[data-edge][aria-pressed="true"]').dataset.edge;
      const visible = credits.slice();
      if (byMovie) {
        visible.push({edgeKey: '5cef6c62c85f76ca29be3ddb997fe940', role: 'The Musician', order: '2', person: 'Noah Ortiz'});
        visible.sort((a, b) => a.order - b.order);
      }
      for (const {edgeKey, role, order, person} of visible) {
        const row = rows.insertRow();
        row.insertCell().textContent = byMovie ? person : movie.querySelector('strong').textContent;
        const link = document.createElement('a');
        link.href = demo(node.dataset.record, edgeKey);
        link.textContent = role;
        row.insertCell().append(link);
        row.insertCell().textContent = order;
        if (edgeKey === selected) {
          row.className = 'current';
          link.setAttribute('aria-current', 'true');
        }
      }
      dialog.showModal();
    });
  }
})();
