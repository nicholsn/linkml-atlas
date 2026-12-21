#!/usr/bin/env python3
"""Compatibility entry point for the Atlas generator and existing Python callers."""
from linkml_atlas.generate import (
    add_inferred, compact, configure_and_render, dataset, focus_labels, load_inputs,
    main, render, suggestion, with_class_comparison, with_class_matrix,
)

if __name__ == "__main__":
    main()
