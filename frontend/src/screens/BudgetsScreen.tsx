import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { apiRequest, formatInr, localToday } from '../api/client';

export function BudgetsScreen() {
  const [summaries, setSummaries] = useState<any[]>([]);

  const load = useCallback(async () => {
    const today = localToday();
    const res = await apiRequest<{ summaries: any[] }>(`/budgets?date=${today}&month=${today.slice(0, 7)}&today=${today}`);
    setSummaries(res.summaries);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Budgets</Text>
      <FlatList
        data={summaries}
        keyExtractor={(item) => item.categoryId}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        renderItem={({ item }) => {
          const isOver = item.dailyStatus === 'over' || item.monthlyStatus === 'over';
          return (
            <View style={[styles.card, isOver && styles.cardOver]}>
              <Text style={[styles.catName, isOver && { color: '#991B1B' }]}>{item.categoryName}</Text>
              <Text style={styles.meta}>Today: {formatInr(item.todaySpentPaise)}{item.dailyLimitPaise ? ` / ${formatInr(item.dailyLimitPaise)}` : ''}</Text>
              <Text style={styles.meta}>Month: {formatInr(item.monthSpentPaise)}{item.monthlyLimitPaise ? ` / ${formatInr(item.monthlyLimitPaise)}` : ''}</Text>
              {item.warningMessage && <Text style={styles.warning}>{item.warningMessage}</Text>}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', paddingHorizontal: 16, paddingTop: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', gap: 4 },
  cardOver: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  catName: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  meta: { fontSize: 13, color: '#475569' },
  warning: { fontSize: 12, color: '#B91C1C', fontWeight: '500', marginTop: 4 },
});
