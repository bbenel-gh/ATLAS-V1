import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CalmError } from '@/components/common/CalmError';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Body, Heading, Label } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import {
  addPupils,
  fetchClasses,
  fetchPupils,
  recordConsent,
  resetPin,
  unlockCode,
  withdrawConsent,
  type ClassRow,
  type PupilRow,
} from '@/data/admin';
// The S13 sheet itself: pure, no file access, so the browser prints exactly what the script prints.
import { renderCodeSheet } from '../../../scripts/lib/codeSheet';
import { consentState, parseNameList, pinState, validateConsentForm } from '@/domain/adminForms';

import { ADMIN_COPY, consentLabel } from './adminCopy';
import { SmallButton } from './SmallButton';
import { Table } from './Table';
import { makeStyles } from '@/components/common/useThemedStyles';

const C = ADMIN_COPY.pupils;

/** Pupils per class (runbook S34 items 4 and 5). */
export function PupilsPage() {
  const styles = useStyles();
  const router = useRouter();
  const params = useLocalSearchParams<{ class?: string }>();
  const classes = useQuery({
    queryKey: ['adminClasses'],
    queryFn: fetchClasses,
  });

  if (classes.isPending) return <LoadingCalm />;
  if (classes.isError) return <CalmError message={ADMIN_COPY.shell.loadFailed} onRetry={() => void classes.refetch()} />;

  const chosen = classes.data.find((c) => c.id === params.class) ?? classes.data[0];
  return (
    <>
      <Heading>{C.title}</Heading>
      {classes.data.length === 0 || !chosen ? (
        <Body>{C.noClass}</Body>
      ) : (
        <>
          <Label>{C.chooseClass}</Label>
          <View style={styles.wrapRow} accessibilityRole="tablist">
            {classes.data.map((c) => (
              <SmallButton
                key={c.id}
                label={`${c.id === chosen.id ? '● ' : ''}${c.name}`}
                accessibilityLabel={`${c.name}${c.id === chosen.id ? ', shown' : ''}`}
                onPress={() => router.setParams({ class: c.id })}
              />
            ))}
          </View>
          <ClassPupils key={chosen.id} cls={chosen} />
        </>
      )}
    </>
  );
}

function ClassPupils({ cls }: { cls: ClassRow }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const pupils = useQuery({
    queryKey: ['adminPupils', cls.id],
    queryFn: () => fetchPupils(cls.id),
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [consentFor, setConsentFor] = useState<string | null>(null);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['adminPupils', cls.id] }),
      queryClient.invalidateQueries({ queryKey: ['adminClasses'] }),
    ]);

  const act = useMutation({
    mutationFn: async (input: { run: () => Promise<void>; done: string }) => {
      await input.run();
      return input.done;
    },
    onSuccess: async (done) => {
      setNotice(done);
      await refresh();
    },
    onError: () => setNotice(C.failed),
  });

  const print = () => {
    const rows = pupils.data ?? [];
    const html = renderCodeSheet({
      className: cls.name,
      pupils: rows.map((p) => ({ name: p.display_name, code: p.code })),
    });
    const sheet = window.open('', '_blank');
    if (!sheet) {
      setNotice(C.popupBlocked);
      return;
    }
    sheet.document.open();
    sheet.document.write(html);
    sheet.document.close();
    sheet.focus();
  };

  if (pupils.isPending) return <LoadingCalm />;
  if (pupils.isError) return <CalmError message={ADMIN_COPY.shell.loadFailed} onRetry={() => void pupils.refetch()} />;
  const now = new Date();

  return (
    <>
      <AddPupils
        cls={cls}
        onAdded={async (n) => {
          setNotice(C.added(n));
          await refresh();
        }}
      />
      <View style={styles.wrapRow}>
        <PillButton variant="secondary" label={C.print} onPress={print} disabled={pupils.data.length === 0} />
      </View>
      {notice ? <Body accessibilityLiveRegion="polite">{notice}</Body> : null}
      <Table<PupilRow>
        rows={pupils.data}
        rowKey={(p) => p.id}
        empty={C.none}
        columns={[
          {
            key: 'name',
            title: C.name,
            flex: 2,
            render: (p) => (p.status === 'suspended' ? `${p.display_name} (${C.suspended})` : p.display_name),
          },
          { key: 'code', title: C.code, render: (p) => p.code },
          {
            key: 'pin',
            title: C.pin,
            flex: 1.5,
            render: (p) => pinState({ has_pin: p.hasPin, locked_until: p.lockedUntil }, now).label,
          },
          {
            key: 'consent',
            title: C.consent,
            flex: 2.5,
            render: (p) =>
              consentFor === p.id ? (
                <ConsentForm
                  pupilName={p.display_name}
                  onCancel={() => setConsentFor(null)}
                  onSave={(date, formRef) => {
                    setConsentFor(null);
                    act.mutate({
                      run: () => recordConsent({ pupilId: p.id, date, formRef }),
                      done: C.consentDone,
                    });
                  }}
                />
              ) : (
                consentLabel(consentState(p.consents))
              ),
          },
          {
            key: 'actions',
            title: C.actions,
            flex: 3,
            render: (p) => {
              const pin = pinState({ has_pin: p.hasPin, locked_until: p.lockedUntil }, now);
              const consent = consentState(p.consents);
              return (
                <View style={styles.wrapRow}>
                  {pin.kind === 'locked' ? (
                    <SmallButton
                      label={C.unlock}
                      accessibilityLabel={`${C.unlock} ${p.display_name}`}
                      disabled={act.isPending}
                      onPress={() =>
                        act.mutate({
                          run: () => unlockCode(p.id),
                          done: C.unlockDone,
                        })
                      }
                    />
                  ) : null}
                  {pin.kind !== 'noPin' ? (
                    <SmallButton
                      label={C.resetPin}
                      accessibilityLabel={`${C.resetPin} for ${p.display_name}`}
                      disabled={act.isPending}
                      onPress={() =>
                        act.mutate({
                          run: () => resetPin(p.id),
                          done: C.resetDone,
                        })
                      }
                    />
                  ) : null}
                  {consent.kind === 'active' ? (
                    <SmallButton
                      label={C.withdraw}
                      accessibilityLabel={`${C.withdraw} for ${p.display_name}`}
                      disabled={act.isPending}
                      onPress={() =>
                        act.mutate({
                          run: () => withdrawConsent(p.id),
                          done: C.withdrawDone,
                        })
                      }
                    />
                  ) : (
                    <SmallButton
                      label={C.recordConsent}
                      accessibilityLabel={`${C.recordConsent} for ${p.display_name}`}
                      disabled={act.isPending || consentFor === p.id}
                      onPress={() => setConsentFor(p.id)}
                    />
                  )}
                </View>
              );
            },
          },
        ]}
      />
    </>
  );
}

