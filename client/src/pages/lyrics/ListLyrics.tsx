import { Heading } from '@/components/text/Headings';
import Button from '@/components/inputs/Button';
import UserLayout from '@/containers/UserLayout';

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const ListLyrics = () => {
  const { t } = useI18n();
  return (
    <UserLayout>
      <main className="w-full flex flex-col gap-4">
        <nav className="w-full flex items-center gap-3 justify-between">
          <div>
            <Heading>{t('nav.lyrics')}</Heading>
            <p className="type-meta mt-1">
              {t('pages.lyrics.description')}
            </p>
          </div>
          <Button primary icon={LuPlus} route='create'>
            {t('pages.lyrics.add')}
          </Button>
        </nav>
      </main>
    </UserLayout>
  );
};

export default ListLyrics;
