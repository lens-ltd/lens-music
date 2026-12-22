import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/inputs/Button';
import UserLayout from '@/containers/UserLayout';

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const ListLyrics = () => {
  const { t } = useI18n();
  return (
    <UserLayout>
      <PageHeader
        title={t('nav.lyrics')}
        description={t('pages.lyrics.description')}
        action={
          <Button primary icon={LuPlus} route='create'>
            {t('pages.lyrics.add')}
          </Button>
        }
      />
      <div className="flex w-full flex-col gap-4">
      </div>
    </UserLayout>
  );
};

export default ListLyrics;
