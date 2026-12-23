import Button from '@/components/inputs/Button';
import { useI18n } from '@/i18n/i18n';
import {
  AUDIT_ENTITY_TYPES,
  auditRecordPath,
  describeAuditAction,
  humanizeIdentifier,
  shortAuditId,
} from '@/pages/audit/auditLog.helpers';
import type { AuditLog } from '@/types/models/auditLog.types';
import { formatDate } from '@/utils/strings.helper';
import { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';

/** The label for a record type: translated for the known ones, readable for the rest. */
export const useAuditEntityLabel = () => {
  const { t } = useI18n();
  return useCallback(
    (entityType: string | null | undefined) => {
      if (!entityType) return '';
      return (AUDIT_ENTITY_TYPES as readonly string[]).includes(entityType)
        ? t(`pages.audit.type.${entityType}`)
        : humanizeIdentifier(entityType);
    },
    [t],
  );
};

export const useAuditLogColumns = (onView: (entry: AuditLog) => void) => {
  const { t } = useI18n();
  const entityLabel = useAuditEntityLabel();

  const auditLogColumns = useMemo<ColumnDef<AuditLog>[]>(
    () => [
      {
        header: t('pages.audit.column.when'),
        accessorKey: 'createdAt',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {formatDate(row.original.createdAt, 'D MMM YYYY, HH:mm')}
          </span>
        ),
      },
      {
        header: t('pages.audit.column.who'),
        accessorKey: 'actorEmail',
        cell: ({ row }) => {
          const { actorId, actorName, actorEmail } = row.original;
          if (!actorId && !actorEmail) return t('pages.audit.system');
          return (
            <div className="flex min-w-0 flex-col">
              <span className="text-(--ink)">{actorName || actorEmail}</span>
              {actorName && actorEmail ? (
                <span className="type-meta [overflow-wrap:anywhere]">{actorEmail}</span>
              ) : null}
            </div>
          );
        },
      },
      {
        header: t('pages.audit.column.action'),
        accessorKey: 'action',
        cell: ({ row }) => describeAuditAction(row.original.action),
      },
      {
        header: t('pages.audit.column.record'),
        accessorKey: 'entityType',
        cell: ({ row }) => {
          const { entityType, entityId } = row.original;
          if (!entityType) return t('pages.audit.none');
          const path = auditRecordPath(entityType, entityId);
          return (
            <div className="flex min-w-0 flex-col">
              <span className="text-(--ink)">{entityLabel(entityType)}</span>
              {entityId ? (
                path ? (
                  <Link
                    to={path}
                    title={entityId}
                    className="type-meta underline-offset-2 hover:underline"
                  >
                    {shortAuditId(entityId)}
                  </Link>
                ) : (
                  <span className="type-meta" title={entityId}>
                    {shortAuditId(entityId)}
                  </span>
                )
              ) : null}
            </div>
          );
        },
      },
      {
        header: t('table.actions'),
        accessorKey: 'actions',
        cell: ({ row }) => (
          <Button size="sm" onClick={() => onView(row.original)}>
            {t('action.view')}
          </Button>
        ),
      },
    ],
    [entityLabel, onView, t],
  );

  return { auditLogColumns };
};
