import { KeyValueList, KeyValuePair } from '@/components/inputs/KeyValuePair';
import Modal from '@/components/modals/Modal';
import { useAuditEntityLabel } from '@/hooks/audit/columns.auditLog';
import { useI18n } from '@/i18n/i18n';
import {
  describeAuditAction,
  diffAuditChanges,
  formatAuditValue,
  humanizeIdentifier,
} from '@/pages/audit/auditLog.helpers';
import type { AuditLog } from '@/types/models/auditLog.types';
import { formatDate } from '@/utils/strings.helper';
import { useMemo } from 'react';

interface AuditLogDetailsProps {
  entry: AuditLog | null;
  onClose: () => void;
}

const AuditLogDetails = ({ entry, onClose }: AuditLogDetailsProps) => {
  const { t } = useI18n();
  const entityLabel = useAuditEntityLabel();
  const rows = useMemo(() => diffAuditChanges(entry?.changes), [entry]);
  const none = t('pages.audit.none');

  const renderValue = (value: unknown) => {
    const text = formatAuditValue(value);
    return text === null ? <span className="text-(--placeholder)">{none}</span> : text;
  };

  const hasActor = Boolean(entry?.actorId || entry?.actorEmail);

  return (
    <Modal
      isOpen={Boolean(entry)}
      onClose={onClose}
      heading={t('pages.audit.detail.heading')}
      className="sm:max-w-[640px]"
    >
      {entry ? (
        <article className="flex w-full min-w-0 flex-col gap-5">
          <KeyValueList className="md:grid-cols-1">
            <KeyValuePair
              keyText="when"
              label={t('pages.audit.column.when')}
              valueText={formatDate(entry.createdAt, 'D MMM YYYY, HH:mm:ss')}
            />
            <KeyValuePair
              keyText="who"
              label={t('pages.audit.column.who')}
              valueText={
                hasActor ? (
                  <span className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
                    <span>{entry.actorName || entry.actorEmail}</span>
                    {entry.actorName && entry.actorEmail ? (
                      <span className="type-meta">{entry.actorEmail}</span>
                    ) : null}
                  </span>
                ) : (
                  t('pages.audit.system')
                )
              }
            />
            <KeyValuePair
              keyText="action"
              label={t('pages.audit.column.action')}
              valueText={
                <span className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
                  <span>{describeAuditAction(entry.action)}</span>
                  <span className="type-meta">{entry.action}</span>
                </span>
              }
            />
            <KeyValuePair
              keyText="record"
              label={t('pages.audit.column.record')}
              emptyText={none}
              valueText={
                entry.entityType ? (
                  <span className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
                    <span>{entityLabel(entry.entityType)}</span>
                    {entry.entityId ? (
                      <span className="type-meta">{entry.entityId}</span>
                    ) : null}
                  </span>
                ) : undefined
              }
            />
            <KeyValuePair
              keyText="route"
              label={t('pages.audit.detail.route')}
              valueText={
                <span className="[overflow-wrap:anywhere]">
                  {entry.method} {entry.route}
                </span>
              }
            />
            <KeyValuePair
              keyText="ip"
              label={t('pages.audit.detail.ip')}
              emptyText={none}
              valueText={entry.ip ?? undefined}
            />
          </KeyValueList>

          <section className="flex min-w-0 flex-col gap-3">
            <h3 className="type-label text-(--ink)">{t('pages.audit.detail.changes')}</h3>
            {entry.changes === null ? (
              <p className="type-body text-(--muted)">{t('pages.audit.detail.noChanges')}</p>
            ) : rows.length === 0 ? (
              <p className="type-body text-(--muted)">{t('pages.audit.detail.sameValues')}</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {rows.map((row) => (
                  <li
                    key={row.key}
                    className="flex min-w-0 flex-col gap-2 rounded-md bg-(--surface) px-3 py-2.5"
                  >
                    <span className="type-label text-(--ink) [overflow-wrap:anywhere]">
                      {humanizeIdentifier(row.key)}
                    </span>
                    <dl className="m-0 grid min-w-0 gap-3 sm:grid-cols-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <dt className="type-meta">{t('pages.audit.detail.before')}</dt>
                        <dd className="m-0 type-body text-(--ink) [overflow-wrap:anywhere]">
                          {renderValue(row.before)}
                        </dd>
                      </div>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <dt className="type-meta">{t('pages.audit.detail.after')}</dt>
                        <dd className="m-0 type-body text-(--ink) [overflow-wrap:anywhere]">
                          {renderValue(row.after)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>
      ) : null}
    </Modal>
  );
};

export default AuditLogDetails;
