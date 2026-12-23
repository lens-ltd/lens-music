import PageHeader from '@/components/layout/PageHeader';
import Combobox from '@/components/inputs/Combobox';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import Modal from '@/components/modals/Modal';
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
import { ErrorResponse } from 'react-router-dom';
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
};

const EMPTY_FORM: LabelFormState = {
  name: '',
  email: '',
  description: '',
  country: '',
  ddexPartyId: '',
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

  // FETCH LABELS
  useEffect(() => {
    fetchLabels({ size, page });
  }, [fetchLabels, page, size]);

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
    });
    setIsLabelModalOpen(true);
  }, []);

  const closeModal = () => {
    setEditingLabel(null);
    setFormState(EMPTY_FORM);
    setIsLabelModalOpen(false);
  };

  const refreshLabels = async () => {
    await fetchLabels({ size, page });
  };

  const handleSaveLabel = async () => {
    if (!formState.name.trim()) {
      toast.error(t('pages.labels.nameRequired'));
      return;
    }

    const body = {
      name: formState.name.trim(),
      email: formState.email.trim() || undefined,
      description: formState.description.trim() || undefined,
      country: formState.country || undefined,
      ddexPartyId: formState.ddexPartyId.trim() || undefined,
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
          noDataMessage={t('pages.labels.empty')}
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
          {canEditDeliveryId ? (
            <Input
              label={t('pages.labels.partyId')}
              value={formState.ddexPartyId}
              onChange={setField('ddexPartyId')}
            />
          ) : null}

          <footer className="flex flex-col gap-2 pt-2">
            <Button
              submit
              primary
              size="lg"
              className="w-full"
              isLoading={isCreatingLabel || isUpdatingLabel}
            >
              {editingLabel ? t('pages.labels.save') : t('pages.labels.create')}
            </Button>
            <Button type="button" className="w-full" onClick={closeModal}>
              {t('pages.labels.cancel')}
            </Button>
          </footer>
        </form>
      </Modal>
    </UserLayout>
  );
};

export default ListLabels;
