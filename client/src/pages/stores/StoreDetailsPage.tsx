import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import Combobox from '@/components/inputs/Combobox';
import { KeyValueList, KeyValuePair } from '@/components/inputs/KeyValuePair';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { connectionLabel } from '@/hooks/stores/columns.stores';
import { useI18n } from '@/i18n/i18n';
import { useSetStoreRouteMutation } from '@/state/api/apiMutationSlice';
import {
  useFetchDeliveryPartnersQuery,
  useFetchStoreRoutesQuery,
} from '@/state/api/apiQuerySlice';
import { apiErrorMessage } from '@/utils/api-error';

/** One store: what it is and which partner carries releases to it. */
const StoreDetailsPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const canRead = can(PERMISSIONS.READ_DELIVERY);
  const canManage = can(PERMISSIONS.MANAGE_PARTNERS);

  const options = { skip: !canRead, refetchOnMountOrArgChange: true } as const;
  const routes = useFetchStoreRoutesQuery(undefined, options);
  const partners = useFetchDeliveryPartnersQuery(undefined, options);
  const [setStoreRoute, { isLoading: isSaving }] = useSetStoreRouteMutation();

  const store = routes.data?.data.find((item) => item.storeId === id);
  const [partnerId, setPartnerId] = useState('');
  const routedPartnerId = store?.route?.partnerId ?? '';

  useEffect(() => {
    setPartnerId(routedPartnerId);
  }, [routedPartnerId]);

  if (!canRead) return <Navigate to="/dashboard" replace />;

  const storesCrumb = { label: t('nav.stores'), to: '/stores' };

  if (routes.isLoading) {
    return (
      <UserLayout breadcrumb={[storesCrumb]}>
        <PageHeader title="" isLoading />
      </UserLayout>
    );
  }

  if (routes.isError || !store) {
    return (
      <UserLayout breadcrumb={[storesCrumb, { label: t('pages.stores.details.fallbackTitle') }]}>
        <PageHeader title={t('pages.stores.details.fallbackTitle')} />
        <SectionCard>
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <p className="type-body text-(--muted)">
              {routes.isError
                ? apiErrorMessage(routes.error, t('pages.stores.details.loadError'))
                : t('pages.stores.details.notFound')}
            </p>
            <Button route="/stores">{t('pages.stores.details.back')}</Button>
          </div>
        </SectionCard>
      </UserLayout>
    );
  }

  const save = async () => {
    if (!partnerId) return;
    try {
      await setStoreRoute({ storeId: store.storeId, partnerId }).unwrap();
      toast.success(t('pages.stores.details.saved'));
      await routes.refetch();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('pages.stores.details.saveError')));
    }
  };

  // Only partners that are in use can carry a store.
  const partnerOptions = (partners.data?.data ?? [])
    .filter((partner) => partner.isActive || partner.id === routedPartnerId)
    .map((partner) => ({ label: partner.name, value: partner.id }));

  return (
    <UserLayout breadcrumb={[storesCrumb, { label: store.name }]}>
      <PageHeader
        title={store.name}
        description={t('pages.stores.details.description')}
        meta={<StatusBadge status={store.isActive ? 'ACTIVE' : 'INACTIVE'} />}
      />

      <div className="flex w-full max-w-[720px] flex-col gap-8">
        <SectionCard variant="open" title={t('pages.stores.details.overview')}>
          <KeyValueList>
            <KeyValuePair keyText="name" label={t('table.name')} valueText={store.name} />
            <KeyValuePair
              keyText="slug"
              label={t('pages.stores.details.identifier')}
              valueText={store.slug}
            />
            <KeyValuePair
              keyText="connection"
              label={t('table.connection')}
              valueText={connectionLabel(store.route, t)}
            />
            <KeyValuePair
              keyText="partnerStoreCode"
              label={t('pages.stores.details.partnerCode')}
              valueText={store.route?.partnerStoreCode ?? undefined}
            />
          </KeyValueList>
        </SectionCard>

        <SectionCard
          variant="open"
          title={t('pages.stores.details.route')}
          description={t('pages.stores.details.routeDescription')}
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="max-w-sm">
              <Combobox
                label={t('delivery.partner')}
                required
                options={partnerOptions}
                value={partnerId}
                onChange={(value) => setPartnerId(value)}
                placeholder={t('pages.stores.details.routePlaceholder')}
                readOnly={!canManage}
                isLoading={partners.isLoading}
              />
            </div>
            {canManage && (
              <div className="flex justify-start pt-2">
                <Button
                  submit
                  primary
                  isLoading={isSaving}
                  disabled={!partnerId || partnerId === routedPartnerId}
                >
                  {t('pages.stores.details.save')}
                </Button>
              </div>
            )}
          </form>
        </SectionCard>
      </div>
    </UserLayout>
  );
};

export default StoreDetailsPage;
