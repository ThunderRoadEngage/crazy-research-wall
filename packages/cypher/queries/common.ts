import { CaseId } from '@crw/shared';
import { z } from 'zod';

/** Base for every case-scoped query input. */
export const CaseScoped = z.object({ caseId: CaseId });

/** Count of usable supporting Evidence for a bound variable; excluded stubs never count (ADR-012). */
export function usableEvidenceCount(variable: 'a' | 'n'): string {
  return (
    'COUNT { (' +
    variable +
    ')-[:SUPPORTED_BY {caseId: $caseId}]->(ev:Evidence {caseId: $caseId}) WHERE coalesce(ev.excluded, false) = false }'
  );
}
