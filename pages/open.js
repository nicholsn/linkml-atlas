'use strict';

const form = document.querySelector('form');
const status = document.querySelector('#status');
const result = document.querySelector('#result');
const details = document.querySelector('#details');
const frame = document.querySelector('#viewer');
const download = document.querySelector('#download');
const openButton = form.querySelector('[type=submit]');
const example = document.querySelector('#example');
let worker;
let htmlURL;
let generation = 0;

function clear() {
  generation++;
  worker?.terminate();
  worker = undefined;
  if (htmlURL) URL.revokeObjectURL(htmlURL);
  htmlURL = undefined;
  frame.removeAttribute('srcdoc');
  result.hidden = true;
  details.hidden = true;
  status.textContent = '';
  openButton.disabled = false;
  example.disabled = false;
}

function build(schema, imports, instances) {
  clear();
  openButton.disabled = true;
  example.disabled = true;
  status.textContent = 'Starting the local LinkML engine…';
  if ([schema, ...imports, instances].filter(Boolean).reduce((size, file) => size + file.size, 0) > 25 * 1024 * 1024) {
    fail('The selected files exceed 25 MB. Try a smaller schema or instance dataset.');
    return;
  }
  const active = worker = new Worker('open-worker.js', {type: 'module'});
  active.onerror = () => fail('The browser engine could not start. Check your connection and try again.');
  active.onmessage = ({data}) => {
    if (worker !== active) return;
    if (data.status) {
      status.textContent = data.status;
      return;
    }
    if (data.error) {
      fail(data.error);
      return;
    }
    worker.terminate();
    worker = undefined;
    const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; frame-src 'self' about: blob:";
    frame.srcdoc = data.html.replace(/<head>/i, '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">');
    htmlURL = URL.createObjectURL(new Blob([data.html], {type: 'text/html;charset=utf-8'}));
    download.href = htmlURL;
    status.textContent = data.warnings.length
      ? `Viewer ready with ${data.warnings.length} model warnings.` : 'Viewer ready.';
    details.textContent = data.warnings.join('\n');
    details.hidden = !data.warnings.length;
    result.hidden = false;
    openButton.disabled = false;
    example.disabled = false;
  };
  active.postMessage({schema, imports, instances});
}

function fail(error) {
  clear();
  status.textContent = 'Could not open the selected files.';
  details.textContent = error;
  details.hidden = false;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  build(form.elements.schema.files[0], [...form.elements.imports.files], form.elements.instances.files[0]);
});
form.addEventListener('reset', clear);
example.addEventListener('click', async () => {
  clear();
  const current = generation;
  status.textContent = 'Loading the fictional film example…';
  example.disabled = true;
  try {
    const names = ['film.yaml', 'base.yaml', 'data.yaml'];
    const [schema, base, instances] = await Promise.all(names.map(async name => {
      const response = await fetch('example/' + name);
      if (!response.ok) throw new Error('The public film example is unavailable.');
      return new File([await response.blob()], name);
    }));
    if (current === generation) build(schema, [base], instances);
  } catch (error) {
    if (current === generation) fail(error.message);
  }
});
