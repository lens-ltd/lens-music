import { useState } from 'react';
import { LuDownload } from 'react-icons/lu';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import { KeyValueList, KeyValuePair } from '@/components/inputs/KeyValuePair';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import Table from '@/components/table/Table';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { formatBytes } from '@/hooks/delivery/delivery.helpers';
import { formatPeriod, useUnmatchedColumns } from '@/hooks/reports/columns.reports';
import { useI18n } from '@/i18n/i18n';
import { useRunReportMutation } from '@/state/api/apiMutationSlice';
import { useFetchUnmatchedLinesQuery, useGetReportQuery } from '@/state/api/apiQuerySlice';
import { apiErrorMessage } from '@/utils/api-error';
import { downloadFile } from '@/utils/download.helper';
import { formatMinor } from '@/utils/money';
import { formatDate, formatNumbers } from '@/utils/strings.helper';
import ReportAccounts from './ReportAccounts';

/** One sales report: what it adds up to, what is wrong with it, and what has no release. */
const ReportDetailsPage = () => {
  const { t, language } = useI18n();
  const { id = '' } = useParams<{ id: string }>();
  const canImport = useCan()(PERMISSIONS.IMPORT_REPORTS);
  const [isWaiting, setIsWaiting] = useState(true);
  const { data, isLoading, error, refetch } = useGetReportQuery(id, {
    refetchOnMountOrArgChange: true,
    // While the job reads the file.
    pollingInterval: isWaiting ? 3000 : 0,
  });
  const report = data?.data;
  const isBusy = report?.status === 'WAITING' || report?.status === 'IMPORTING';
  if (report && isBusy !== isWaiting) setIsWaiting(isBusy);
  const unmatchedCount = report ? report.lineCount - report.matchedCount : 0;

  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const unmatched = useFetchUnmatchedLinesQuery(
    { id, page, size },
    { skip: unmatchedCount === 0, refetchOnMountOrArgChange: true },
  );
  const { unmatchedColumns } = useUnmatchedColumns();
  const [runReport, running] = useRunReportMutation();
  const [isExporting, setIsExporting] = useState(false);

  const crumb = { label: t('nav.reports'), to: '/reports' };
  if (isLoading || !report) {
    return (
      <UserLayout breadcrumb={[crumb]}>
        <PageHeader title={isLoading ? '' : t('pages.reports.fallbackTitle')} isLoading={isLoading} />
        {!isLoading && (
          <SectionCard>
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <p className="type-body text-(--muted)">
                {apiErrorMessage(error, t('pages.reports.notFound'))}
              </p>
              <Button route="/reports">{t('pages.reports.back')}</Button>
            </div>
          </SectionCard>
        )}
      </UserLayout>
    );
  }

  const run = async () => {
    const before = report.matchedCount;
    try {
      const { data: after } = await runReport(id).unwrap();
      await refetch();
      if (unmatchedCount) void unmatched.refetch();
      if (report.status === 'IMPORTED') {
        toast.success(t('reports.run.matched', { count: after.matchedCount - before }));
      }
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('reports.run.error')));
    }
  };

  const exportLines = async () => {
    setIsExporting(true);
    try {
      await downloadFile(`/reports/${id}/unmatched.csv`, `${report.name}-unmatched.csv`);
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('reports.export.error')));
    } finally {
      setIsExporting(false);
    }
  };

  const canRun = canImport && (report.status === 'FAILED' || (report.status === 'IMPORTED' && unmatchedCount > 0));

  return (
    <UserLayout breadcrumb={[crumb, { label: report.name }]}>
      <PageHeader
        title={report.name}
        meta={<StatusBadge status={report.status} />}
        description={isBusy ? t('pages.reports.reading') : undefined}
        action={
          canRun ? (
            <Button isLoading={running.isLoading} onClick={() => void run()}>
              {t(report.status === 'FAILED' ? 'reports.run.again' : 'reports.run.match')}
            </Button>
          ) : undefined
        }
      />
      <div className="flex w-full flex-col gap-8">
        {report.issues.length > 0 && (
          <SectionCard
            title={t(report.status === 'FAILED' ? 'reports.issues.failed' : 'reports.issues.check')}
            description={t(
              report.status === 'FAILED' ? 'reports.issues.failed.hint' : 'reports.issues.check.hint',
            )}
          >
            <ul className="flex flex-col">
              {report.issues.map(({ row, message }, index) => (
                <li
                  key={index}
                  className="flex gap-4 border-b border-(--line-soft) py-2 type-body text-(--ink) last:border-b-0"
                >
                  {row !== undefined && (
                    <span className="w-24 shrink-0 text-(--muted)">
                      {t('reports.issues.line', { row: formatNumbers(row, language) })}
                    </span>
                  )}
                  <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}

        <SectionCard title={t('reports.summary')}>
          <KeyValueList>
            <KeyValuePair keyText="partner" label={t('delivery.partner')} valueText={<>{report.partner?.name}</>} />
            <KeyValuePair keyText="period" label={t('reports.period')} valueText={<>{formatPeriod(report)}</>} />
            {report.status === 'IMPORTED' && (
              <KeyValuePair
                keyText="matched"
                label={t('reports.matched')}
                valueText={<>{t('reports.matchedOf', {
                  matched: formatNumbers(report.matchedCount, language),
                  total: formatNumbers(report.lineCount, language),
                })}</>}
              />
            )}
            {report.totals.map(({ currency, units, netMinor, matchedNetMinor }) => (
              <KeyValuePair
                key={currency}
                keyText={currency}
                label={t('reports.netIn', { currency })}
                valueText={<>{t('reports.netValue', {
                  net: formatMinor(netMinor, currency, language),
                  matched: formatMinor(matchedNetMinor, currency, language),
                  units: formatNumbers(units, language),
                })}</>}
              />
            ))}
            <KeyValuePair
              keyText="uploaded"
              label={t('reports.uploaded')}
              valueText={<>{`${formatDate(report.createdAt, 'D MMM YYYY, HH:mm')} (${formatBytes(report.sizeBytes)})`}</>}
            />
          </KeyValueList>
        </SectionCard>

        {report.status === 'IMPORTED' && <ReportAccounts report={report} onChange={refetch} />}

        {report.status === 'IMPORTED' && (
          <SectionCard
            variant="open"
            title={t('reports.unmatched')}
            description={t(unmatchedCount ? 'reports.unmatched.hint' : 'reports.unmatched.none')}
            action={
              unmatchedCount > 0 ? (
                <Button icon={LuDownload} isLoading={isExporting} onClick={() => void exportLines()}>
                  {t('reports.export.action')}
                </Button>
              ) : undefined
            }
          >
            {unmatchedCount > 0 && (
              <Table
                columns={unmatchedColumns}
                data={unmatched.data?.data.rows ?? []}
                page={page}
                size={size}
                totalCount={unmatched.data?.data.totalCount ?? 0}
                totalPages={unmatched.data?.data.totalPages ?? 1}
                setPage={(next) => {
                  setPage(next);
                  return { type: 'report/page' };
                }}
                setSize={(next) => {
                  setSize(next);
                  setPage(0);
                  return { type: 'report/size' };
                }}
                isLoading={unmatched.isFetching}
                noDataMessage={t('reports.unmatched.none')}
              />
            )}
          </SectionCard>
        )}
      </div>
    </UserLayout>
  );
};

export default ReportDetailsPage;
