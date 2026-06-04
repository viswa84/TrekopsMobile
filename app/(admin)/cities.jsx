/**
 * Admin — Cities & Boarding Points
 *
 * Full CRUD, mobile-first:
 *  • City list: name, state, active badge, expand to show boarding points
 *  • City CRUD: add / edit via bottom-sheet form; delete via Alert confirm
 *  • Boarding-point CRUD per city: add / edit via bottom-sheet; delete via Alert
 *  • Boarding points loaded lazily (only when city is expanded)
 *  • Google Maps deep-link for boarding points that have a maps link
 */
import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal as RNModal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  Building2, ChevronDown, ChevronUp, Edit3, ExternalLink,
  MapPin, Navigation, Plus, Trash2,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import Badge from '../../src/components/ui/Badge';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import {
  GET_CITIES, GET_BOARDING_POINTS,
} from '../../src/graphql/queries';
import {
  CREATE_CITY, UPDATE_CITY, DELETE_CITY,
  CREATE_BOARDING_POINT, UPDATE_BOARDING_POINT, DELETE_BOARDING_POINT,
} from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';

/* ─── BottomSheet ────────────────────────────────────────── */
function BottomSheet({ visible, onClose, title, subtitle, children }) {
  const insets = useSafeAreaInsets();
  return (
    <RNModal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={bs.root}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 20) + 8 }]}>
          <View style={bs.handle} />
          <Text style={bs.title}>{title}</Text>
          {subtitle ? <Text style={bs.subtitle}>{subtitle}</Text> : null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/* ─── FormField ──────────────────────────────────────────── */
function FormField({ label, value, onChangeText, placeholder, keyboardType, hint }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={ff.wrap}>
      <Text style={ff.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSubtle}
        keyboardType={keyboardType || 'default'}
        style={[ff.input, focused && ff.focused]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="words"
      />
      {hint ? <Text style={ff.hint}>{hint}</Text> : null}
    </View>
  );
}

/* ─── CityRow ────────────────────────────────────────────── */
function CityRow({ city, onEdit, onDelete, onBPAdd, onBPEdit, onBPDelete }) {
  const [expanded, setExpanded] = useState(false);
  const cityId = city._id;

  const { data, loading: bpLoading } = useQuery(GET_BOARDING_POINTS, {
    variables: { cityId },
    skip: !expanded,
    fetchPolicy: 'cache-and-network',
  });
  const bps = data?.getBoardingPoints ?? [];

  return (
    <View style={styles.cityCard}>
      {/* ── city header ── */}
      <View style={styles.cityHeader}>
        <View style={styles.cityIconWrap}>
          <Building2 size={20} color={palette.primary[600]} />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.cityName}>{city.name}</Text>
          {city.state ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
              <MapPin size={11} color={colors.textSubtle} />
              <Text style={styles.cityState}>{city.state}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actionRow}>
          <Badge tone={city.isActive !== false ? 'success' : 'neutral'}>
            {city.isActive !== false ? 'Active' : 'Inactive'}
          </Badge>
          <Pressable onPress={() => onEdit(city)} style={styles.iconBtn} hitSlop={8}>
            <Edit3 size={15} color={colors.textSubtle} />
          </Pressable>
          <Pressable onPress={() => onDelete(cityId)} style={[styles.iconBtn, styles.iconBtnRed]} hitSlop={8}>
            <Trash2 size={15} color={palette.red[400]} />
          </Pressable>
        </View>
      </View>

      {/* ── expand toggle ── */}
      <Pressable
        onPress={() => setExpanded(e => !e)}
        style={styles.expandRow}
      >
        <Navigation size={13} color={palette.primary[600]} />
        <Text style={styles.expandText}>Boarding Points</Text>
        {bps.length > 0 && !expanded ? (
          <Badge tone="primary">{bps.length}</Badge>
        ) : null}
        {expanded
          ? <ChevronUp   size={14} color={palette.primary[600]} />
          : <ChevronDown size={14} color={palette.primary[600]} />}
      </Pressable>

      {/* ── boarding points panel ── */}
      {expanded && (
        <View style={styles.bpPanel}>
          {bpLoading && bps.length === 0 ? (
            <View style={{ padding: spacing[3], gap: spacing[2] }}>
              <SkeletonCard height={36} />
              <SkeletonCard height={36} />
            </View>
          ) : bps.length === 0 ? (
            <View style={styles.bpEmpty}>
              <Text style={styles.bpEmptyText}>No boarding points yet</Text>
              <Pressable
                onPress={() => onBPAdd(cityId, city.name)}
                style={styles.addFirstBtn}
              >
                <Plus size={13} color={palette.primary[600]} />
                <Text style={styles.addFirstText}>Add First</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {bps.map((bp, i) => (
                <View
                  key={bp._id}
                  style={[
                    styles.bpRow,
                    i === bps.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={styles.bpDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bpName}>{bp.name}</Text>
                    {bp.googleMapLink ? (
                      <Pressable
                        onPress={() => Linking.openURL(bp.googleMapLink)}
                        style={styles.mapLinkRow}
                      >
                        <ExternalLink size={11} color={palette.primary[600]} />
                        <Text style={styles.mapLinkText}>View on Maps</Text>
                      </Pressable>
                    ) : null}
                    {bp.latitude && bp.longitude ? (
                      <Text style={styles.bpCoords}>
                        {bp.latitude}, {bp.longitude}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.bpActions}>
                    <Pressable
                      onPress={() => onBPEdit(bp, cityId)}
                      style={styles.iconBtn}
                      hitSlop={8}
                    >
                      <Edit3 size={13} color={colors.textSubtle} />
                    </Pressable>
                    <Pressable
                      onPress={() => onBPDelete(bp._id, cityId)}
                      style={[styles.iconBtn, styles.iconBtnRed]}
                      hitSlop={8}
                    >
                      <Trash2 size={13} color={palette.red[400]} />
                    </Pressable>
                  </View>
                </View>
              ))}

              {/* add boarding point row */}
              <Pressable
                onPress={() => onBPAdd(cityId, city.name)}
                style={styles.addBPRow}
              >
                <Plus size={14} color={palette.primary[600]} />
                <Text style={styles.addBPRowText}>Add Boarding Point</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

/* ─── CitiesScreen ───────────────────────────────────────── */
const EMPTY_CITY = { name: '', state: '' };
const EMPTY_BP   = { name: '', googleMapLink: '', latitude: '', longitude: '' };

export default function CitiesScreen() {
  const insets = useSafeAreaInsets();
  const toast  = useToast();

  /* ── query ── */
  const { data, loading, refetch } = useQuery(GET_CITIES);
  const all = data?.getCities ?? [];

  /* ── city mutations ── */
  const [doCreateCity, { loading: creatingCity }] = useMutation(CREATE_CITY, {
    refetchQueries: [{ query: GET_CITIES }],
  });
  const [doUpdateCity, { loading: updatingCity }] = useMutation(UPDATE_CITY, {
    refetchQueries: [{ query: GET_CITIES }],
  });
  const [doDeleteCity] = useMutation(DELETE_CITY, {
    refetchQueries: [{ query: GET_CITIES }],
  });

  /* ── BP mutations ── */
  const [doCreateBP, { loading: creatingBP }] = useMutation(CREATE_BOARDING_POINT);
  const [doUpdateBP, { loading: updatingBP }] = useMutation(UPDATE_BOARDING_POINT);
  const [doDeleteBP] = useMutation(DELETE_BOARDING_POINT);

  /* ── city form state ── */
  const [citySheet,   setCitySheet]   = useState(false);
  const [editingCity, setEditingCity] = useState(null);
  const [cityForm,    setCityForm]    = useState(EMPTY_CITY);

  /* ── BP form state ── */
  const [bpSheet,   setBpSheet]   = useState(false);
  const [editingBP, setEditingBP] = useState(null);
  const [bpCityId,  setBpCityId]  = useState(null);
  const [bpCityName,setBpCityName]= useState('');
  const [bpForm,    setBpForm]    = useState(EMPTY_BP);

  /* ── search ── */
  const [search, setSearch] = useState('');
  const cities = search.trim()
    ? all.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        (c.state || '').toLowerCase().includes(search.toLowerCase()),
      )
    : all;

  /* ══════════════════ City CRUD ══════════════════ */
  const openAddCity = () => {
    setEditingCity(null);
    setCityForm(EMPTY_CITY);
    setCitySheet(true);
  };
  const openEditCity = (city) => {
    setEditingCity(city);
    setCityForm({ name: city.name, state: city.state || '' });
    setCitySheet(true);
  };
  const saveCity = async () => {
    if (!cityForm.name.trim()) {
      toast.error('City name is required'); return;
    }
    try {
      if (editingCity) {
        await doUpdateCity({ variables: { id: editingCity._id, input: cityForm } });
        toast.success('City updated');
      } else {
        await doCreateCity({ variables: { input: cityForm } });
        toast.success('City added');
      }
      setCitySheet(false);
    } catch (e) {
      toast.error(e.message || 'Failed to save city');
    }
  };
  const confirmDeleteCity = useCallback((id) => {
    Alert.alert(
      'Delete City',
      'Remove this city? Departures linked to it will lose their city reference.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try {
              await doDeleteCity({ variables: { id } });
              toast.success('City deleted');
            } catch (e) { toast.error(e.message || 'Failed to delete'); }
          },
        },
      ],
    );
  }, [doDeleteCity, toast]);

  /* ══════════════════ Boarding Point CRUD ══════════════════ */
  const openAddBP = useCallback((cityId, cityName) => {
    setEditingBP(null);
    setBpCityId(cityId);
    setBpCityName(cityName);
    setBpForm(EMPTY_BP);
    setBpSheet(true);
  }, []);

  const openEditBP = useCallback((bp, cityId) => {
    setEditingBP(bp);
    setBpCityId(cityId);
    setBpCityName('');
    setBpForm({
      name:          bp.name,
      googleMapLink: bp.googleMapLink  || '',
      latitude:      bp.latitude  != null ? String(bp.latitude)  : '',
      longitude:     bp.longitude != null ? String(bp.longitude) : '',
    });
    setBpSheet(true);
  }, []);

  const saveBP = async () => {
    if (!bpForm.name.trim()) {
      toast.error('Boarding point name is required'); return;
    }
    const input = {
      name:          bpForm.name.trim(),
      googleMapLink: bpForm.googleMapLink.trim() || undefined,
      latitude:      bpForm.latitude  ? parseFloat(bpForm.latitude)  : undefined,
      longitude:     bpForm.longitude ? parseFloat(bpForm.longitude) : undefined,
    };
    const refetchQ = [{ query: GET_BOARDING_POINTS, variables: { cityId: bpCityId } }];
    try {
      if (editingBP) {
        await doUpdateBP({
          variables: { id: editingBP._id, input },
          refetchQueries: refetchQ,
        });
        toast.success('Boarding point updated');
      } else {
        await doCreateBP({
          variables: { input: { ...input, cityId: bpCityId } },
          refetchQueries: refetchQ,
        });
        toast.success('Boarding point added');
      }
      setBpSheet(false);
    } catch (e) {
      toast.error(e.message || 'Failed to save boarding point');
    }
  };

  const confirmDeleteBP = useCallback((bpId, cityId) => {
    Alert.alert(
      'Delete Boarding Point',
      'Remove this boarding point?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try {
              await doDeleteBP({
                variables: { id: bpId },
                refetchQueries: [{ query: GET_BOARDING_POINTS, variables: { cityId } }],
              });
              toast.success('Boarding point deleted');
            } catch (e) { toast.error(e.message || 'Failed to delete'); }
          },
        },
      ],
    );
  }, [doDeleteBP, toast]);

  /* ══════════════════ Render ══════════════════ */
  return (
    <View style={{ flex: 1 }}>
      <Screen padded={false}>
        {/* header */}
        <View style={styles.headerArea}>
          <PageHeader
            title="Cities"
            subtitle={`${all.length} departure cit${all.length !== 1 ? 'ies' : 'y'}`}
            back
          />
          <SearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search city or state…"
            style={{ marginTop: spacing[3] }}
          />
        </View>

        {/* list */}
        {loading && !data ? (
          <View style={{ padding: spacing[4], gap: spacing[3] }}>
            {[0, 1, 2].map(i => <SkeletonCard key={i} height={80} />)}
          </View>
        ) : cities.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No cities"
            message="Add your first departure city to get started."
          />
        ) : (
          <FlatList
            data={cities}
            keyExtractor={c => c._id}
            contentContainerStyle={styles.list}
            onRefresh={refetch}
            refreshing={loading}
            renderItem={({ item }) => (
              <CityRow
                city={item}
                onEdit={openEditCity}
                onDelete={confirmDeleteCity}
                onBPAdd={openAddBP}
                onBPEdit={openEditBP}
                onBPDelete={confirmDeleteBP}
              />
            )}
          />
        )}
      </Screen>

      {/* ── FAB ── */}
      <Pressable
        onPress={openAddCity}
        style={[styles.fab, { bottom: insets.bottom + 24 }]}
      >
        <Plus size={22} color="#fff" />
      </Pressable>

      {/* ══════════ City Form Sheet ══════════ */}
      <BottomSheet
        visible={citySheet}
        onClose={() => setCitySheet(false)}
        title={editingCity ? 'Edit City' : 'Add New City'}
      >
        <FormField
          label="City Name *"
          value={cityForm.name}
          onChangeText={v => setCityForm(f => ({ ...f, name: v }))}
          placeholder="e.g. Pune"
        />
        <FormField
          label="State"
          value={cityForm.state}
          onChangeText={v => setCityForm(f => ({ ...f, state: v }))}
          placeholder="e.g. Maharashtra"
        />
        <View style={styles.sheetBtns}>
          <Pressable
            onPress={() => setCitySheet(false)}
            style={styles.cancelBtn}
          >
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={saveCity}
            disabled={creatingCity || updatingCity}
            style={[styles.saveBtn, (creatingCity || updatingCity) && { opacity: 0.6 }]}
          >
            <Text style={styles.saveBtnText}>
              {editingCity ? 'Save Changes' : 'Add City'}
            </Text>
          </Pressable>
        </View>
      </BottomSheet>

      {/* ══════════ Boarding Point Form Sheet ══════════ */}
      <BottomSheet
        visible={bpSheet}
        onClose={() => setBpSheet(false)}
        title={editingBP ? 'Edit Boarding Point' : 'Add Boarding Point'}
        subtitle={bpCityName || undefined}
      >
        <FormField
          label="Name *"
          value={bpForm.name}
          onChangeText={v => setBpForm(f => ({ ...f, name: v }))}
          placeholder="e.g. Swargate Bus Stop"
        />
        <FormField
          label="Google Maps Link"
          value={bpForm.googleMapLink}
          onChangeText={v => setBpForm(f => ({ ...f, googleMapLink: v }))}
          placeholder="https://maps.google.com/..."
          keyboardType="url"
          hint="Optional — customers can tap to navigate"
        />
        <View style={{ flexDirection: 'row', gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <FormField
              label="Latitude"
              value={bpForm.latitude}
              onChangeText={v => setBpForm(f => ({ ...f, latitude: v }))}
              placeholder="18.5204"
              keyboardType="decimal-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <FormField
              label="Longitude"
              value={bpForm.longitude}
              onChangeText={v => setBpForm(f => ({ ...f, longitude: v }))}
              placeholder="73.8567"
              keyboardType="decimal-pad"
            />
          </View>
        </View>
        <View style={styles.sheetBtns}>
          <Pressable
            onPress={() => setBpSheet(false)}
            style={styles.cancelBtn}
          >
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={saveBP}
            disabled={creatingBP || updatingBP}
            style={[styles.saveBtn, (creatingBP || updatingBP) && { opacity: 0.6 }]}
          >
            <Text style={styles.saveBtnText}>
              {editingBP ? 'Save Changes' : 'Add Point'}
            </Text>
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}

/* ─── Bottom-sheet styles ───────────────────────── */
const bs = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing[5],
    paddingTop: spacing[2],
    gap: spacing[1],
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: palette.slate[200],
    alignSelf: 'center',
    marginBottom: spacing[3],
  },
  title: {
    fontSize: typography.size.xl,
    fontWeight: typography.weight.bold,
    color: colors.text,
    marginBottom: spacing[1],
  },
  subtitle: {
    fontSize: typography.size.sm,
    color: colors.textMuted,
    marginBottom: spacing[3],
  },
});

