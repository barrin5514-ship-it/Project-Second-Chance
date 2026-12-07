
- source_spec: `_bmad-output/implementation-artifacts/spec-saved-legal-resources-screen.md`
  summary: Saved-resource responses should carry X-PSC-Session-Ref and the client should bind list and writes to it.
  evidence: The API contract says the header is set; `apps/server/src/resources/savedResourcesRoutes.ts` never sets it.
- source_spec: `_bmad-output/implementation-artifacts/spec-saved-legal-resources-screen.md`
  summary: The saved list should show each source's bilingual summary and limits.
  evidence: `GET /api/resources/saved` returns neither, so the screen shows only title, authority and place.
