import { useI18n } from '@/i18n/i18n';
import Button from '@/components/inputs/Button';
import Combobox from '@/components/inputs/Combobox';
import Input from '@/components/inputs/Input';
import Modal from '@/components/modals/Modal';
import { useCreateRelease } from '@/hooks/releases/release.hooks';
import { setCreateReleaseModal } from '@/state/features/releaseSlice';
import { AppDispatch, RootState } from '@/state/store';
import { ReleaseType } from '@/types/models/release.types';
import { capitalizeString } from '@/utils/strings.helper';
import { useCallback, useEffect } from 'react';
import { Controller, FieldValues, useForm } from 'react-hook-form';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

const CreateRelase = () => {
  const { t } = useI18n();
  // STATE VARIABLES
  const dispatch: AppDispatch = useDispatch();
  const { createReleaseModal } = useSelector(
    (state: RootState) => state.release
  );

  // NAVIGATION
  const navigate = useNavigate();

  // REACT HOOK FORM
  const {
    control,
    formState: { errors },
    handleSubmit,
    reset,
  } = useForm();

  // CREATE RELEASE
  const { createRelease, isLoading, reset: createRelaseReset, data, isSuccess } = useCreateRelease();

  const closeModal = useCallback(() => {
    dispatch(setCreateReleaseModal(false));
    reset();
    createRelaseReset();
  }, [createRelaseReset, dispatch, reset]);

  // HANDLE FORM SUBMISSION
  const onSubmit = (data: FieldValues) => {
    createRelease({ title: data?.title, type: data?.type });
  };

  useEffect(() => {
    if (isSuccess) {
      createRelaseReset();
      if (data?.data?.id) {
        navigate(`/releases/${data?.data?.id}/wizard`);
      }
      closeModal();
    }
  }, [isSuccess, createRelaseReset, dispatch, closeModal, navigate, data]);

  return (
    <Modal
      isOpen={createReleaseModal}
      onClose={closeModal}
      heading={t('pages.releases.create')}
    >
      <form
        className="w-full flex flex-col gap-4"
        onSubmit={handleSubmit(onSubmit)}
      >
        <fieldset className="grid w-full gap-4">
          <Controller
            name="title"
            control={control}
            rules={{ required: t('pages.releases.new.titleRequired') }}
            render={({ field }) => {
              return (
                <Input
                  {...field}
                  placeholder={t('pages.releases.new.titlePlaceholder')}
                  label={t('table.title')}
                  required
                  errorMessage={errors?.title?.message}
                />
              );
            }}
          />
          <Controller
            name="type"
            control={control}
            rules={{ required: t('pages.releases.new.typeRequired') }}
            render={({ field }) => {
              return (
                <Combobox
                  {...field}
                  placeholder={t('pages.releases.new.typePlaceholder')}
                  label={t('table.type')}
                  required
                  options={Object.entries(ReleaseType).map(([key, value]) => ({
                    label: capitalizeString(key),
                    value: value,
                  }))}
                  errorMessage={errors?.type?.message}
                />
              );
            }}
          />
        </fieldset>
        <Button primary submit isLoading={isLoading} className="w-full">
          {t('pages.releases.new.continue')}
        </Button>
        <Button
          className="w-full"
          onClick={(event) => {
            event.preventDefault();
            closeModal();
          }}
        >
          {t('common.cancel')}
        </Button>
      </form>
    </Modal>
  );
};

export default CreateRelase;
