# Dependencies

CI fails when `npm audit --omit=dev --audit-level=high` finds something in the API or the site.

## Accepted advisories

| Package | Severity | Why it stays | Look again |
|---|---|---|---|
| `glob` and `minimatch`, through `typeorm` 0.3 and `archiver` 7 | Moderate | They only read file patterns written in our own code. `archiver` 8 loads as an ES module only, which our test runner cannot do, and `typeorm` 1 is a large change | 23 March 2027 |

## Held back

- **NestJS 11, not 12.** Version 11 still gets fixes. Look again on 23 March 2027.
- **`typeorm` 0.3.** Version 1 changes how entities and queries are written. Plan it as a task of its own.
