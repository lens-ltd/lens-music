import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import Button from "@/components/inputs/Button";
import Combobox from "@/components/inputs/Combobox";
import Input from "@/components/inputs/Input";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import PageHeader from "@/components/layout/PageHeader";
import SectionCard from "@/components/layout/SectionCard";
import UserLayout from "@/containers/UserLayout";
import { PERMISSIONS } from "@/constants/permission.constants";
import { useGetStore, useUpdateStore } from "@/hooks/stores/store.hooks";
import { useI18n } from "@/i18n/i18n";
import { useAppSelector } from "@/state/hooks";
import {
  StoreDeliveryProtocol,
  UpdateStorePayload,
} from "@/types/models/store.types";
import { formatDate } from "@/utils/strings.helper";

const deliveryProtocolOptions = Object.values(StoreDeliveryProtocol).map(
  (value) => ({
    label: value,
    value,
  }),
);

const StoreDetailsPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const { user } = useAppSelector((state) => state.auth);

  const canRead =
    user?.permissions?.includes(PERMISSIONS.READ_STORE) ||
    user?.permissions?.includes(PERMISSIONS.UPDATE_STORE);
  const canUpdate = user?.permissions?.includes(PERMISSIONS.UPDATE_STORE);

  const {
    getStore,
    data: store,
    isFetching,
    isError,
    error,
    isSuccess,
    isUninitialized,
  } = useGetStore();
  const { updateStore, isLoading: isSaving } = useUpdateStore();

  const [formState, setFormState] = useState<UpdateStorePayload>({
    ddexPartyId: "",
    deliveryProtocol: undefined,
    deliveryEndpoint: "",
  });

  useEffect(() => {
    if (id && canRead) {
      void getStore({ id });
    }
  }, [getStore, id, canRead]);

  useEffect(() => {
    if (store) {
      setFormState({
        ddexPartyId: store.ddexPartyId || "",
        deliveryProtocol: store.deliveryProtocol,
        deliveryEndpoint: store.deliveryEndpoint || "",
      });
    }
  }, [store]);

  if (!canRead) {
    return <Navigate to="/dashboard" replace />;
  }

  const storesCrumb = { label: t("nav.stores"), to: "/stores" };

  if (isUninitialized || isFetching) {
    return (
      <UserLayout breadcrumb={[storesCrumb]}>
        <PageHeader title="" isLoading />
      </UserLayout>
    );
  }

  const isMissing = isSuccess && (!store || store.id !== id);

  if (isError || isMissing) {
    const message = isError
      ? (error as { data?: { message?: string } })?.data?.message ||
        t("pages.stores.details.loadError")
      : t("pages.stores.details.notFound");
    return (
      <UserLayout
        breadcrumb={[storesCrumb, { label: t("pages.stores.details.fallbackTitle") }]}
      >
        <PageHeader title={t("pages.stores.details.fallbackTitle")} />
        <SectionCard>
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <p className="type-body text-(--muted)">{message}</p>
            <Button route="/stores">{t("pages.stores.details.back")}</Button>
          </div>
        </SectionCard>
      </UserLayout>
    );
  }

  const handleSave = async () => {
    if (!id || !canUpdate) return;

    try {
      await updateStore({
        id,
        body: {
          ddexPartyId: formState.ddexPartyId?.trim() || undefined,
          deliveryProtocol: formState.deliveryProtocol || undefined,
          deliveryEndpoint: formState.deliveryEndpoint?.trim() || undefined,
        },
      }).unwrap();
      toast.success(t("pages.stores.details.saved"));
      await getStore({ id });
    } catch (err) {
      const message =
        (err as { data?: { message?: string } })?.data?.message ||
        t("pages.stores.details.saveError");
      toast.error(message);
    }
  };

  const storeName = store?.name || t("pages.stores.details.fallbackTitle");

  return (
    <UserLayout breadcrumb={[storesCrumb, { label: storeName }]}>
      <PageHeader
        title={storeName}
        description={t("pages.stores.details.description")}
        meta={<StatusBadge status={store?.isActive ? "ACTIVE" : "INACTIVE"} />}
      />

      <div className="flex w-full max-w-[720px] flex-col gap-8">
        <SectionCard variant="open" title={t("pages.stores.details.overview")}>
          <KeyValueList>
            <KeyValuePair
              keyText="name"
              label={t("table.name")}
              valueText={store?.name}
            />
            <KeyValuePair
              keyText="connection"
              label={t("table.connection")}
              valueText={
                store?.ddexPartyId?.trim()
                  ? t("stores.connected")
                  : t("stores.notConnected")
              }
            />
            <KeyValuePair
              keyText="slug"
              label={t("pages.stores.details.identifier")}
              valueText={store?.slug}
            />
            <KeyValuePair
              keyText="sortOrder"
              label={t("pages.stores.details.sortOrder")}
              valueText={store?.sortOrder}
            />
            <KeyValuePair
              keyText="lastUpdated"
              label={t("table.lastUpdated")}
              valueText={
                store?.updatedAt
                  ? formatDate(store.updatedAt, "D MMM YYYY, HH:mm")
                  : undefined
              }
            />
          </KeyValueList>
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.stores.details.delivery")}
          description={t("pages.stores.details.deliveryDescription")}
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSave();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("pages.stores.details.partyId")}
                value={formState.ddexPartyId || ""}
                readOnly={!canUpdate}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    ddexPartyId: event.target.value,
                  }))
                }
                placeholder={t("pages.stores.details.partyIdPlaceholder")}
              />
              <Combobox
                label={t("pages.stores.details.protocol")}
                options={deliveryProtocolOptions}
                value={formState.deliveryProtocol || ""}
                onChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    deliveryProtocol: (value ||
                      undefined) as StoreDeliveryProtocol | undefined,
                  }))
                }
                placeholder={t("pages.stores.details.protocolPlaceholder")}
                readOnly={!canUpdate}
              />
            </div>
            <Input
              label={t("pages.stores.details.endpoint")}
              value={formState.deliveryEndpoint || ""}
              readOnly={!canUpdate}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  deliveryEndpoint: event.target.value,
                }))
              }
              placeholder={t("pages.stores.details.endpointPlaceholder")}
            />
            {canUpdate ? (
              <div className="flex justify-end pt-2">
                <Button submit primary size="lg" isLoading={isSaving}>
                  {t("pages.stores.details.save")}
                </Button>
              </div>
            ) : null}
          </form>
        </SectionCard>
      </div>
    </UserLayout>
  );
};

export default StoreDetailsPage;
