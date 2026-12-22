import { useState } from 'react';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { KeyValueList, KeyValuePair } from '@/components/inputs/KeyValuePair';
import Select from '@/components/inputs/Select';
import TextArea from '@/components/inputs/TextArea';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const STATUSES = [
  'DRAFT',
  'VALIDATED',
  'REVIEW',
  'APPROVED',
  'DELIVERING',
  'DELIVERED',
  'LIVE',
  'TAKEDOWN_REQUESTED',
  'TAKENDOWN',
  'QUEUED',
  'PROCESSING',
  'NEEDS_ATTENTION',
  'FAILED',
  'NOT_VERIFIED',
  'PENDING',
  'NEEDS_INFO',
  'VERIFIED',
  'REJECTED',
  'ACTIVE',
  'INACTIVE',
];

const TYPE_SCALE = [
  ['type-page-title', 'Page title, one per page'],
  ['type-h3', 'Rare sub-page heading'],
  ['type-card-title', 'Panel and section title'],
  ['type-body', 'Text, table cells, buttons and inputs'],
  ['type-label', 'Field labels, table headers, pills'],
  ['type-meta', 'Descriptions, timestamps, help text'],
  ['type-metric', '1,284'],
];

/**
 * Every shared control in one place, for checking the design system by eye.
 * Development builds only (`/dev/components`).
 */
const ComponentsDemo = () => {
  const [checked, setChecked] = useState(true);
  const [on, setOn] = useState(true);
  const [modal, setModal] = useState(false);
  const [genre, setGenre] = useState('');

  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col gap-8 bg-(--paper) px-5 py-10">
      <header>
        <h1 className="type-page-title">Components</h1>
        <p className="type-meta">The shared controls, as section 8 of the December spec describes them.</p>
      </header>

      <SectionCard title="Type">
        <ul className="flex flex-col gap-3">
          {TYPE_SCALE.map(([utility, sample]) => (
            <li key={utility} className="flex items-baseline justify-between gap-4">
              <span className={utility}>{sample}</span>
              <code className="type-meta">{utility}</code>
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard title="Buttons" description="One primary per view.">
        <div className="flex flex-wrap items-center gap-3">
          <Button primary>Primary</Button>
          <Button>Secondary</Button>
          <Button styled={false}>Ghost</Button>
          <Button danger>Delete release</Button>
          <Button primary size="lg">Submit for review</Button>
          <Button size="sm">Small</Button>
          <Button primary disabled>Disabled</Button>
          <Button primary isLoading>Loading</Button>
        </div>
      </SectionCard>

      <SectionCard title="Fields" variant="open">
        <div className="grid max-w-[720px] gap-4 sm:grid-cols-2">
          <Input label="Release title" required placeholder="Daybreak" value="" onChange={() => undefined} />
          <Input label="Version" placeholder="Radio edit" value="" onChange={() => undefined} />
          <Input label="With an error" required value="x" onChange={() => undefined} errorMessage="Enter a title" />
          <Input label="Read only" readOnly value="LM-0001" onChange={() => undefined} />
          <Select
            label="Genre"
            required
            placeholder="Choose a genre"
            value={genre}
            onChange={setGenre}
            options={[
              { label: 'Afrobeats', value: 'afrobeats' },
              { label: 'Gospel', value: 'gospel' },
              { label: 'Hip-hop', value: 'hiphop' },
            ]}
          />
          <Input type="date" label="Release date" value="" onChange={() => undefined} />
          <div className="sm:col-span-2">
            <TextArea label="Description" placeholder="A few lines about this release" />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Checkbox and switch">
        <div className="flex flex-wrap items-center gap-6">
          <label className="inline-flex items-center gap-2 type-body">
            <Checkbox checked={checked} onCheckedChange={(value) => setChecked(value === true)} />
            I confirm I hold the rights
          </label>
          <label className="inline-flex items-center gap-2 type-body">
            <Switch checked={on} onCheckedChange={setOn} aria-label="Pre-order" />
            Pre-order
          </label>
        </div>
      </SectionCard>

      <SectionCard title="Status pills" description="Solid fill, white text, one or two words.">
        <ul className="flex flex-wrap gap-2">
          {STATUSES.map((status) => (
            <li key={status}>
              <StatusBadge status={status} />
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard title="Table">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Main artist</TableHead>
              <TableHead>Release date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[
              ['Daybreak', 'Imena', '29 Dec 2026', 'REVIEW'],
              ['The Greatest', 'Skid', '18 Dec 2026', 'LIVE'],
              ['Untitled', 'Imena', '—', 'DRAFT'],
            ].map(([title, artist, date, status]) => (
              <TableRow key={title}>
                <TableCell>{title}</TableCell>
                <TableCell>{artist}</TableCell>
                <TableCell>{date}</TableCell>
                <TableCell>
                  <StatusBadge status={status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SectionCard>

      <SectionCard title="Key facts">
        <KeyValueList className="lg:grid-cols-3">
          <KeyValuePair keyText="type" label="Type" valueText="Single" />
          <KeyValuePair keyText="releaseDate" label="Release date" valueText="29 Dec 2026" />
          <KeyValuePair keyText="label" label="Label" valueText={undefined} />
        </KeyValueList>
      </SectionCard>

      <SectionCard title="Modal" description="Small records are created in a 440px modal.">
        <Button onClick={() => setModal(true)}>Open modal</Button>
        <Modal isOpen={modal} onClose={() => setModal(false)} heading="Add a contributor">
          <form className="flex flex-col gap-4" onSubmit={(event) => event.preventDefault()}>
            <Input label="Name" required value="" onChange={() => undefined} />
            <Input label="Email" value="" onChange={() => undefined} />
            <div className="flex flex-col gap-2">
              <Button primary size="lg" className="w-full">Add contributor</Button>
              <Button styled={false} className="w-full" onClick={() => setModal(false)}>Cancel</Button>
            </div>
          </form>
        </Modal>
      </SectionCard>
    </main>
  );
};

export default ComponentsDemo;
