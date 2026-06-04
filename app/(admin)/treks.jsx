/**
 * Admin — Treks catalogue (premium UI)
 *
 *  • Hero image with gradient + difficulty badge overlay
 *  • Name, location, altitude, best season
 *  • Stats strip: price · duration · departures · seats available
 *  • Search + Active/Inactive filter
 *  • Tap → jump to that trek's departures
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  CalendarDays, ChevronRight, Clock, Mountain, MapPin, Plus, TrendingUp, Users,
} from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import Pill from '../../src/components/ui/Pill';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { GET_TREKS } from '../../src/graphql/queries';
import { colors, difficultyColors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { formatINR } from '../../src/utils/format';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
];

function DiffBadge({ difficulty }) {
  const c = difficultyColors[difficulty] || difficultyColors.Moderate;
  if (!difficulty) return null;
  return (
    <View style={[styles.diffBadge, { backgroundColor: c.bg }]}>
      <View style={[styles.diffDot, { backgroundColor: c.dot }]} />
      <Text style={[styles.diffText, { color: c.text }]}>{difficulty}</Text>
    </View>
  );
}

function Stat({ icon: Icon, label, value, color }) {
  return (
    <View style={styles.stat}>
      <Icon size={13} color={color || colors.textSubtle} />
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function TrekCard({ t, onPress }) {
  const img = t.image || (t.images && t.images[0]) || null;
  const seats = t.seatsAvailable != null ? t.seatsAvailable : (t.totalDepartureSeats || 0);

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.94 }]}>
      {/* hero */}
      <View style={styles.hero}>
        {img ? (
          <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.primary[100], alignItems: 'center', justifyContent: 'center' }]}>
            <Mountain size={40} color={palette.primary[400]} />
          </View>
        )}
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.78)']} style={styles.heroGrad}>
          <View style={styles.heroTopRow}>
            <DiffBadge difficulty={t.difficulty} />
            {!t.isActive ? <View style={styles.inactivePill}><Text style={styles.inactiveText}>Inactive</Text></View> : null}
          </View>
          <Text style={styles.heroName} numberOfLines={1}>{t.name}</Text>
          <View style={styles.heroMeta}>
            {t.location ? (
              <View style={styles.heroMetaChip}><MapPin size={11} color="rgba(255,255,255,0.85)" /><Text style={styles.heroMetaText} numberOfLines={1}>{t.location}</Text></View>
            ) : null}
            {t.altitude ? (
              <View style={styles.heroMetaChip}><TrendingUp size={11} color="rgba(255,255,255,0.85)" /><Text style={styles.heroMetaText}>{t.altitude}</Text></View>
            ) : null}
          </View>
        </LinearGradient>
      </View>

      {/* stats */}
      <View style={styles.statsRow}>
        <Stat icon={TrendingUp} label="from" value={formatINR(t.startFrom || t.price)} color={palette.primary[600]} />
        <View style={styles.statDivider} />
        <Stat icon={Clock} label="duration" value={t.duration || '—'} />
        <View style={styles.statDivider} />
        <Stat icon={CalendarDays} label="batches" value={String(t.departureCount ?? 0)} />
        <View style={styles.statDivider} />
        <Stat icon={Users} label="seats" value={String(seats)} />
        <ChevronRight size={16} color={colors.textSubtle} style={{ marginLeft: 4 }} />
      </View>
    </Pressable>
  );
}

export default function TreksScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const { data, loading, refetch } = useQuery(GET_TREKS, {
    variables: { isActive: filter === 'all' ? null : filter === 'active' },
  });

  const all = data?.getTreks ?? [];
  const treks = useMemo(() => {
    if (!search.trim()) return all;
    const q = search.toLowerCase();
    return all.filter(t =>
      (t.name || '').toLowerCase().includes(q) ||
      (t.location || '').toLowerCase().includes(q));
  }, [all, search]);

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Treks" subtitle={`${treks.length} trek${treks.length !== 1 ? 's' : ''}`} back />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search trek or location…" />
        <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[3], paddingBottom: spacing[2] }}>
          {FILTERS.map(f => <Pill key={f.key} active={filter === f.key} onPress={() => setFilter(f.key)}>{f.label}</Pill>)}
        </View>
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={220} />)}</View>
      ) : treks.length === 0 ? (
        <EmptyState icon={Mountain} title="No treks" message="No treks match your search." />
      ) : (
        <FlatList
          data={treks}
          keyExtractor={t => t._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[4] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item }) => (
            <TrekCard t={item} onPress={() => router.push(`/(admin)/treks/${item._id}`)} />
          )}
        />
      )}

      <Pressable
        onPress={() => router.push('/(admin)/treks/form')}
        style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 24 }, pressed && { opacity: 0.9, transform: [{ scale: 0.96 }] }]}
      >
        <Plus size={24} color="#fff" />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, overflow: 'hidden', ...shadow.sm },
  hero: { height: 150, backgroundColor: palette.slate[100] },
  heroGrad: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', padding: spacing[3] },
  heroTopRow: { position: 'absolute', top: spacing[3], left: spacing[3], right: spacing[3], flexDirection: 'row', justifyContent: 'space-between' },
  diffBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full },
  diffDot: { width: 6, height: 6, borderRadius: 3 },
  diffText: { fontSize: typography.size['2xs'], fontWeight: '800' },
  inactivePill: { backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full },
  inactiveText: { fontSize: typography.size['2xs'], fontWeight: '700', color: '#fff' },
  heroName: { fontSize: typography.size.lg, fontWeight: '800', color: '#fff' },
  heroMeta: { flexDirection: 'row', gap: spacing[3], marginTop: 4 },
  heroMetaChip: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 180 },
  heroMetaText: { fontSize: typography.size['2xs'], color: 'rgba(255,255,255,0.9)' },

  statsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing[3], paddingHorizontal: spacing[3] },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: typography.size.xs, fontWeight: typography.weight.bold, color: colors.text },
  statLabel: { fontSize: 9, color: colors.textSubtle, fontWeight: typography.weight.medium },
  statDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: colors.borderMuted },
  fab: { position: 'absolute', right: spacing[5], width: 56, height: 56, borderRadius: 28, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center', shadowColor: palette.primary[600], shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
});
