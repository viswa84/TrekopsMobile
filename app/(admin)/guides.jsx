/**
 * Admin — Guides (full CRUD)
 * getGuides · createGuide(GuideInput!) · updateGuide(id,input) · deleteGuide(id)
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal as RNModal,
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Award, CheckCircle2, Pencil, Phone, Plus, Star, Trash2, UserCog, X,
} from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import Avatar from '../../src/components/ui/Avatar';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import { GET_GUIDES } from '../../src/graphql/queries';
import { CREATE_GUIDE, UPDATE_GUIDE, DELETE_GUIDE } from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';

const empty = { name: '', phone: '', experience: '', certifications: '', rating: '' };

function GuideCard({ g, onEdit, onDelete }) {
  return (
    <View style={styles.card}>
      <Avatar name={g.name} uri={g.avatar} size={48} />
      <View style={{ flex: 1, marginLeft: spacing[3] }}>
        <Text style={styles.name}>{g.name}</Text>
        <View style={styles.metaRow}>
          {g.phone ? <View style={styles.metaChip}><Phone size={11} color={colors.textSubtle} /><Text style={styles.meta}>{g.phone}</Text></View> : null}
          {g.rating ? <View style={styles.metaChip}><Star size={11} color={palette.amber[500]} /><Text style={styles.meta}>{g.rating}</Text></View> : null}
          {g.treksLed ? <View style={styles.metaChip}><Award size={11} color={colors.textSubtle} /><Text style={styles.meta}>{g.treksLed} treks</Text></View> : null}
        </View>
        {g.experience ? <Text style={styles.exp} numberOfLines={1}>{g.experience}</Text> : null}
      </View>
      <View style={{ gap: spacing[2] }}>
        <Pressable onPress={() => onEdit(g)} style={styles.iconBtn} hitSlop={6}><Pencil size={15} color={colors.textMuted} /></Pressable>
        <Pressable onPress={() => onDelete(g)} style={styles.iconBtn} hitSlop={6}><Trash2 size={15} color={palette.red[500]} /></Pressable>
      </View>
    </View>
  );
}

export default function GuidesScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const { data, loading, refetch } = useQuery(GET_GUIDES, { fetchPolicy: 'cache-and-network' });
  const [createGuide] = useMutation(CREATE_GUIDE, { refetchQueries: [{ query: GET_GUIDES }] });
  const [updateGuide] = useMutation(UPDATE_GUIDE, { refetchQueries: [{ query: GET_GUIDES }] });
  const [deleteGuide] = useMutation(DELETE_GUIDE, { refetchQueries: [{ query: GET_GUIDES }] });

  const all = data?.getGuides ?? [];
  const guides = useMemo(() => {
    if (!search.trim()) return all;
    const q = search.toLowerCase();
    return all.filter(g => (g.name || '').toLowerCase().includes(q) || (g.phone || '').includes(q));
  }, [all, search]);

  const setF = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const openCreate = () => { setEditing(null); setForm(empty); setSheet(true); };
  const openEdit = (g) => {
    setEditing(g);
    setForm({ name: g.name || '', phone: g.phone || '', experience: g.experience || '', certifications: g.certifications || '', rating: g.rating != null ? String(g.rating) : '' });
    setSheet(true);
  };

  const onDelete = (g) => {
    Alert.alert('Delete guide', `Remove "${g.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteGuide({ variables: { id: g._id } }); toast.success('Guide removed'); }
        catch (e) { toast.error(e?.message || 'Could not delete'); }
      } },
    ]);
  };

  const onSave = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    const input = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      experience: form.experience.trim(),
      certifications: form.certifications.trim(),
      rating: form.rating ? parseFloat(form.rating) : null,
    };
    setSaving(true);
    try {
      if (editing) { await updateGuide({ variables: { id: editing._id, input } }); toast.success('Guide updated'); }
      else { await createGuide({ variables: { input } }); toast.success('Guide added'); }
      setSheet(false);
    } catch (e) { toast.error(e?.message || 'Could not save'); }
    finally { setSaving(false); }
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Guides" subtitle={`${all.length} guide${all.length === 1 ? '' : 's'}`} back />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search guide or phone…" />
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={84} />)}</View>
      ) : guides.length === 0 ? (
        <EmptyState icon={UserCog} title="No guides yet" message="Add your trek guides to assign them to departures and chats." />
      ) : (
        <FlatList
          data={guides}
          keyExtractor={g => g._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: 120, gap: spacing[3] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item }) => <GuideCard g={item} onEdit={openEdit} onDelete={onDelete} />}
        />
      )}

      <Pressable onPress={openCreate} style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 24 }, pressed && { opacity: 0.9, transform: [{ scale: 0.96 }] }]}>
        <Plus size={24} color="#fff" />
      </Pressable>

      <RNModal visible={sheet} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setSheet(false)}>
        <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(false)} />
          <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={bs.handle} />
            <View style={bs.header}>
              <Text style={bs.title}>{editing ? 'Edit Guide' : 'New Guide'}</Text>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={bs.label}>Full Name *</Text>
              <TextInput style={bs.input} value={form.name} onChangeText={(t) => setF('name', t)} placeholder="Guide name" placeholderTextColor={colors.textDisabled} />
              <Text style={bs.label}>Phone (10 digits)</Text>
              <TextInput style={bs.input} value={form.phone} onChangeText={(t) => setF('phone', t.replace(/\D/g, '').slice(0, 10))} placeholder="9876543210" placeholderTextColor={colors.textDisabled} keyboardType="phone-pad" />
              <Text style={bs.label}>Experience</Text>
              <TextInput style={bs.input} value={form.experience} onChangeText={(t) => setF('experience', t)} placeholder="e.g. 5 years, 200+ treks" placeholderTextColor={colors.textDisabled} />
              <Text style={bs.label}>Certifications</Text>
              <TextInput style={bs.input} value={form.certifications} onChangeText={(t) => setF('certifications', t)} placeholder="e.g. NIM, Wilderness First Aid" placeholderTextColor={colors.textDisabled} />
              <Text style={bs.label}>Rating (0–5)</Text>
              <TextInput style={bs.input} value={form.rating} onChangeText={(t) => setF('rating', t.replace(/[^0-9.]/g, ''))} placeholder="4.8" placeholderTextColor={colors.textDisabled} keyboardType="numeric" />
            </ScrollView>
            <Pressable onPress={onSave} disabled={saving} style={[bs.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={18} color="#fff" /><Text style={bs.saveText}>{editing ? 'Save Changes' : 'Add Guide'}</Text></>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[3], ...shadow.xs },
  name: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3], marginTop: 3 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  meta: { fontSize: typography.size['2xs'], color: colors.textMuted },
  exp: { fontSize: typography.size['2xs'], color: colors.textSubtle, marginTop: 3 },
  iconBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  fab: { position: 'absolute', right: spacing[5], width: 56, height: 56, borderRadius: 28, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center', shadowColor: palette.primary[600], shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '88%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