function AddPupils({ cls, onAdded }: { cls: ClassRow; onAdded: (n: number) => Promise<void> }) {
  const styles = useStyles();
  const [one, setOne] = useState('');
  const [list, setList] = useState('');
  const [problems, setProblems] = useState<string[]>([]);

  const add = useMutation({
    mutationFn: async (text: string) => {
      const parsed = parseNameList(text);
      if (parsed.problems.length > 0) {
        setProblems(parsed.problems.map((p) => p.message));
        return 0;
      }
      await addPupils({
        classId: cls.id,
        level: cls.level,
        names: parsed.names,
      });
      return parsed.names.length;
    },
    onSuccess: async (n, text) => {
      if (n === 0) return;
      setProblems([]);
      if (text === one) setOne('');
      else setList('');
      await onAdded(n);
    },
    onError: () => setProblems([C.failed]),
  });

  const listCount = parseNameList(list).names.length;

  return (
    <View style={styles.panel}>
      <View style={styles.columns}>
        <View style={styles.column}>
          <Heading size="heading">{C.addOne}</Heading>
          <TextField label={C.firstName} accessibilityLabel={C.firstName} value={one} onChangeText={setOne} maxLength={40} />
          <PillButton label={C.add} onPress={() => add.mutate(one)} disabled={add.isPending || one.trim() === ''} />
        </View>
        <View style={styles.column}>
          <Heading size="heading">{C.addList}</Heading>
          <Body muted>{C.listHint}</Body>
          <TextField label={C.addList} accessibilityLabel={C.addList} value={list} onChangeText={setList} multiline />
          <PillButton label={C.addAll(listCount)} onPress={() => add.mutate(list)} disabled={add.isPending || listCount === 0} />
        </View>
      </View>
      {problems.map((p) => (
        <Body key={p} accessibilityLiveRegion="polite">
          {p}
        </Body>
      ))}
    </View>
  );
}

function ConsentForm({
  pupilName,
  onSave,
  onCancel,
}: {
  pupilName: string;
  onSave: (date: string, formRef: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [formRef, setFormRef] = useState('');
  const [errors, setErrors] = useState<Partial<Record<'date' | 'formRef', string>>>({});

  const save = () => {
    const form = validateConsentForm({ date, formRef }, new Date());
    if (!form.ok) {
      setErrors(form.errors);
      return;
    }
    onSave(form.value.date, form.value.formRef);
  };

  return (
    <View style={styles.consent}>
      <TextField
        label={C.consentDate}
        accessibilityLabel={`${C.consentDate} for ${pupilName}`}
        value={date}
        onChangeText={setDate}
        maxLength={10}
      />
      {errors.date ? <Body>{errors.date}</Body> : null}
      <TextField
        label={C.formRef}
        accessibilityLabel={`${C.formRef} for ${pupilName}`}
        value={formRef}
        onChangeText={setFormRef}
        maxLength={80}
      />
      {errors.formRef ? <Body>{errors.formRef}</Body> : null}
      <View style={styles.wrapRow}>
        <SmallButton label={C.saveConsent} onPress={save} />
        <SmallButton label={ADMIN_COPY.classes.cancel} onPress={onCancel} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  wrapRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  panel: {
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: look.c.surface,
    borderWidth,
    borderColor: look.c.line,
    borderRadius: radius.card,
  },
  columns: { flexDirection: 'row', gap: spacing.xl, flexWrap: 'wrap' },
  column: { flex: 1, minWidth: 280, gap: spacing.md },
  consent: { gap: spacing.sm },
}));
