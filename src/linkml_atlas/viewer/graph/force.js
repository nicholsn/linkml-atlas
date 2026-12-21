// Offline headless Cytoscape bridge. Pass only dimensions and topology into
// the engine. Local keys also protect arbitrary LinkML IDs from selector syntax.
const AtlasForce = (() => {
  function graph(nodes, edges, mode) {
    const keys = new Map(nodes.map((n, i) => [n.id, 'n' + i]));
    const elements = nodes.map((node, i) => {
      const w = Math.max(1, Number(node.w) || 140);
      const h = Math.max(1, Number(node.h) || 60);
      // Cytoscape 3.34.3's classic CoSE swaps layoutDimensions().w and .h.
      const width = mode === 'COSE' ? h : w;
      const height = mode === 'COSE' ? w : h;
      // Classic CoSE needs distinct starting coordinates in a headless viewport.
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const radius = 110 * Math.sqrt(i);
      return {
        data: { id: keys.get(node.id), ordinal: i, width, height },
        position: { x: radius * Math.cos(angle), y: radius * Math.sin(angle) },
      };
    });
    edges.forEach((edge, i) => {
      const source = keys.get(edge.source), target = keys.get(edge.target);
      if (source && target && source !== target) {
        elements.push({ data: { id: 'e' + i, source, target } });
      }
    });
    const cytoscape = AtlasCytoscape();
    return cytoscape({
      headless: true, styleEnabled: !!mode, elements, layout: { name: 'preset' },
      style: [{ selector: 'node', style: { width: 'data(width)', height: 'data(height)' } }],
    });
  }

  function place(nodes, edges, mode, gap = 48) {
    if (!['COSE', 'FCOSE'].includes(mode)) throw new Error('Unknown force layout ' + mode);
    if (nodes.length < 2) return nodes.map(() => ({ x: 0, y: 0 }));
    const delta = gap - 48;
    const options = mode === 'COSE' ? {
      name: 'cose', randomize: false, numIter: 500, nodeRepulsion: 14000,
      idealEdgeLength: 130 + delta, componentSpacing: 120 + delta,
    } : {
      name: 'fcose', quality: 'default', randomize: true, numIter: 800,
      nodeSeparation: 100 + delta, nodeRepulsion: () => 12000,
      idealEdgeLength: () => 120 + delta, packComponents: false, tile: true,
      tilingPaddingHorizontal: 50 + delta, tilingPaddingVertical: 50 + delta,
    };
    const cy = graph(nodes, edges, mode);
    try {
      cy.layout({ ...options, fit: false, animate: false }).run();
      return nodes.map((_, i) => {
        const { x, y } = cy.getElementById('n' + i).position();
        return { x, y };
      });
    } finally {
      cy.destroy();
    }
  }

  function communities(nodes, edges) {
    if (nodes.length < 2) return nodes.map(n => [n.id]);
    const cy = graph(nodes, edges);
    try {
      const groups = cy.elements().markovClustering({
        // Keep distinct neighborhoods in densely connected schemas and bundles.
        expandFactor: 2, inflateFactor: 1.7, maxIterations: 30,
      });
      return groups.map(group => group.map(n => nodes[n.data('ordinal')].id));
    } finally {
      cy.destroy();
    }
  }

  return { place, communities };
})();
