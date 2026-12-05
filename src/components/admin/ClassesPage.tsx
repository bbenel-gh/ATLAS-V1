import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CalmError } from '@/components/common/CalmError';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Body, Heading, Label } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import { createClass, fetchClasses, fetchTeachers, setTeacherReadsFlags, updateClass, type ClassRow, type TeacherRow } from '@/data/admin';
import { validateClassForm } from '@/domain/adminForms';

import { ADMIN_COPY } from './adminCopy';
import { SmallButton } from './SmallButton';
import { Table } from './Table';
import { makeStyles } from '@/components/common/useThemedStyles';

const C = ADMIN_COPY.classes;

/** Classes: list, create, edit (runbook S34 item 3). */
export function ClassesPage() {
  const styles = useStyles();
  const router = useRouter();
  const classes = useQuery({
    queryKey: ['adminClasses'],
    queryFn: fetchClasses,
  });
  const teachers = useQuery({
    queryKey: ['adminTeachers'],
    queryFn: fetchTeachers,
  });
  const [editing, setEditing] = useState<string | 'new' | null>(null);

  if (classes.isPending || teachers.isPending) return <LoadingCalm />;
  if (classes.isError || teachers.isError) {
    return (
      <CalmError
        message={ADMIN_COPY.shell.loadFailed}
        onRetry={() => {
          void classes.refetch();
          void teachers.refetch();
        }}
      />
    );
  }
  const teacherName = (id: string | null) => teachers.data.find((t) => t.id === id)?.display_name ?? C.noTeacher;
  const current = classes.data.find((c) => c.id === editing);

  return (
    <>
      <Heading>{C.title}</Heading>
      {editing === null ? (
        <View style={styles.actions}>
          <PillButton label={C.add} onPress={() => setEditing('new')} />
        </View>
      ) : (
        <ClassForm key={editing} initial={current} teachers={teachers.data} onDone={() => setEditing(null)} />
      )}
      <Table<ClassRow>
        rows={classes.data}
        rowKey={(c) => c.id}
        empty={C.none}
        columns={[
          { key: 'name', title: C.name, flex: 2, render: (c) => c.name },
          { key: 'level', title: C.level, render: (c) => c.level },
          {
            key: 'teacher',
            title: C.teacher,
            flex: 2,
            render: (c) => teacherName(c.teacher_id),
          },
          {
            key: 'pupils',
            title: C.pupils,
            render: (c) => String(c.pupilCount),
          },
          { key: 'join', title: C.joinCode, render: (c) => c.join_code ?? '' },
          {
            key: 'actions',
            title: '',
            flex: 2,
            render: (c) => (
              <View style={styles.rowActions}>
                <SmallButton label={C.edit} accessibilityLabel={`${C.edit} ${c.name}`} onPress={() => setEditing(c.id)} />
                <SmallButton
                  label={C.open}
                  accessibilityLabel={`${C.open} in ${c.name}`}
                  onPress={() =>
                    router.push({
                      pathname: '/admin/[page]',
                      params: { page: 'pupils', class: c.id },
                    })
                  }
                />
              </View>
            ),
          },
        ]}
      />
      <TeachersTable teachers={teachers.data} />
    </>
  );
}

/** S35 (D-73): teachers read no flags unless the admin allows it here, one teacher at a time. */
function TeachersTable({ teachers }: { teachers: TeacherRow[] }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: (t: TeacherRow) => setTeacherReadsFlags(t.id, !t.can_read_flags),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['adminTeachers'] }),
  });
  return (
    <>
      <Heading size="heading">Teachers</Heading>
      <Body muted>{"A teacher sees their own class's flags only if you allow it here."}</Body>
      {toggle.isError ? <Body accessibilityLiveRegion="polite">{ADMIN_COPY.pupils.failed}</Body> : null}
      <Table<TeacherRow>
        rows={teachers}
        rowKey={(t) => t.id}
        empty="No teacher accounts yet."
        columns={[
          { key: 'name', title: C.teacher, flex: 2, render: (t) => t.display_name },
          { key: 'flags', title: 'Reads flags', render: (t) => (t.can_read_flags ? 'Yes' : 'No') },
          {
            key: 'action',
            title: '',
            flex: 2,
            render: (t) => (
              <SmallButton
                label={t.can_read_flags ? 'Stop flag access' : 'Allow flag access'}
                accessibilityLabel={`${t.can_read_flags ? 'Stop flag access' : 'Allow flag access'} for ${t.display_name}`}
                disabled={toggle.isPending}
                onPress={() => toggle.mutate(t)}
              />
            ),
          },
        ]}
      />
    </>
  );
}

function ClassForm({ initial, teachers, onDone }: { initial?: ClassRow; teachers: TeacherRow[]; onDone: () => void }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const [name, setName] = useState(initial?.name ?? '');
  const [level, setLevel] = useState(initial?.level ?? 'Basic 7');
  const [teacherId, setTeacherId] = useState<string | null>(initial?.teacher_id ?? null);
  const [errors, setErrors] = useState<Partial<Record<'name' | 'level' | 'save', string>>>({});

  const save = useMutation({
    mutationFn: async () => {
      const form = validateClassForm({ name, level, teacherId });
      if (!form.ok) {
        setErrors(form.errors);
        return false;
      }
      if (initial) await updateClass(initial.id, form.value);
      else await createClass(form.value);
      return true;
    },
    onSuccess: async (saved) => {
      if (!saved) return;
      await queryClient.invalidateQueries({ queryKey: ['adminClasses'] });
      onDone();
    },
    onError: () => setErrors({ save: ADMIN_COPY.pupils.failed }),
  });

  return (
    <View style={styles.form}>
      <Heading size="heading">{initial ? `${C.edit}: ${initial.name}` : C.add}</Heading>
      <TextField label={C.name} accessibilityLabel={C.name} value={name} onChangeText={setName} maxLength={80} />
      {errors.name ? <Body>{errors.name}</Body> : null}
      <TextField label={C.level} accessibilityLabel={C.level} value={level} onChangeText={setLevel} maxLength={40} />
      {errors.level ? <Body>{errors.level}</Body> : null}
      <Label>{C.teacher}</Label>
      <View style={styles.choices} accessibilityRole="radiogroup">
        {[{ id: null, display_name: C.noTeacher }, ...teachers].map((t) => (
          <SmallButton
            key={t.id ?? 'none'}
            label={`${teacherId === t.id ? '● ' : ''}${t.display_name}`}
            accessibilityLabel={`${C.teacher}: ${t.display_name}${teacherId === t.id ? ', chosen' : ''}`}
            onPress={() => setTeacherId(t.id)}
          />
        ))}
      </View>
      {errors.save ? <Body accessibilityLiveRegion="polite">{errors.save}</Body> : null}
      <View style={styles.actions}>
        <PillButton label={C.save} onPress={() => save.mutate()} disabled={save.isPending} />
        <PillButton variant="secondary" label={C.cancel} onPress={onDone} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  actions: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  rowActions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  choices: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  form: {
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: look.c.surface,
    borderWidth,
    borderColor: look.c.line,
    borderRadius: radius.card,
    maxWidth: 640,
  },
}));
