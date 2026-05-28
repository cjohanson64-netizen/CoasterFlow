# TAT v4.1 Extension Editor Assist Passes

This pass adds the editor-assist layer on top of validator-backed diagnostics and role-aware yellow linting.

## Added providers

- Hover provider
- Completion provider
- Code action / quick-fix provider
- Document symbol / outline provider
- Same-file definition and references provider
- Conservative document formatter

## Guardrail

New provider files are intentionally small and responsibility-focused. The formatter is conservative and does not attempt a full AST rewrite.

## Notes

Definition/reference support is same-file first. Cross-file import navigation should be a later pass after import resolution metadata is exposed consistently to the extension.
