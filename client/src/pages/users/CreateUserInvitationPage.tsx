import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import TextArea from '@/components/inputs/TextArea';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import UserLayout from '@/containers/UserLayout';
import { useCreateUserInvitations } from '@/hooks/users/userInvitations.hooks';
import { useI18n } from '@/i18n/i18n';

const CreateUserInvitationPage = () => {
  const { t } = useI18n();
  const {
    singleEmail,
    setSingleEmail,
    bulkRaw,
    setBulkRaw,
    submitSingleInvite,
    submitBulkInvite,
    isSubmittingSingle,
    isSubmittingBulk,
  } = useCreateUserInvitations();

  return (
    <UserLayout
      breadcrumb={[
        { label: t('nav.users'), to: '/users' },
        { label: t('nav.invitations'), to: '/users/invitations' },
        { label: t('pages.invitations.new.title') },
      ]}
    >
      <PageHeader
        title={t('pages.invitations.new.title')}
        description={t('pages.invitations.new.description')}
      />
      <div className="flex w-full max-w-[720px] flex-col gap-8">
        <SectionCard variant="open" title={t('pages.invitations.new.single')}>
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submitSingleInvite();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('pages.invitations.new.email')}
                type="email"
                required
                placeholder={t('pages.invitations.new.emailPlaceholder')}
                value={singleEmail}
                onChange={(e) => setSingleEmail(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button route="/users/invitations">
                {t('pages.invitations.cancel')}
              </Button>
              <Button
                submit
                primary
                disabled={isSubmittingSingle}
                isLoading={isSubmittingSingle}
              >
                {t('pages.invitations.new.send')}
              </Button>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          variant="open"
          title={t('pages.invitations.new.bulk')}
          description={t('pages.invitations.new.bulkDescription')}
        >
          <div className="flex flex-col gap-4">
            <TextArea
              label={t('pages.invitations.new.emails')}
              required
              rows={8}
              placeholder={t('pages.invitations.new.emailsPlaceholder')}
              value={bulkRaw}
              onChange={(e) => setBulkRaw(e.target.value)}
            />
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => void submitBulkInvite()}
                disabled={isSubmittingBulk}
                isLoading={isSubmittingBulk}
              >
                {t('pages.invitations.new.sendBulk')}
              </Button>
            </div>
          </div>
        </SectionCard>
      </div>
    </UserLayout>
  );
};

export default CreateUserInvitationPage;
