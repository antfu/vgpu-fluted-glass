## Rules that apply everywhere

- **MUST**, **MUST NOT**, **SHOULD** and **MAY** use RFC 2119 meanings. They mark
  real invariants - layer boundaries, wire contracts, output shapes - not house style.
- Before a PR, all gates MUST pass:
  `pnpm run ci` (`pnpm lint && pnpm typecheck && pnpm knip && pnpm shader:check && pnpm build && pnpm test --run`).
  Commits follow Conventional Commits.
