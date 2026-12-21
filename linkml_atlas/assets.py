"""Viewer inputs shared by the offline generator and the browser runtime."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = "viewer/viewer.html"

# Keys match placeholders in the HTML template, which controls execution order.
VIEWER_ASSETS = {
    "STYLE": "viewer/style.css",
    "VIEW": "viewer/app.js",
    "GRAPH": "viewer/graph/graph.js",
    "BRANCHES": "viewer/graph/branches.js",
    "FORCE": "viewer/graph/force.js",
    "NETWORK": "viewer/graph/network.js",
    "PATHS": "viewer/graph/paths.js",
    "PATHS_STYLE": "viewer/graph/paths.css",
    "LINKS": "viewer/graph/links.js",
    "FIELDS": "viewer/schema/fields.js",
    "FIELDS_STYLE": "viewer/schema/fields.css",
    "HIERARCHY": "viewer/schema/hierarchy.js",
    "HIERARCHY_STYLE": "viewer/schema/hierarchy.css",
    "HIERARCHY_DETAILS": "viewer/schema/hierarchy-details.js",
    "SLOTS": "viewer/schema/slots.js",
    "CLASS_COMPARE": "viewer/matrix/class-compare.js",
    "CLASS_STYLE": "viewer/matrix/class-compare.css",
    "MATRIX": "viewer/matrix/class-matrix.js",
    "MATRIX_STYLE": "viewer/matrix/class-matrix.css",
    "CLUSTER": "viewer/matrix/class-cluster.js",
    "TREES": "viewer/matrix/dendrogram.js",
    "TREE_STYLE": "viewer/matrix/dendrogram.css",
    "CUTS": "viewer/matrix/class-cuts.js",
    "CUT_STYLE": "viewer/matrix/class-cuts.css",
    "SUBGRAPH": "viewer/sharing/subgraph.js",
    "PREVIEW": "viewer/sharing/preview.js",
    "VIEWS": "viewer/sharing/views.js",
    "CYTOSCAPE": "vendor/cytoscape.bundled.js",
    "ELK": "vendor/elk.bundled.js",
}
NOTICES = {
    "CYTOLICENSE": "vendor/CYTOSCAPE-LICENSES.md",
    "LICENSE": "vendor/ELK-LICENSE.md",
    "ATLAS_LICENSE": "LICENSE",
    "ATLAS_NOTICE": "NOTICE",
}
