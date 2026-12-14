/**
 * Admin — AI Logs (bot conversation history)
 * GET /api/ai-logs?page=&limit=&rating=  ·  POST /api/ai-logs/:id/rate
 */
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal as RNModal, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bot, Sparkles, ThumbsDown, ThumbsUp, User2, X } from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import Pill from '../../src/components/ui/Pill';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import { aiLogs } from '../../src/lib/marketingApi';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { maskPhone } from '../../src/utils/format';

const RATINGS = [
  { key: 'all', label: 'All' },
  { key: 'good', label: '👍 Good' },
  { key: 'bad', label: '👎 Bad' },
  { key: 'unrated', label: 'Unrated' },
];

const providerColor = (p) => {
  const v = (p || '').toLowerCase();
  if (v.includes('gemini')) return palette.blue[600];
  if (v.includes('groq')) return palette.amber[600];
  if (v.includes('openai') || v.includes('gpt')) return palette.primary[600];
  return palette.slate[500];
};

function trunc(s, n) { if (!s) return ''; return s.length > n ? s.slice(0, n) + '…' : s; }

export default function AiLogsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [rating, setRating] = useState('all');
  const [logs, setLogs] = useState([]);
  const [counts, setCounts] = useState({ all: 0, good: 0, bad: 0, unrated: 0 });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [picked, setPicked] = useState(null);

  const fetchPage = async (p, reset = false) => {
    setLoading(true);
    try {
      const params = { page: p, limit: 20 };
      if (rating !== 'all') params.rating = rating;
      const r = await aiLogs.list(params);
      const items = r?.logs || r?.items || r || [];
      setLogs(reset ? items : [...logs, ...items]);
      setHasMore((items.length || 0) >= 20);
      setPage(p);
    } catch (e) { toast.error(e?.message || 'Could not load logs'); }
    finally { setLoading(false); }
  };

  const fetchCounts = async () => {
    try {
      const [a, g, b, u] = await Promise.all([
        aiLogs.list({ page: 1, limit: 1 }),
        aiLogs.list({ page: 1, limit: 1, rating: 'good' }),
        aiLogs.list({ page: 1, limit: 1, rating: 'bad' }),
        aiLogs.list({ page: 1, limit: 1, rating: 'unrated' }),
      ]);
      setCounts({ all: a?.total ?? 0, good: g?.total ?? 0, bad: b?.total ?? 0, unrated: u?.total ?? 0 });
    } catch {}
  };

  useEffect(() => { fetchPage(1, true); }, [rating]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fetchCounts(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rate = async (id, val) => {
    try {
      await aiLogs.rate(id, val);
      setLogs(l => l.map(x => x._id === id ? { ...x, rating: val } : x));
      if (picked?._id === id) setPicked({ ...picked, rating: val });
      toast.success(`Marked ${val}`);
      fetchCounts();
    } catch (e) { toast.error(e?.message || 'Could not rate'); }
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="AI Logs" subtitle="Bot conversation history & quality" back />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginBottom: spacing[3] }}>
          {RATINGS.map(r => (
            <Pill key={r.key} active={rating === r.key} onPress={() => setRating(r.key)}>
              {r.label} {counts[r.key] != null ? `(${counts[r.key]})` : ''}
            </Pill>
          ))}
        </View>
      </View>

      {loading && logs.length === 0 ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={120} />)}</View>
      ) : logs.length === 0 ? (
        <EmptyState icon={Bot} title="No AI logs" message="Bot conversations will appear here once customers chat." />
      ) : (
        <FlatList
          data={logs}
          keyExtractor={l => l._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[3] }}
          onEndReached={() => hasMore && !loading && fetchPage(page + 1)}
          onEndReachedThreshold={0.4}
          renderItem={({ item: l }) => {
            const pc = providerColor(l.provider);
            return (
              <Pressable onPress={() => setPicked(l)} style={({ pressed }) => [s.card, pressed && { opacity: 0.94 }]}>
                <View style={s.top}>
                  <View style={[s.providerBadge, { backgroundColor: pc + '18' }]}><Sparkles size={11} color={pc} /><Text style={[s.providerText, { color: pc }]}>{l.provider || 'AI'}</Text></View>
                  <Text style={s.time}>{l.createdAt ? new Date(l.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</Text>
                  {l.rating === 'good' ? <ThumbsUp size={13} color={palette.primary[600]} /> : l.rating === 'bad' ? <ThumbsDown size={13} color={palette.red[500]} /> : null}
                </View>
                <View style={s.msgRow}>
                  <User2 size={12} color={colors.textSubtle} />
                  <Text style={s.userMsg} numberOfLines={2}>{trunc(l.userMessage || l.prompt, 140)}</Text>
                </View>
                <View style={s.msgRow}>
                  <Bot size={12} color={palette.primary[600]} />
                  <Text style={s.botReply} numberOfLines={2}>{trunc(l.reply || l.response, 160)}</Text>
                </View>
                <View style={s.bottomRow}>
                  <Text style={s.phone}>{maskPhone(l.phone)}</Text>
                  <Text style={s.tokens}>{(l.promptTokens || 0)} / {(l.completionTokens || 0)} tokens</Text>
                </View>
              </Pressable>
            );
          }}
          ListFooterComponent={loading && logs.length ? <ActivityIndicator style={{ marginVertical: spacing[3] }} color={palette.primary[600]} /> : null}
        />
      )}

      {/* detail modal */}
      <RNModal visible={!!picked} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setPicked(null)}>
        <View style={d.root}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPicked(null)} />
          <View style={[d.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={d.handle} />
            <View style={d.headerRow}>
              <Text style={d.title}>AI Conversation</Text>
              <Pressable onPress={() => setPicked(null)} hitSlop={8} style={d.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            {picked ? (
              <ScrollView>
                <Text style={d.metaLine}>{maskPhone(picked.phone)} · {picked.provider || 'AI'} · {picked.createdAt ? new Date(picked.createdAt).toLocaleString() : ''}</Text>
                <Text style={d.section}>User Message</Text>
                <View style={d.msgBox}><Text style={d.msgText}>{picked.userMessage || picked.prompt || '—'}</Text></View>
                <Text style={d.section}>AI Reply</Text>
                <View style={[d.msgBox, { backgroundColor: palette.primary[50] }]}><Text style={d.msgText}>{picked.reply || picked.response || '—'}</Text></View>
                <Text style={d.section}>Tokens</Text>
                <Text style={d.metaLine}>{picked.promptTokens || 0} prompt · {picked.completionTokens || 0} completion</Text>

                <Text style={d.section}>Rate this reply</Text>
                <View style={{ flexDirection: 'row', gap: spacing[2] }}>
                  <Pressable onPress={() => rate(picked._id, 'good')} style={[d.rateBtn, picked.rating === 'good' && { backgroundColor: palette.primary[50], borderColor: palette.primary[400] }]}>
                    <ThumbsUp size={16} color={palette.primary[600]} /><Text style={d.rateText}>Good</Text>
                  </Pressable>
                  <Pressable onPress={() => rate(picked._id, 'bad')} style={[d.rateBtn, picked.rating === 'bad' && { backgroundColor: palette.red[50], borderColor: palette.red[300] }]}>
                    <ThumbsDown size={16} color={palette.red[500]} /><Text style={d.rateText}>Bad</Text>
                  </Pressable>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </RNModal>
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[3], gap: spacing[2], ...shadow.xs },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  providerBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.full },
  providerText: { fontSize: 9, fontWeight: '800' },
  time: { flex: 1, fontSize: typography.size['2xs'], color: colors.textSubtle },
  msgRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  userMsg: { flex: 1, fontSize: typography.size.xs, color: colors.text, lineHeight: 17 },
  botReply: { flex: 1, fontSize: typography.size.xs, color: colors.textMuted, lineHeight: 17 },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderMuted, paddingTop: spacing[2], marginTop: 4 },
  phone: { fontSize: 10, color: colors.textSubtle, fontFamily: 'monospace' },
  tokens: { fontSize: 10, color: colors.textSubtle, fontWeight: typography.weight.medium },
});

const d = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '85%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  metaLine: { fontSize: typography.size['2xs'], color: colors.textMuted, marginBottom: spacing[1] },
  section: { fontSize: typography.size.xs, fontWeight: typography.weight.bold, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[3], marginBottom: spacing[1] },
  msgBox: { padding: spacing[3], backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  msgText: { fontSize: typography.size.sm, color: colors.text, lineHeight: 20 },
  rateBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing[3], borderRadius: radius.lg, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  rateText: { fontSize: typography.size.sm, fontWeight: '700', color: colors.text },
});
