/**
 * Admin — Trek detail (view + Edit / Delete + jump to departures)
 */
import { useQuery, useMutation } from '@apollo/client/react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CalendarDays, ChevronLeft, Clock, Eye, EyeOff, ListChecks, MapPin, Mountain, Package,
  Pencil, Trash2, TrendingUp, Users,
} from 'lucide-react-native';

import Card from '../../../src/components/ui/Card';
import { Skeleton } from '../../../src/components/ui/Skeleton';
import { useToast } from '../../../src/context/ToastContext';
import { GET_TREK, GET_TREKS } from '../../../src/graphql/queries';
import { DELETE_TREK, PUBLISH_TREK, UNPUBLISH_TREK } from '../../../src/graphql/mutations';
import { colors, difficultyColors, palette, radius, spacing, typography } from '../../../src/theme';
import { formatINR } from '../../../src/utils/format';

function Stat({ icon: Icon, label, value }) {
  return (
    <View style={styles.stat}>
      <Icon size={16} color={palette.primary[600]} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function TextBlock({ title, icon: Icon, body }) {
  if (!body) return null;
  return (
    <Card style={{ marginTop: spacing[3] }}>
      <View style={styles.blockHead}><Icon size={16} color={palette.primary[600]} /><Text style={styles.blockTitle}>{title}</Text></View>
      <Text style={styles.blockBody}>{body}</Text>
    </Card>
  );
}

export default function TrekDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { data, loading } = useQuery(GET_TREK, { variables: { id } });
  const [deleteTrek] = useMutation(DELETE_TREK, { refetchQueries: [{ query: GET_TREKS }] });
  const [publishTrek, { loading: publishing }] = useMutation(PUBLISH_TREK, { refetchQueries: [{ query: GET_TREKS }, { query: GET_TREK, variables: { id } }] });
  const [unpublishTrek, { loading: unpublishing }] = useMutation(UNPUBLISH_TREK, { refetchQueries: [{ query: GET_TREKS }, { query: GET_TREK, variables: { id } }] });

  const t = data?.getTrek;

  const togglePublish = async () => {
    try {
      if (t.isActive) { await unpublishTrek({ variables: { id } }); toast.success('Trek unpublished — hidden from customers'); }
      else { await publishTrek({ variables: { id } }); toast.success('Trek published — live for customers'); }
    } catch (e) { toast.error(e?.message || 'Could not update'); }
  };
  const img = t?.image || (t?.images && t.images[0]) || null;
  const c = difficultyColors[t?.difficulty] || difficultyColors.Moderate;

  const onDelete = () => {
    Alert.alert('Delete trek', `Delete "${t?.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteTrek({ variables: { id } }); toast.success('Trek deleted'); router.replace('/(admin)/treks'); }
        catch (e) { toast.error(e?.message || 'Could not delete'); }
      } },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* hero */}
      <View style={styles.hero}>
        {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" />
          : <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.primary[100], alignItems: 'center', justifyContent: 'center' }]}><Mountain size={48} color={palette.primary[400]} /></View>}
        <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.8)']} style={StyleSheet.absoluteFill} />
        <Pressable onPress={() => router.replace('/(admin)/treks')} style={[styles.backBtn, { top: insets.top + 8 }]} hitSlop={8}>
          <ChevronLeft size={22} color="#fff" />
        </Pressable>
        <View style={styles.heroContent}>
          {t?.difficulty ? <View style={[styles.diffBadge, { backgroundColor: c.bg }]}><Text style={[styles.diffText, { color: c.text }]}>{t.difficulty}</Text></View> : null}
          <Text style={styles.heroName}>{t?.name || 'Trek'}</Text>
          {t?.location ? <View style={styles.heroLoc}><MapPin size={12} color="rgba(255,255,255,0.9)" /><Text style={styles.heroLocText}>{t.location}</Text></View> : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[10] }}>
        {loading || !t ? (
          <Card><Skeleton height={120} /></Card>
        ) : (
          <>
            {/* Publish status banner */}
            <Pressable
              onPress={togglePublish}
              disabled={publishing || unpublishing}
              style={[styles.publishRow, { backgroundColor: t.isActive ? palette.primary[50] : palette.amber[50], borderColor: t.isActive ? palette.primary[200] : palette.amber[200] }]}
            >
              {t.isActive ? <Eye size={16} color={palette.primary[600]} /> : <EyeOff size={16} color={palette.amber[600]} />}
              <View style={{ flex: 1 }}>
                <Text style={[styles.publishTitle, { color: t.isActive ? palette.primary[700] : palette.amber[700] }]}>
                  {t.isActive ? 'Published — live for customers' : 'Unpublished — hidden'}
                </Text>
                <Text style={styles.publishHint}>Tap to {t.isActive ? 'unpublish' : 'publish'}</Text>
              </View>
              {(publishing || unpublishing) ? null : (
                <View style={[styles.publishToggle, t.isActive && styles.publishToggleOn]}>
                  <View style={[styles.publishKnob, t.isActive && styles.publishKnobOn]} />
                </View>
              )}
            </Pressable>

            {/* actions */}
            <View style={styles.actions}>
              <Pressable onPress={() => router.push(`/(admin)/treks/form?editId=${id}`)} style={[styles.aBtn, styles.edit]}>
                <Pencil size={15} color="#fff" /><Text style={styles.aLight}>Edit</Text>
              </Pressable>
              <Pressable onPress={() => router.push(`/(admin)/departures?trekId=${id}`)} style={[styles.aBtn, styles.dep]}>
                <CalendarDays size={15} color={palette.primary[700]} /><Text style={[styles.aText, { color: palette.primary[700] }]}>Departures</Text>
              </Pressable>
              <Pressable onPress={onDelete} style={[styles.aBtn, styles.del]}>
                <Trash2 size={15} color={palette.red[600]} /><Text style={[styles.aText, { color: palette.red[600] }]}>Delete</Text>
              </Pressable>
            </View>

            {/* stats */}
            <Card style={{ marginTop: spacing[3] }}>
              <View style={styles.statsRow}>
                <Stat icon={TrendingUp} label="from" value={formatINR(t.startFrom || t.price)} />
                <View style={styles.div} />
                <Stat icon={Clock} label="duration" value={t.duration || '—'} />
                <View style={styles.div} />
                <Stat icon={CalendarDays} label="batches" value={String(t.departureCount ?? 0)} />
                <View style={styles.div} />
                <Stat icon={Users} label="seats" value={String(t.seatsAvailable ?? t.totalDepartureSeats ?? 0)} />
              </View>
            </Card>

            {t.altitude || t.bestSeason ? (
              <Card style={{ marginTop: spacing[3] }}>
                {t.altitude ? <View style={styles.kv}><Text style={styles.k}>Altitude</Text><Text style={styles.v}>{t.altitude}</Text></View> : null}
                {t.bestSeason ? <View style={styles.kv}><Text style={styles.k}>Best season</Text><Text style={styles.v}>{t.bestSeason}</Text></View> : null}
                {t.trekCode ? <View style={styles.kv}><Text style={styles.k}>Code</Text><Text style={styles.v}>{t.trekCode}</Text></View> : null}
              </Card>
            ) : null}

            <TextBlock title="About" icon={Package} body={t.description} />
            <TextBlock title="Itinerary" icon={ListChecks} body={t.itinerary} />
            <TextBlock title="Things to carry" icon={ListChecks} body={t.thingsToCarry} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 230 },
  backBtn: { position: 'absolute', left: spacing[4], width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  heroContent: { position: 'absolute', left: spacing[4], right: spacing[4], bottom: spacing[4] },
  diffBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full, marginBottom: 6 },
  diffText: { fontSize: typography.size['2xs'], fontWeight: '800' },
  heroName: { fontSize: typography.size['2xl'], fontWeight: '800', color: '#fff' },
  heroLoc: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  heroLocText: { fontSize: typography.size.sm, color: 'rgba(255,255,255,0.9)' },

  publishRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[3], borderRadius: radius.lg, borderWidth: 1, marginBottom: spacing[3] },
  publishTitle: { fontSize: typography.size.sm, fontWeight: typography.weight.bold },
  publishHint: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 1 },
  publishToggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: colors.borderStrong, padding: 3, justifyContent: 'center' },
  publishToggleOn: { backgroundColor: palette.primary[500] },
  publishKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  publishKnobOn: { alignSelf: 'flex-end' },
  actions: { flexDirection: 'row', gap: spacing[2] },
  aBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: spacing[3], borderRadius: radius.lg, borderWidth: 1 },
  edit: { backgroundColor: palette.primary[600], borderColor: palette.primary[600] },
  dep: { backgroundColor: palette.primary[50], borderColor: palette.primary[200] },
  del: { backgroundColor: palette.red[50], borderColor: palette.red[200] },
  aLight: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: '#fff' },
  aText: { fontSize: typography.size.sm, fontWeight: typography.weight.bold },

  statsRow: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: 3 },
  statValue: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: colors.text },
  statLabel: { fontSize: 9, color: colors.textSubtle, fontWeight: typography.weight.medium },
  div: { width: StyleSheet.hairlineWidth, height: 32, backgroundColor: colors.borderMuted },

  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing[2] },
  k: { fontSize: typography.size.sm, color: colors.textMuted },
  v: { fontSize: typography.size.sm, color: colors.text, fontWeight: typography.weight.semibold },

  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing[2] },
  blockTitle: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  blockBody: { fontSize: typography.size.sm, color: colors.textMuted, lineHeight: 21 },
});
