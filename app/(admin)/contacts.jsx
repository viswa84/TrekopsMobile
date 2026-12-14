import { useState, useEffect, useCallback } from 'react';
import { FlatList, StyleSheet, Text, View, Linking, Pressable } from 'react-native';
import { Users, Phone, Mail, MapPin, Ban, MessageCircle } from 'lucide-react-native';
import { useRouter } from 'expo-router';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import Avatar from '../../src/components/ui/Avatar';
import { useAuth } from '../../src/context/AuthContext';
import { colors, palette, radius, spacing } from '../../src/theme';

export default function ContactsScreen() {
  const { token } = useAuth();
  const router = useRouter();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  
  const loadContacts = useCallback(async (isRefresh = false) => {
    if (!token) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    
    try {
      const res = await fetch(`${process.env.EXPO_PUBLIC_API_BASE_URL}/api/contacts`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setContacts(data.contacts || []);
    } catch (e) {
      console.warn('Failed to fetch contacts:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const filtered = contacts.filter(c => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (c.name || '').toLowerCase().includes(q) || 
           (c.phone || '').includes(q) || 
           (c.email || '').toLowerCase().includes(q) ||
           (c.city || '').toLowerCase().includes(q) ||
           (c.trek || '').toLowerCase().includes(q);
  });

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Contacts" subtitle="Synced from bookings & chat" back />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search name, phone, email…" />
        <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: spacing[2], marginBottom: spacing[2] }}>
          {filtered.length} contact{filtered.length === 1 ? '' : 's'}
        </Text>
      </View>

      {loading ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2, 3].map(i => <SkeletonCard key={i} height={100} />)}</View>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No contacts found" message="Try a different search term." />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(c, idx) => c.phone || String(idx)}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[3] }}
          onRefresh={() => loadContacts(true)}
          refreshing={refreshing}
          renderItem={({ item: c }) => (
            <View style={styles.card}>
              <View style={styles.header}>
                <Avatar name={c.name} size={40} />
                <View style={{ flex: 1, marginLeft: spacing[3] }}>
                  <Text style={styles.name}>{c.name || 'Unknown'}</Text>
                  {c.trek ? <Text style={styles.trek}>{c.trek}</Text> : null}
                </View>
                {c.optedOut ? (
                  <View style={styles.optOut}>
                    <Ban size={12} color={palette.amber[600]} />
                    <Text style={styles.optOutText}>Opted out</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.details}>
                {c.phone ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Pressable onPress={() => Linking.openURL(`tel:${c.phone}`)} style={styles.detailRow}>
                      <Phone size={14} color={colors.textMuted} />
                      <Text style={styles.detailText}>{c.phone}</Text>
                    </Pressable>
                    <Pressable onPress={() => router.push(`/(admin)/chat/${c.phone.replace(/\D/g, '')}`)} style={styles.chatBtn}>
                      <MessageCircle size={14} color={palette.primary[700]} />
                      <Text style={styles.chatBtnText}>Chat</Text>
                    </Pressable>
                  </View>
                ) : null}
                {c.email ? (
                  <View style={styles.detailRow}>
                    <Mail size={14} color={colors.textMuted} />
                    <Text style={styles.detailText}>{c.email}</Text>
                  </View>
                ) : null}
                {c.city ? (
                  <View style={styles.detailRow}>
                    <MapPin size={14} color={colors.textMuted} />
                    <Text style={styles.detailText}>{c.city}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing[3],
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  trek: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  optOut: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.amber[50],
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: radius.sm,
    gap: 4,
  },
  optOutText: {
    fontSize: 11,
    fontWeight: '600',
    color: palette.amber[600],
  },
  details: {
    gap: spacing[2],
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  detailText: {
    fontSize: 13,
    color: colors.textMuted,
  },
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.primary[50],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  chatBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.primary[700],
  }
});
