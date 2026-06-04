/**
 * Admin — Trek create / edit form
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ArrowLeft, Camera, Mountain, Save } from 'lucide-react-native';

import { useToast } from '../../../src/context/ToastContext';
import { GET_TREK, GET_TREKS } from '../../../src/graphql/queries';
import { CREATE_TREK, UPDATE_TREK } from '../../../src/graphql/mutations';
import { uploadFile } from '../../../src/lib/upload';
import { colors, palette, radius, spacing, typography } from '../../../src/theme';

const DIFFICULTY = ['Easy', 'Moderate', 'Hard', 'Extreme'];

function Field({ label, value, onChange, multiline, keyboard, placeholder }) {
  return (
    <View style={{ marginBottom: spacing[4] }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && { minHeight: 90, textAlignVertical: 'top' }]}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        keyboardType={keyboard || 'default'}
        placeholder={placeholder}
        placeholderTextColor={colors.textDisabled}
      />
    </View>
  );
}

export default function TrekFormScreen() {
  const router = useRouter();
  const { editId } = useLocalSearchParams();
  const isEditing = !!editId;
  const toast = useToast();

  const { data, loading: fetching } = useQuery(GET_TREK, { variables: { id: editId }, skip: !editId });
  const [createTrek, { loading: creating }] = useMutation(CREATE_TREK, { refetchQueries: [{ query: GET_TREKS }] });
  const [updateTrek, { loading: updating }] = useMutation(UPDATE_TREK, { refetchQueries: [{ query: GET_TREKS }] });

  const [f, setF] = useState({
    name: '', shortName: '', location: '', difficulty: 'Moderate', price: '', duration: '',
    startFrom: '', altitude: '', bestSeason: '', description: '', itinerary: '', thingsToCarry: '',
    contact: '', seatsTotal: '', image: '', isActive: true,
  });
  const [imgBusy, setImgBusy] = useState(false);

  useEffect(() => {
    const t = data?.getTrek;
    if (!t) return;
    setF({
      name: t.name || '', shortName: t.shortName || '', location: t.location || '',
      difficulty: t.difficulty || 'Moderate', price: t.price != null ? String(t.price) : '',
      duration: t.duration || '', startFrom: t.startFrom || '', altitude: t.altitude || '',
      bestSeason: t.bestSeason || '', description: t.description || '', itinerary: t.itinerary || '',
      thingsToCarry: t.thingsToCarry || '', contact: t.contact || '',
      seatsTotal: t.seatsTotal != null ? String(t.seatsTotal) : '', image: t.image || '',
      isActive: t.isActive !== false,
    });
  }, [data]);

  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error('Photo permission denied');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    setImgBusy(true);
    try {
      const url = await uploadFile({ uri: r.assets[0].uri, name: 'trek.jpg', mimeType: 'image/jpeg' }, { folder: 'treks' });
      setF(p => ({ ...p, image: url }));
    } catch (e) { toast.error(e?.message || 'Upload failed'); }
    finally { setImgBusy(false); }
  };

  const save = async () => {
    if (!f.name.trim()) return toast.error('Trek name is required');
    const base = {
      name: f.name.trim(), shortName: f.shortName.trim(), location: f.location.trim(),
      difficulty: f.difficulty, price: f.price ? parseFloat(f.price) : null,
      duration: f.duration.trim(), startFrom: f.startFrom.trim(), altitude: f.altitude.trim(),
      bestSeason: f.bestSeason.trim(), description: f.description.trim(), itinerary: f.itinerary.trim(),
      thingsToCarry: f.thingsToCarry.trim(), contact: f.contact.trim(),
      seatsTotal: f.seatsTotal ? parseInt(f.seatsTotal, 10) : null, image: f.image || '',
    };
    try {
      if (isEditing) {
        await updateTrek({ variables: { id: editId, input: { ...base, isActive: f.isActive } } });
        toast.success('Trek updated');
      } else {
        await createTrek({ variables: { input: base } });
        toast.success('Trek created');
      }
      router.replace('/(admin)/treks');
    } catch (e) { toast.error(e?.message || 'Could not save'); }
  };

  const busy = creating || updating;

  if (fetching) {
    return <View style={styles.center}><ActivityIndicator size="large" color={palette.primary[600]} /></View>;
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Pressable onPress={() => router.replace('/(admin)/treks')} hitSlop={12}><ArrowLeft size={24} color={colors.text} /></Pressable>
        <Text style={styles.headerTitle}>{isEditing ? 'Edit Trek' : 'New Trek'}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing[4] }} keyboardShouldPersistTaps="handled">
        {/* image */}
        <Pressable onPress={pickImage} style={styles.imageBox}>
          {f.image ? <Image source={{ uri: f.image }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            : <View style={{ alignItems: 'center', gap: 6 }}><Mountain size={30} color={colors.textSubtle} /><Text style={styles.imageHint}>Tap to add cover image</Text></View>}
          <View style={styles.imageBadge}>{imgBusy ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={14} color="#fff" />}</View>
        </Pressable>

        <Field label="Trek Name *" value={f.name} onChange={set('name')} placeholder="e.g. Kalsubai Peak Night Trek" />
        <Field label="Short Name" value={f.shortName} onChange={set('shortName')} placeholder="e.g. Kalsubai" />
        <Field label="Location" value={f.location} onChange={set('location')} placeholder="e.g. Bhandardara, Maharashtra" />

        <Text style={styles.label}>Difficulty</Text>
        <View style={styles.segment}>
          {DIFFICULTY.map(d => (
            <Pressable key={d} onPress={() => set('difficulty')(d)} style={[styles.seg, f.difficulty === d && styles.segActive]}>
              <Text style={[styles.segText, f.difficulty === d && styles.segTextActive]}>{d}</Text>
            </Pressable>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing[3], marginTop: spacing[4] }}>
          <View style={{ flex: 1 }}><Field label="Price (₹)" value={f.price} onChange={set('price')} keyboard="numeric" placeholder="1399" /></View>
          <View style={{ flex: 1 }}><Field label="Duration" value={f.duration} onChange={set('duration')} placeholder="1N / 2D" /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing[3] }}>
          <View style={{ flex: 1 }}><Field label="Starts From" value={f.startFrom} onChange={set('startFrom')} placeholder="Pune" /></View>
          <View style={{ flex: 1 }}><Field label="Total Seats" value={f.seatsTotal} onChange={set('seatsTotal')} keyboard="numeric" placeholder="30" /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing[3] }}>
          <View style={{ flex: 1 }}><Field label="Altitude" value={f.altitude} onChange={set('altitude')} placeholder="5400 ft" /></View>
          <View style={{ flex: 1 }}><Field label="Best Season" value={f.bestSeason} onChange={set('bestSeason')} placeholder="Jun–Feb" /></View>
        </View>

        <Field label="Description" value={f.description} onChange={set('description')} multiline placeholder="About this trek…" />
        <Field label="Itinerary" value={f.itinerary} onChange={set('itinerary')} multiline placeholder="Day-by-day plan…" />
        <Field label="Things to Carry" value={f.thingsToCarry} onChange={set('thingsToCarry')} multiline placeholder="Shoes, water, ID…" />
        <Field label="Contact" value={f.contact} onChange={set('contact')} keyboard="phone-pad" placeholder="Phone or email" />

        {isEditing ? (
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Active (visible to customers)</Text>
            <Switch value={f.isActive} onValueChange={set('isActive')} trackColor={{ true: palette.primary[500] }} />
          </View>
        ) : null}
        <View style={{ height: 20 }} />
      </ScrollView>

      <View style={styles.footer}>
        <Pressable onPress={save} disabled={busy} style={[styles.saveBtn, busy && { opacity: 0.7 }]}>
          {busy ? <ActivityIndicator color="#fff" /> : <><Save size={18} color="#fff" /><Text style={styles.saveText}>{isEditing ? 'Update Trek' : 'Create Trek'}</Text></>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing[4], paddingTop: spacing[12], paddingBottom: spacing[4], backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.borderMuted },
  headerTitle: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },

  imageBox: { height: 140, borderRadius: radius.xl, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: spacing[4] },
  imageHint: { fontSize: typography.size.xs, color: colors.textMuted },
  imageBadge: { position: 'absolute', right: 10, bottom: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center' },

  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1] },
  input: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },

  segment: { flexDirection: 'row', gap: spacing[2], marginBottom: spacing[1] },
  seg: { flex: 1, paddingVertical: spacing[2], borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted, alignItems: 'center' },
  segActive: { backgroundColor: palette.primary[50], borderColor: palette.primary[300] },
  segText: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: '600' },
  segTextActive: { color: palette.primary[700], fontWeight: '800' },

  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing[3], backgroundColor: colors.bgElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderMuted, marginTop: spacing[2] },
  switchLabel: { fontSize: typography.size.sm, fontWeight: typography.weight.medium, color: colors.text },

  footer: { padding: spacing[4], paddingBottom: spacing[8], backgroundColor: colors.bgElevated, borderTopWidth: 1, borderTopColor: colors.borderMuted },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
