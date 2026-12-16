import { useState } from 'react';
import { dayFromIso } from '../domain/calendar';
import { useI18n } from '../i18n/I18n';
import type { Campaign } from '../sample/content';
import { LAST_DATE, SAMPLE_YEAR } from '../sample/content';
import { lastDay } from '../sample/orders';
import { useCopy } from './copy';
import { type NewItem, withItem, withoutItem } from './edit';
import { EditSheet } from './EditSheet';
import { CheckField, FieldGroup, TextField } from './Field';
import { ItemTable } from './ItemTable';
import { toNumber } from './numbers';
import { Panel } from './Panel';
import { Question } from './Question';
import type { SectionProps } from './sections';
import type { Desk } from './useDesk';

export function Campaigns({ desk, onChange }: SectionProps) {
  const copy = useCopy();
  const { fmt } = useI18n();
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const [removing, setRemoving] = useState<Campaign | null>(null);
  const campaigns = [...desk.content.campaigns].sort((a, b) => a.from.localeCompare(b.from));
  const end = lastDay(desk.content);
  const day = (iso: string): number => dayFromIso(iso) ?? 0;

  return (
    <Panel title={copy.campaigns.title} intro={copy.campaigns.intro} add={copy.campaigns.add} onAdd={() => setEditing('new')}>
      {campaigns.length === 0 ? (
        <p className="quiet">{copy.campaigns.none}</p>
      ) : (
        <ItemTable
          label={copy.campaigns.title}
          items={campaigns}
          nameHead={copy.campaigns.columns.code}
          name={({ code }) => <bdi>{code}</bdi>}
          note={({ hidden, from }) => (hidden ? copy.list.hidden : day(from) > end ? copy.campaigns.outside : null)}
          muted={({ hidden }) => hidden}
          columns={[
            { head: copy.campaigns.columns.dates, cell: ({ from, to }) => fmt.range({ from: day(from), to: day(to) }) },
            { head: copy.campaigns.columns.off, cell: ({ offPercent }) => fmt.percent(offPercent / 100, 1) },
            { head: copy.campaigns.columns.use, cell: ({ usePercent }) => fmt.percent(usePercent / 100, 1) },
            { head: copy.campaigns.columns.busier, cell: ({ busierPercent }) => fmt.percent(busierPercent / 100, 1) },
          ]}
          onOpen={setEditing}
          actions={(campaign) => [
            {
              icon: campaign.hidden ? 'hidden' : 'shown',
              label: campaign.hidden ? copy.list.show(campaign.code) : copy.list.hide(campaign.code),
              run: () => onChange((content) => withItem(content, 'campaigns', { ...campaign, hidden: !campaign.hidden })),
            },
            { icon: 'edit', label: copy.list.edit(campaign.code), run: () => setEditing(campaign) },
            { icon: 'trash', label: copy.list.remove(campaign.code), run: () => setRemoving(campaign) },
          ]}
        />
      )}
      {editing && <CampaignSheet desk={desk} campaign={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {removing && (
        <Question
          title={copy.campaigns.removeTitle(removing.code)}
          desk={desk}
          confirm={copy.form.remove}
          onConfirm={() => desk.save((content) => withoutItem(content, 'campaigns', removing.id))}
          onClose={() => setRemoving(null)}
        >
          {copy.campaigns.removeBody}
        </Question>
      )}
    </Panel>
  );
}

type CampaignDraft = Record<'code' | 'from' | 'to' | 'offPercent' | 'usePercent' | 'busierPercent', string> & { hidden: boolean };
const NEW_CAMPAIGN: CampaignDraft = { code: '', from: '', to: '', offPercent: '10', usePercent: '50', busierPercent: '10', hidden: false };

const toDraft = ({ code, from, to, offPercent, usePercent, busierPercent, hidden }: Campaign): CampaignDraft => ({
  code,
  from,
  to,
  offPercent: String(offPercent),
  usePercent: String(usePercent),
  busierPercent: String(busierPercent),
  hidden,
});

const toCampaign = (draft: CampaignDraft): NewItem<'campaigns'> => ({
  ...draft,
  code: draft.code.trim(),
  offPercent: toNumber(draft.offPercent),
  usePercent: toNumber(draft.usePercent),
  busierPercent: toNumber(draft.busierPercent),
});

function CampaignSheet({ desk, campaign, onClose }: { desk: Desk; campaign: Campaign | null; onClose: () => void }) {
  const copy = useCopy();
  const { fields, hints } = copy.campaigns;
  const { percent } = copy.units;
  const dates = { kind: 'date', min: SAMPLE_YEAR.from, max: LAST_DATE } as const;
  return (
    <EditSheet
      desk={desk}
      list="campaigns"
      id={campaign?.id ?? null}
      title={campaign?.code ?? copy.campaigns.newTitle}
      initial={campaign ? toDraft(campaign) : NEW_CAMPAIGN}
      read={toCampaign}
      onClose={onClose}
    >
      {(draft, set) => (
        <FieldGroup>
          <TextField name="code" label={fields.code} hint={hints.code} kind="code" wide value={draft.code} onChange={(code) => set({ code })} />
          <TextField name="from" label={fields.from} {...dates} value={draft.from} onChange={(from) => set({ from })} />
          <TextField name="to" label={fields.to} {...dates} value={draft.to} onChange={(to) => set({ to })} />
          <TextField name="offPercent" label={fields.offPercent} kind="number" unit={percent} value={draft.offPercent} onChange={(offPercent) => set({ offPercent })} />
          <TextField name="usePercent" label={fields.usePercent} hint={hints.usePercent} kind="number" unit={percent} value={draft.usePercent} onChange={(usePercent) => set({ usePercent })} />
          <TextField name="busierPercent" label={fields.busierPercent} hint={hints.busierPercent} kind="number" unit={percent} value={draft.busierPercent} onChange={(busierPercent) => set({ busierPercent })} />
          <CheckField label={fields.hidden} checked={draft.hidden} onChange={(hidden) => set({ hidden })} />
        </FieldGroup>
      )}
    </EditSheet>
  );
}
