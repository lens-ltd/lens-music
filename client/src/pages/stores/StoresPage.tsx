import { useEffect, useMemo } from "react";
import { Navigate } from "react-router-dom";
import Table from "@/components/table/Table";
import { Heading } from "@/components/text/Headings";
import UserLayout from "@/containers/UserLayout";
import { PERMISSIONS } from "@/constants/permission.constants";
import { useStoreColumns } from "@/hooks/stores/columns.stores";
import { useFetchStores } from "@/hooks/stores/store.hooks";
import { useAppSelector } from "@/state/hooks";
import { Store } from "@/types/models/store.types";
import { useI18n } from '@/i18n/i18n';

const StoresPage = () => {
  const { t } = useI18n();
  const { user } = useAppSelector((state) => state.auth);
  const { fetchStores, data, isFetching } = useFetchStores();
  const { storeColumns } = useStoreColumns();

  const canAccessStores =
    user?.permissions?.includes(PERMISSIONS.UPDATE_STORE) ||
    user?.permissions?.includes(PERMISSIONS.READ_STORE);

  useEffect(() => {
    if (canAccessStores) {
      fetchStores({});
    }
  }, [fetchStores, canAccessStores]);

  const stores: Store[] = useMemo(() => data?.data ?? [], [data?.data]);

  if (!canAccessStores) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <UserLayout>
      <main className="w-full flex flex-col gap-4">
        <nav className="w-full flex items-center gap-3 justify-between">
          <div>
            <Heading>{t('nav.stores')}</Heading>
            <p className="type-meta mt-1">
              {t('pages.stores.description')}
            </p>
          </div>
        </nav>

        <Table
          data={stores}
          columns={storeColumns}
          isLoading={isFetching}
          showPagination={stores.length > 10}
          page={0}
          size={Math.max(stores.length, 10)}
          totalCount={stores.length}
          totalPages={1}
          noDataMessage={t('pages.stores.empty')}
        />
      </main>
    </UserLayout>
  );
};

export default StoresPage;
