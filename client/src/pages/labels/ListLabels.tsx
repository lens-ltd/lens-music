import { ActionRow } from '@/components/layout/PageFooter';
import PageHeader from '@/components/layout/PageHeader';
import Combobox from '@/components/inputs/Combobox';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import Modal from '@/components/modals/Modal';
import SearchField from '@/components/table/SearchField';
import Table from '@/components/table/Table';
import { COUNTRIES_LIST } from '@/constants/countries.constants';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import {
  useCreateLabelMutation,
  useUpdateLabelMutation,
} from '@/state/api/apiMutationSlice';
import { useLazyFetchLabelsQuery } from '@/state/api/apiQuerySlice';
import {
  setLabelPage,
  setLabelSize,
  setLabelsList,
  setLabelTotalCount,
  setLabelTotalPages,
} from '@/state/features/labelSlice';
import { AppDispatch, RootState } from '@/state/store';
import { Label } from '@/types/models/label.types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ErrorResponse, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { LuPlus } from 'react-icons/lu';
import { useCan } from '@/hooks/auth/useCan';
import { useLabelColumns } from '@/hooks/labels/columns.labels';
import { useI18n } from '@/i18n/i18n';

type LabelFormState = {
  name: string;
  email: string;
  description: string;
  country: string;
  ddexPartyId: string;
  catalogPattern: string;
  catalogNextNumber: string;
};

const EMPTY_FORM: LabelFormState = {
  name: '',
  email: '',
  description: '',
  country: '',
  ddexPartyId: '',
  catalogPattern: '',
  catalogNextNumber: '1',
};

