import { useState } from 'react';
import Button from '@/components/inputs/Button';
import PageHeader from '@/components/layout/PageHeader';
import Table from '@/components/table/Table';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { useReportColumns } from '@/hooks/reports/columns.reports';
import { useI18n } from '@/i18n/i18n';
import { useFetchReportsQuery } from '@/state/api/apiQuerySlice';
import UploadReportModal from './UploadReportModal';

/** Sales reports from partners, newest first. */
const ReportsPage = () => {
  const { t } = useI18n();
  const can = useCan();
  const canImport = can(PERMISSIONS.IMPORT_REPORTS);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [isUploading, setIsUploading] = useState(false);
  const { reportColumns } = useReportColumns();
  const reports = useFetchReportsQuery({ page, size }, { refetchOnMountOrArgChange: true });

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.reports')}
        description={t('pages.reports.description')}
        action={
          canImport ? (
            <Button primary onClick={() => setIsUploading(true)}>
              {t('reports.upload.action')}
            </Button>
          ) : undefined
        }
      />
      <Table
        columns={reportColumns}
        data={reports.data?.data.rows ?? []}
        page={page}
        size={size}
        totalCount={reports.data?.data.totalCount ?? 0}
        totalPages={reports.data?.data.totalPages ?? 1}
        setPage={(next) => {
          setPage(next);
          return { type: 'reports/page' };
        }}
        setSize={(next) => {
          setSize(next);
          setPage(0);
          return { type: 'reports/size' };
        }}
        isLoading={reports.isFetching}
        noDataMessage={t('pages.reports.empty')}
      />
      <UploadReportModal isOpen={isUploading} onClose={() => setIsUploading(false)} />
    </UserLayout>
  );
};

export default ReportsPage;
