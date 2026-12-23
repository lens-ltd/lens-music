import { useState } from 'react';
import ChangePasswordForm from '@/components/auth/ChangePasswordForm';
import Button from '@/components/inputs/Button';
import SectionCard from '@/components/layout/SectionCard';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import AccountSections from './AccountSections';
import SettingsHeader from './SettingsHeader';
import SignedInDevices from './SignedInDevices';
import TwoStepSection from './TwoStepSection';

/** The signed-in user's password, two-step sign-in, and where they are signed in. */
const SecurityPage = () => {
  const { t } = useI18n();
  const [changing, setChanging] = useState(false);
  // A new password signs every other device out, so the list is read again.
  const [passwordVersion, setPasswordVersion] = useState(0);

  return (
    <UserLayout>
      <SettingsHeader />
      <div className="flex w-full flex-col gap-8">
        <SectionCard
          variant="open"
          title={t('security.password.title')}
          description={t('security.password.description')}
          action={!changing && <Button onClick={() => setChanging(true)}>{t('security.password.change')}</Button>}
          bodyClassName={changing ? undefined : 'hidden'}
        >
          {changing && (
            <ChangePasswordForm
              className="grid gap-4 sm:grid-cols-2 [&>:first-child]:sm:col-span-2 [&>footer]:sm:col-span-2"
              onChanged={() => {
                setChanging(false);
                setPasswordVersion((version) => version + 1);
              }}
              back={<Button onClick={() => setChanging(false)}>{t('common.cancel')}</Button>}
            />
          )}
        </SectionCard>
        <TwoStepSection />
        <SignedInDevices key={passwordVersion} />
        <AccountSections />
      </div>
    </UserLayout>
  );
};

export default SecurityPage;
