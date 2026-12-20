import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest, formatInr } from '../api/client';

export function GroupsScreen() {
  const [groups, setGroups] = useState<any[]>([]);
  const [newName, setNewName] = useState('');

  const load = useCallback(async () => {
    const res = await apiRequest<{ groups: any[] }>('/groups');
    setGroups(res.groups);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createGroup() {
    if (!newName.trim()) return;
    try {
      await apiRequest('/groups', { method: 'POST', body: JSON.stringify({ name: newName.trim() }) });
      setNewName('');
      load();
    } catch (err) {
      Alert.alert('Error', (err as Error).message);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Groups</Text>
        <View style={styles.row}>
          <TextInput style={styles.input} placeholder="New group name" value={newName} onChangeText={setNewName} />
          <Pressable style={styles.addBtn} onPress={createGroup}>
            <Text style={styles.addText}>Create</Text>
          </Pressable>
        </View>
      </View>
      <FlatList
        data={groups}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.meta}>{item.memberCount} members · Code {item.inviteCode}</Text>
            <Text style={styles.meta}>Outstanding: {formatInr(item.totalOutstandingPaise)}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { padding: 16, gap: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#E2E8F0' },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  row: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, height: 42, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12 },
  addBtn: { paddingHorizontal: 16, borderRadius: 10, backgroundColor: '#059669', justifyContent: 'center' },
  addText: { color: '#FFFFFF', fontWeight: '600' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', gap: 4 },
  name: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  meta: { fontSize: 12, color: '#64748B' },
});
