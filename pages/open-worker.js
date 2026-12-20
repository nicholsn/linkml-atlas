import {loadPyodide} from './runtime/pyodide.mjs';

const runtime = new URL('runtime/', self.location.href);
let engine;

async function initialize() {
  const py = await loadPyodide({indexURL: runtime.href});
  const [packages, archive] = await Promise.all([
    fetch(new URL('packages.json', runtime)),
    fetch(new URL('atlas.zip', runtime))
  ]);
  if (!packages.ok || !archive.ok) throw new Error('Browser engine files are unavailable.');
  await py.loadPackage(await packages.json());
  py.unpackArchive(await archive.arrayBuffer(), 'zip', {extractDir: '/atlas'});
  py.runPython(`
import sys
sys.path.insert(0, "/atlas")
from atlas_browser import build_view
import json
`);
  // The projector has everything it needs before any selected file is read.
  self.fetch = () => Promise.reject(new Error('Network access is disabled for local files.'));
  self.XMLHttpRequest = undefined;
  self.WebSocket = undefined;
  self.EventSource = undefined;
  return py;
}

self.onmessage = async ({data: {schema, imports, instances}}) => {
  let py;
  try {
    self.postMessage({status: 'Starting the local LinkML engine…'});
    py = await (engine ??= initialize());
    self.postMessage({status: 'Reading files and building the graph…'});
    py.FS.mkdir('/selected');
    const names = new Set();
    for (const file of [schema, ...imports]) {
      if (file.name.includes('/') || file.name.includes('\\') || !/\.ya?ml$|\.json$/i.test(file.name)) {
        throw new Error('Select YAML or JSON schema files.');
      }
      if (names.has(file.name)) throw new Error('Select each schema filename only once.');
      names.add(file.name);
      py.FS.writeFile('/selected/' + file.name, new Uint8Array(await file.arrayBuffer()));
    }
    if (instances) py.FS.writeFile('/selected/.instances.yaml', new Uint8Array(await instances.arrayBuffer()));
    py.globals.set('schema_name', schema.name);
    py.globals.set('has_instances', Boolean(instances));
    const result = py.runPython(`
json.dumps(build_view("/selected", schema_name, ".instances.yaml" if has_instances else None))
`);
    const [html, warnings] = JSON.parse(result);
    self.postMessage({html, warnings});
  } catch (error) {
    self.postMessage({error: error.message || String(error)});
  } finally {
    if (py) {
      for (const name of py.FS.readdir('/selected').filter(name => name !== '.' && name !== '..')) {
        py.FS.unlink('/selected/' + name);
      }
      py.FS.rmdir('/selected');
    }
  }
};