/* ─── Form-field styles ─────────────────────────── */
const ff = StyleSheet.create({
  wrap:  { marginBottom: spacing[3] },
  label: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    color: colors.textMuted,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: 1.5,
    borderColor: colors.borderMuted,
    borderRadius: radius.lg,
    paddingHorizontal: spacing[3],
    paddingVertical: 11,
    fontSize: typography.size.base,
    color: colors.text,
    backgroundColor: palette.slate[50],
  },
  focused: { borderColor: palette.primary[500], backgroundColor: '#fff' },
  hint: {
    fontSize: typography.size['2xs'],
    color: colors.textSubtle,
    marginTop: 4,
  },
});

/* ─── Main styles ───────────────────────────────── */
const styles = StyleSheet.create({
  headerArea: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  list: {
    padding: spacing[4],
    paddingBottom: 100,
    gap: spacing[3],
  },

  /* ── city card ── */
  cityCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderMuted,
    overflow: 'hidden',
    ...shadow.xs,
  },
  cityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[4],
  },
  cityIconWrap: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: palette.primary[50],
    borderWidth: 1, borderColor: palette.primary[100],
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  cityName:  { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  cityState: { fontSize: typography.size.xs, color: colors.textMuted },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: palette.slate[50],
    borderWidth: 1, borderColor: colors.borderMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  iconBtnRed: { backgroundColor: palette.red[50], borderColor: palette.red[100] },

  /* expand toggle */
  expandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderMuted,
    backgroundColor: palette.primary[50],
  },
  expandText: {
    flex: 1,
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    color: palette.primary[700],
    letterSpacing: 0.2,
  },

  /* boarding points panel */
  bpPanel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderMuted,
    backgroundColor: palette.slate[50],
  },
  bpEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  bpEmptyText: { fontSize: typography.size.xs, color: colors.textSubtle, fontStyle: 'italic' },
  addFirstBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: spacing[3], paddingVertical: 6,
    backgroundColor: palette.primary[50],
    borderRadius: radius.full,
    borderWidth: 1, borderColor: palette.primary[200],
  },
  addFirstText: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: palette.primary[700] },

  /* BP row */
  bpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderMuted,
    gap: spacing[3],
  },
  bpDot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: palette.primary[400],
    flexShrink: 0,
  },
  bpName: { fontSize: typography.size.sm, fontWeight: typography.weight.medium, color: colors.text },
  mapLinkRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  mapLinkText: { fontSize: typography.size['2xs'], color: palette.primary[600] },
  bpCoords: { fontSize: typography.size['2xs'], color: colors.textSubtle, marginTop: 1 },
  bpActions: { flexDirection: 'row', gap: 4, flexShrink: 0 },

  /* add BP row */
  addBPRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  addBPRowText: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    color: palette.primary[600],
  },

  /* sheet buttons */
  sheetBtns: {
    flexDirection: 'row',
    gap: spacing[3],
    marginTop: spacing[2],
    paddingTop: spacing[4],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderMuted,
  },
  cancelBtn: {
    flex: 1, paddingVertical: 12, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.borderMuted,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: typography.size.base, color: colors.textMuted, fontWeight: typography.weight.medium },
  saveBtn: {
    flex: 2, paddingVertical: 12, borderRadius: radius.lg,
    backgroundColor: palette.primary[600],
    alignItems: 'center',
  },
  saveBtnText: { fontSize: typography.size.base, color: '#fff', fontWeight: typography.weight.bold },

  /* FAB */
  fab: {
    position: 'absolute',
    right: spacing[5],
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: palette.primary[600],
    alignItems: 'center', justifyContent: 'center',
    ...Platform.select({
      ios:     { shadowColor: palette.primary[800], shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 8 },
      android: { elevation: 8 },
    }),
  },
});
