import { useI18n } from '../i18n/I18n';
import type { StoreSettings } from '../sample/content';
import { useCopy } from './copy';
import { FieldGroup, MistakesContext, TextField } from './Field';
import styles from './Form.module.css';
import { FailureMessage, MistakesSummary } from './FormMessage';
import { toNumber } from './numbers';
import type { Desk } from './useDesk';
import { useForm } from './useForm';

const STORE = ['ordersPerDay', 'shippingCharged', 'freeShippingFrom'] as const;
const WELCOME = ['welcomeOffPercent', 'welcomeUsePercent'] as const;
const FIGURES = ['productCostPercent', 'shippingPerOrder', 'feePercent', 'returnHandling', 'resellablePercent', 'adsPerMonth', 'restockDays'] as const;
const IN_MONEY: readonly string[] = ['shippingCharged', 'freeShippingFrom', 'shippingPerOrder', 'returnHandling', 'adsPerMonth'];

type NumberKey = (typeof STORE)[number] | (typeof WELCOME)[number] | (typeof FIGURES)[number];
type SettingsDraft = Record<NumberKey | 'welcomeCode', string>;

function toDraft({ assumptions, ...store }: StoreSettings): SettingsDraft {
  return Object.fromEntries(Object.entries({ ...store, ...assumptions }).map(([key, value]) => [key, String(value)])) as SettingsDraft;
}

function toSettings(draft: SettingsDraft): StoreSettings {
  const numbers = <K extends NumberKey>(keys: readonly K[]): Record<K, number> => Object.fromEntries(keys.map((key) => [key, toNumber(draft[key])])) as Record<K, number>;
  return { ...numbers(STORE), ...numbers(WELCOME), welcomeCode: draft.welcomeCode.trim(), assumptions: numbers(FIGURES) };
}

/** Stays on the page while another section is open, so what was typed is not lost by looking around. */
export function Settings({ desk }: { desk: Desk }) {
  const copy = useCopy();
  const { t } = useI18n();
  const form = useForm<SettingsDraft>({
    desk,
    initial: toDraft(desk.content.store),
    apply: (content, draft) => ({ ...content, store: toSettings(draft) }),
    part: () => ['store'],
  });
  const { fields, hints, groups } = copy.settings;
  const numberField = (key: NumberKey, label: string, name: string = key) => (
    <TextField
      key={key}
      name={name}
      label={label}
      hint={key in hints ? hints[key as keyof typeof hints] : undefined}
      kind="number"
      unit={IN_MONEY.includes(key) ? copy.units.money : key === 'ordersPerDay' ? '' : key === 'restockDays' ? copy.units.days : copy.units.percent}
      value={form.draft[key]}
      onChange={(value) => form.set({ [key]: value })}
    />
  );

  return (
    <form
      className={styles.settings}
      noValidate
      aria-labelledby="settings-title"
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.saving) void form.submit(event.currentTarget);
      }}
    >
      <h2 id="settings-title">{copy.settings.title}</h2>
      <MistakesContext value={form.mistakes.fields}>
        <FieldGroup title={groups.store}>{STORE.map((key) => numberField(key, fields[key]))}</FieldGroup>
        <FieldGroup title={groups.welcome}>
          <TextField name="welcomeCode" label={fields.welcomeCode} kind="code" value={form.draft.welcomeCode} onChange={(welcomeCode) => form.set({ welcomeCode })} />
          {WELCOME.map((key) => numberField(key, fields[key]))}
        </FieldGroup>
        <FieldGroup title={groups.figures} intro={copy.settings.figuresIntro}>
          {FIGURES.map((key) => numberField(key, t.assumptions.names[key], `assumptions.${key}`))}
        </FieldGroup>
      </MistakesContext>
      <div className={styles.foot}>
        <MistakesSummary mistakes={form.mistakes} />
        {form.failure && <FailureMessage key={form.failure} failure={form.failure} desk={desk} />}
        <div className={styles.actions}>
          <button type="submit" className="button primary" aria-disabled={form.saving}>
            {form.saving ? copy.saved.saving : copy.settings.save}
          </button>
          {form.dirty && (
            <>
              <button type="button" className="button" onClick={form.reset}>
                {copy.settings.undo}
              </button>
              <span className="quiet">{copy.settings.unsaved}</span>
            </>
          )}
        </div>
      </div>
    </form>
  );
}
