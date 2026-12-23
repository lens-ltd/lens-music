import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import Button from '@/components/inputs/Button';
import UserLayout from '@/containers/UserLayout';

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const ListLyrics = () => {
  const { t } = useI18n();
  const can = useCan();
  return (
    <UserLayout>
      <PageHeader
        title={t('nav.lyrics')}
        description={t('pages.lyrics.description')}
        action={
          can(PERMISSIONS.CREATE_LYRICS) ? (
            <Button primary icon={LuPlus} route='create'>
              {t('pages.lyrics.add')}
            </Button>
          ) : undefined
        }
      />
      <SectionCard>
        <div className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="max-w-[52ch] type-body text-(--muted)">
            {t('pages.lyrics.empty')}
          </p>
          <Button route="/releases">{t('pages.lyrics.emptyAction')}</Button>
        </div>
      </SectionCard>
    </UserLayout>
  );
};

export default ListLyrics;
