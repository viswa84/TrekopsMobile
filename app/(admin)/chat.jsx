import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Clock, MessageSquare, Sparkles, UserCog } from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import Avatar from '../../src/components/ui/Avatar';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useSocket } from '../../src/context/SocketContext';
import { GET_CHATS } from '../../src/graphql/queries';
import {
  LEAD_CONFIG, LEAD_TABS, leadStatusOf, windowIsOpen, windowMsRemaining, fmtWindowLeft,
} from '../../src/lib/leads';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { relativeTime, maskPhone } from '../../src/utils/format';

export default function ChatListScreen() {
  const router = useRouter();
  const { socket } = useSocket();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');
  const { data, loading, refetch } = useQuery(GET_CHATS, { fetchPolicy: 'cache-and-network' });

  useEffect(() => {
    if (!socket) return;
    const onNew = () => refetch();
    socket.on('newMessage', onNew);
    socket.on('messageStatusUpdate', onNew);
    return () => { socket.off('newMessage', onNew); socket.off('messageStatusUpdate', onNew); };
  }, [socket, refetch]);

  const all = data?.getChats ?? [];

  // counts per tab
  const counts = useMemo(() => {
    const now = Date.now();
    const c = { all: all.length, window: 0, needs_reply: 0, contacted: 0, follow_up: 0, done: 0 };
    all.forEach(x => {
      if (windowIsOpen(x, now)) c.window += 1;
      const s = leadStatusOf(x);
      if (s && c[s] != null) c[s] += 1;
    });
    return c;
  }, [all]);

  const chats = useMemo(() => {
    const now = Date.now();
    let list = all;
    if (tab === 'window') list = list.filter(c => windowIsOpen(c, now));
    else if (tab !== 'all') list = list.filter(c => leadStatusOf(c) === tab);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(c => (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q));
    }
    return list;
  }, [all, tab, search]);

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Support Chat" subtitle="WhatsApp conversations" />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search conversations…" />
        <ScrollView
          horizontal showsHorizontalScrollIndicator={false}
          style={{ marginTop: spacing[3], marginHorizontal: -spacing[4] }}
          contentContainerStyle={{ paddingHorizontal: spacing[4], gap: spacing[2], paddingBottom: spacing[2] }}
        >
          {LEAD_TABS.map(t => {
            const on = tab === t.key;
            const n = counts[t.key] ?? 0;
            return (
              <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.tab, on && styles.tabOn]}>
                <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.label}</Text>
                <View style={[styles.tabCount, on && styles.tabCountOn]}>
                  <Text style={[styles.tabCountText, on && styles.tabCountTextOn]}>{n}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2, 3].map(i => <SkeletonCard key={i} height={80} />)}</View>
      ) : chats.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No conversations" message="Conversations matching this filter will appear here." />
      ) : (
        <FlatList
          data={chats}
          keyExtractor={c => c.phone}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[2] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item }) => <ChatRow chat={item} onPress={() => router.push(`/(admin)/chat/${item.phone}`)} />}
        />
      )}
    </Screen>
  );
}

function ChatRow({ chat, onPress }) {
  const status = leadStatusOf(chat);
  const cfg = status ? LEAD_CONFIG[status] : null;
  const winMs = windowMsRemaining(chat);
  const winOpen = winMs > 0;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.95 }]}>
      <View>
        <Avatar name={chat.name || chat.phone} size={48} />
        {cfg ? <View style={[styles.statusDot, { backgroundColor: cfg.dot }]} /> : null}
      </View>
      <View style={{ flex: 1, marginLeft: spacing[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <Text style={styles.name} numberOfLines={1}>{chat.name || maskPhone(chat.phone)}</Text>
          {chat.aiEnabled ? (
            <View style={styles.aiBadge}><Sparkles size={10} color={palette.purple[700]} /><Text style={styles.aiText}>AI</Text></View>
          ) : null}
          {chat.assignedGuideName ? <UserCog size={12} color={palette.primary[500]} /> : null}
        </View>
        <Text style={styles.message} numberOfLines={1}>{chat.lastMessage || 'No messages yet'}</Text>
        <View style={styles.metaRow}>
          {cfg ? (
            <View style={[styles.leadChip, { backgroundColor: cfg.bg }]}>
              <Text style={[styles.leadText, { color: cfg.text }]}>{cfg.label}</Text>
            </View>
          ) : null}
          {status === 'follow_up' && chat.followUpAt ? (
            <Text style={styles.followUp}>· {new Date(chat.followUpAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</Text>
          ) : null}
          {winOpen ? (
            <View style={styles.winChip}>
              <Clock size={9} color={palette.primary[600]} />
              <Text style={styles.winText}>{fmtWindowLeft(winMs)}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={styles.time}>{relativeTime(chat.lastMessageTime)}</Text>
        {chat.messageCount ? (
          <View style={styles.count}><Text style={styles.countText}>{chat.messageCount > 99 ? '99+' : chat.messageCount}</Text></View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  tabOn: { backgroundColor: palette.primary[600], borderColor: palette.primary[600] },
  tabText: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted },
  tabTextOn: { color: '#fff' },
  tabCount: { minWidth: 18, paddingHorizontal: 5, height: 18, borderRadius: 9, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  tabCountOn: { backgroundColor: 'rgba(255,255,255,0.25)' },
  tabCountText: { fontSize: 10, fontWeight: '800', color: colors.textMuted },
  tabCountTextOn: { color: '#fff' },

  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[3], ...shadow.xs },
  statusDot: { position: 'absolute', top: -1, right: -1, width: 13, height: 13, borderRadius: 7, borderWidth: 2, borderColor: colors.bgElevated },
  name: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text, flexShrink: 1 },
  message: { fontSize: typography.size.sm, color: colors.textMuted, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  leadChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.full },
  leadText: { fontSize: 9, fontWeight: '800' },
  followUp: { fontSize: typography.size['2xs'], color: colors.textMuted },
  winChip: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full, backgroundColor: palette.primary[50] },
  winText: { fontSize: 9, fontWeight: '700', color: palette.primary[600] },
  time: { fontSize: typography.size['2xs'], color: colors.textSubtle },
  count: { minWidth: 18, paddingHorizontal: 6, height: 18, borderRadius: 9, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: typography.size['2xs'], color: '#fff', fontWeight: typography.weight.bold },
  aiBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: palette.purple[50], paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  aiText: { fontSize: 9, fontWeight: '800', color: palette.purple[700] },
});