/** The number the next release gets, or none while the pattern cannot be used. */
const nextCatalogNumber = ({ catalogPattern, catalogNextNumber }: LabelFormState) => {
  const pattern = catalogPattern.trim().toUpperCase();
  if (!/^[A-Z0-9./ -]*#{2,6}[A-Z0-9./ -]*$/.test(pattern) || !(Number(catalogNextNumber) >= 1)) return undefined;
  return pattern
    .replace(/#+/, (places) => catalogNextNumber.padStart(places.length, '0'))
    .replace('YYYY', String(new Date().getFullYear()));
};

const ListLabels = () => {
  const { t } = useI18n();
  const can = useCan();
  // The delivery identifier is an operations field; everyone else keeps the saved value.
  const canEditDeliveryId = can(PERMISSIONS.MANAGE_ALL_RELEASES);
  // STATE VARIABLES
  const dispatch: AppDispatch = useDispatch();
  const { labelsList, page, size, totalCount, totalPages } = useSelector(
    (state: RootState) => state.label
  );
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [editingLabel, setEditingLabel] = useState<Label | null>(null);
  const [formState, setFormState] = useState<LabelFormState>(EMPTY_FORM);

  // INITIALIZE FETCH LABELS QUERY
  const [
    fetchLabels,
    {
      data: labelsData,
      error: labelsError,
      isFetching: labelsIsFetching,
      isSuccess: labelsIsSuccess,
      isError: labelsIsError,
    },
  ] = useLazyFetchLabelsQuery();
  const [createLabel, { isLoading: isCreatingLabel }] = useCreateLabelMutation();
  const [updateLabel, { isLoading: isUpdatingLabel }] = useUpdateLabelMutation();

  // The search is in the address, so the palette can open a label here.
  const [searchParams, setSearchParams] = useSearchParams();
  const searchKey = searchParams.get('search') ?? '';
  const search = useCallback(
    (value: string) => {
      setSearchParams(value ? { search: value } : {}, { replace: true });
      dispatch(setLabelPage(0));
    },
    [dispatch, setSearchParams],
  );

  // FETCH LABELS
  useEffect(() => {
    fetchLabels({ size, page, searchKey: searchKey || undefined });
  }, [fetchLabels, page, searchKey, size]);

  // HANDLE FETCH LABELS RESPONSE
  useEffect(() => {
    if (labelsIsError) {
      const errorResponse =
        (labelsError as ErrorResponse)?.data?.message ||
        t('pages.labels.loadError');
      toast.error(errorResponse);
    }
    if (labelsIsSuccess) {
      dispatch(setLabelsList(labelsData?.data?.rows));
      dispatch(setLabelTotalCount(labelsData?.data?.totalCount));
      dispatch(setLabelTotalPages(labelsData?.data?.totalPages));
    }
  }, [labelsIsError, labelsIsSuccess, labelsError, labelsData, dispatch, t]);

  const countryOptions = useMemo(
    () =>
      COUNTRIES_LIST.map((country) => ({
        label: country.name,
        value: country.code,
      })),
    [],
  );

  const openCreateModal = () => {
    setEditingLabel(null);
    setFormState(EMPTY_FORM);
    setIsLabelModalOpen(true);
  };

  const openEditModal = useCallback((label: Label) => {
    setEditingLabel(label);
    setFormState({
      name: label.name || '',
      email: label.email || '',
      description: label.description || '',
      country: label.country || '',
      ddexPartyId: label.ddexPartyId || '',
      catalogPattern: label.catalogPattern || '',
      catalogNextNumber: String(label.catalogNextNumber ?? 1),
    });
    setIsLabelModalOpen(true);
  }, []);

  const closeModal = () => {
    setEditingLabel(null);
    setFormState(EMPTY_FORM);
    setIsLabelModalOpen(false);
  };

  const refreshLabels = async () => {
    await fetchLabels({ size, page, searchKey: searchKey || undefined });
  };

  const handleSaveLabel = async () => {
    if (!formState.name.trim()) {
      toast.error(t('pages.labels.nameRequired'));
      return;
    }
    if (formState.catalogPattern.trim() && !nextCatalogNumber(formState)) {
      toast.error(t('pages.labels.catalogInvalid'));
      return;
    }

    const body = {
      name: formState.name.trim(),
      email: formState.email.trim() || undefined,
      description: formState.description.trim() || undefined,
      country: formState.country || undefined,
      ddexPartyId: formState.ddexPartyId.trim() || undefined,
      catalogPattern: formState.catalogPattern.trim(),
      catalogNextNumber: Number(formState.catalogNextNumber) || undefined,
    };

    try {
      if (editingLabel?.id) {
        await updateLabel({
          id: editingLabel.id,
          body,
        }).unwrap();
        toast.success(t('pages.labels.updated'));
      } else {
        await createLabel(body).unwrap();
        toast.success(t('pages.labels.created'));
      }

      await refreshLabels();
      closeModal();
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ||
        t('pages.labels.saveError');
      toast.error(message);
    }
  };

  const { labelColumns } = useLabelColumns({ onEdit: openEditModal });

  const nextNumber = nextCatalogNumber(formState);

  const setField =
    (field: keyof LabelFormState) =>
    (event: { target: { value: string } }) =>
      setFormState((current) => ({ ...current, [field]: event.target.value }));

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.labels')}
        description={t('pages.labels.description')}
        action={
          can(PERMISSIONS.MANAGE_LABEL) ? (
            <Button primary icon={LuPlus} onClick={openCreateModal}>
              {t('pages.labels.create')}
            </Button>
          ) : undefined
        }
      />
      <div className="flex w-full flex-col gap-4">
        <SearchField value={searchKey} onChange={search} label={t('pages.labels.search')} />
        <Table
          columns={labelColumns}
          data={labelsList}
          isLoading={labelsIsFetching}
          page={page}
          size={size}
          totalCount={totalCount}
          totalPages={totalPages}
          setPage={setLabelPage}
          setSize={setLabelSize}
          noDataMessage={t(searchKey ? 'table.noMatch' : 'pages.labels.empty')}
        />
      </div>

      <Modal
        isOpen={isLabelModalOpen}
        onClose={closeModal}
        heading={
          editingLabel
            ? t('pages.labels.editTitle', { name: editingLabel.name })
            : t('pages.labels.create')
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSaveLabel();
          }}
        >
          <Input
            label={t('pages.labels.name')}
            value={formState.name}
            onChange={setField('name')}
            required
            placeholder={t('pages.labels.namePlaceholder')}
          />
          <Input
            label={t('table.email')}
            type="email"
            value={formState.email}
            onChange={setField('email')}
            placeholder={t('pages.labels.emailPlaceholder')}
          />
          <Combobox
            label={t('pages.labels.country')}
            options={countryOptions}
            value={formState.country}
            onChange={(value) =>
              setFormState((current) => ({
                ...current,
                country: value,
              }))
            }
            placeholder={t('pages.labels.countryPlaceholder')}
          />
          <Input
            label={t('table.description')}
            value={formState.description}
            onChange={setField('description')}
            placeholder={t('pages.labels.descriptionPlaceholder')}
          />
          <div>
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Input
                label={t('pages.labels.catalogPattern')}
                value={formState.catalogPattern}
                onChange={setField('catalogPattern')}
                placeholder="KGL-YYYY-###"
              />
              <Input
                label={t('pages.labels.catalogNext')}
                required
                value={formState.catalogNextNumber}
                onChange={(event) =>
                  setField('catalogNextNumber')({
                    target: { value: event.target.value.replace(/\D/g, '').slice(0, 6) },
                  })
                }
              />
            </div>
            <p className="mt-2 type-meta" aria-live="polite">
              {nextNumber
                ? t('pages.labels.catalogPreview', { number: nextNumber })
                : t('pages.labels.catalogHint')}
            </p>
          </div>
          {canEditDeliveryId ? (
            <Input
              label={t('pages.labels.partyId')}
              value={formState.ddexPartyId}
              onChange={setField('ddexPartyId')}
            />
          ) : null}

          <ActionRow className="pt-2">
            <Button type="button" onClick={closeModal}>
              {t('pages.labels.cancel')}
            </Button>
            <Button
              submit
              primary
              isLoading={isCreatingLabel || isUpdatingLabel}
            >
              {editingLabel ? t('pages.labels.save') : t('pages.labels.create')}
            </Button>
          </ActionRow>
        </form>
      </Modal>
    </UserLayout>
  );
};

export default ListLabels;
