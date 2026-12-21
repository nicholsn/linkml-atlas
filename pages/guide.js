// All content is available without JavaScript. The build embeds a local
// text index so search works on a static site without sending queries.
(() => {
  const {pages, bookmarks} = /* index */{};
  const root = new URL('./', document.currentScript.src);
  const shell = document.querySelector('.guide-shell');
  if (shell.dataset.page === 'home') {
    function bookmark() {
      const key = location.hash.slice(1);
      if (Object.hasOwn(bookmarks, key) && bookmarks[key]) {
        location.replace(new URL(bookmarks[key], root));
      }
    }
    bookmark();
    addEventListener('hashchange', bookmark);
  }

  const search = document.querySelector('.search');
  const field = search.querySelector('input');
  const results = document.getElementById('results');
  const count = document.getElementById('result-count');
  const normalize = s => s.toLowerCase().replace(/[_-]+/g, ' ').trim();
  const topics = pages.map(([path, category, title, intro, sections]) => ({
    path, category, title, intro,
    heading: normalize(title),
    sections: sections.map(([id, name, text]) => ({id, name, text: normalize(text), heading: normalize(name)}))
  }));
  function close() {
    results.hidden = true;
    count.textContent = '';
  }
  function find() {
    const query = normalize(field.value);
    if (!query) return close();
    const words = query.split(/\s+/);
    const found = [];
    // One result per page, linking directly to the best matching section.
    for (const topic of topics) {
      const lead = normalize(topic.intro);
      let best;
      for (const section of [{text: lead, heading: ''}, ...topic.sections]) {
        const content = topic.heading + ' ' + section.text;
        if (!words.every(word => content.includes(word))) continue;
        let score = topic.heading.includes(query) ? 50 : section.heading.includes(query) ? 35 : 0;
        if (section.text.includes(query)) score += 5;
        for (const word of words) {
          if (topic.heading.includes(word)) score += 8;
          if (section.heading.includes(word)) score += 4;
        }
        if (!best || score > best.score) best = {topic, section, score};
      }
      if (best) found.push(best);
    }
    found.sort((a, b) => b.score - a.score);
    results.replaceChildren();
    for (const {topic, section} of found) {
      const link = document.createElement('a');
      link.href = new URL(topic.path + (section.id ? '#' + section.id : ''), root);
      const subtitle = document.createElement('small');
      subtitle.textContent = topic.category + (section.id ? ' · ' + topic.title : '');
      link.append(subtitle, section.name || topic.title);
      link.addEventListener('click', close);
      results.append(link);
    }
    const status = found.length ? found.length + (found.length === 1 ? ' result' : ' results') :
      'No matches. Try a field name, control or command-line option.';
    if (!found.length) results.textContent = status;
    count.textContent = status;
    results.hidden = false;
    results.scrollTop = 0;
  }
  search.hidden = false;
  field.addEventListener('input', find);
  field.addEventListener('focus', find);
  field.addEventListener('click', find);
  search.addEventListener('keydown', event => {
    if (results.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      field.focus();
      close();
    } else if (event.key === 'Enter' && event.target === field) {
      results.firstElementChild?.click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = event.key === 'ArrowDown' ?
        (event.target === field ? results.firstElementChild : event.target.nextElementSibling) :
        (event.target === field ? results.lastElementChild : event.target.previousElementSibling || field);
      next?.focus();
    }
  });
  document.addEventListener('pointerdown', e => { if (!search.contains(e.target)) close(); });
  search.addEventListener('focusout', e => { if (!search.contains(e.relatedTarget)) close(); });

  // Keep a single semantic navigation tree across the desktop and phone layouts.
  for (const [selector, title, width] of [['.topics', 'Browse the guide', 860], ['.toc', 'On this page', 1160]]) {
    const nav = document.querySelector(selector);
    if (!nav) continue;
    const panel = document.createElement('details');
    const summary = document.createElement('summary');
    panel.className = 'mobile-' + selector.slice(1);
    summary.textContent = title;
    panel.append(summary);
    const narrow = matchMedia('(max-width: ' + width + 'px)');
    function position() {
      if (narrow.matches) {
        nav.replaceWith(panel);
        panel.append(nav);
      } else if (panel.isConnected) panel.replaceWith(nav);
    }
    nav.addEventListener('click', () => { panel.open = false; });
    position();
    narrow.addEventListener('change', position);
  }

  for (const code of document.querySelectorAll('pre > code')) {
    if (!navigator.clipboard) break;
    const button = document.createElement('button');
    button.className = 'copy';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = 'Selected';
      }
      setTimeout(() => { button.textContent = 'Copy'; }, 2200);
    });
    code.parentElement.prepend(button);
  }
})();
