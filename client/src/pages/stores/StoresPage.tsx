import { useCallback, useState } from 'react';
import { Navigate } from 'react-router-dom';
import Button from '@/components/inputs/Button';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import Table from '@/components/table/Table';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { usePartnerColumns, useStoreColumns } from '@/hooks/stores/columns.stores';
import { useI18n } from '@/i18n/i18n';
import {
  useFetchDeliveryPartnersQuery,
  useFetchStoreRoutesQuery,
} from '@/state/api/apiQuerySlice';
import { DeliveryPartner } from '@/types/models/delivery.types';
import CreatePartnerModal from './CreatePartnerModal';
import EditPartnerModal from './EditPartnerModal';

/**
 * Operations' view of where music goes: each store with the partner that
 * carries it, and each partner with its mode and last delivery.
 */
const StoresPage = () => {
  const { t } = useI18n();
  const can = useCan();
  const canRead = can(PERMISSIONS.READ_DELIVERY);
  const canManage = can(PERMISSIONS.MANAGE_PARTNERS);
  const [editing, setEditing] = useState<DeliveryPartner | null>(null);

  const [isCreating, setIsCreating] = useState(false);

  const options = { skip: !canRead, refetchOnMountOrArgChange: true } as const;
  const routes = useFetchStoreRoutesQuery(undefined, options);
  const partners = useFetchDeliveryPartnersQuery(undefined, options);

  const { storeColumns } = useStoreColumns();
  const edit = useCallback((partner: DeliveryPartner) => setEditing(partner), []);
  const { partnerColumns } = usePartnerColumns(canManage ? edit : undefined);

  if (!canRead) return <Navigate to="/dashboard" replace />;

  const stores = routes.data?.data ?? [];
  const partnerRows = partners.data?.data ?? [];

  return (
    <UserLayout>
      <PageHeader title={t('nav.stores')} description={t('pages.stores.description')} />
      <div className="flex w-full flex-col gap-8">
        <SectionCard
          variant="open"
          title={t('pages.stores.stores')}
          description={t('pages.stores.stores.description')}
        >
          <Table
            data={stores}
            columns={storeColumns}
            isLoading={routes.isFetching}
            showPagination={false}
            page={0}
            size={Math.max(stores.length, 10)}
            totalCount={stores.length}
            totalPages={1}
            noDataMessage={t('pages.stores.empty')}
          />
        </SectionCard>
        <SectionCard
          variant="open"
          title={t('pages.stores.partners')}
          description={t('pages.stores.partners.description')}
          action={
            canManage ? (
              <Button onClick={() => setIsCreating(true)}>{t('partners.create')}</Button>
            ) : undefined
          }
        >
          <Table
            data={partnerRows}
            columns={partnerColumns}
            isLoading={partners.isFetching}
            showPagination={false}
            page={0}
            size={Math.max(partnerRows.length, 10)}
            totalCount={partnerRows.length}
            totalPages={1}
            noDataMessage={t('pages.stores.partners.empty')}
          />
        </SectionCard>
      </div>
      <CreatePartnerModal
        isOpen={isCreating}
        onClose={() => setIsCreating(false)}
        onDone={() => void partners.refetch()}
      />
      <EditPartnerModal
        partner={editing}
        onClose={() => setEditing(null)}
        onDone={() => {
          void partners.refetch();
          void routes.refetch();
        }}
      />
    </UserLayout>
  );
};

export default StoresPage;
