import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest, formatInr, localToday } from '../api/client';

export function ExpensesScreen() {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [amount, setAmount] = useState('');
  const [desc, setDesc] = useState('');
  const [method, setMethod] = useState<'UPI' | 'Cash' | 'Card'>('UPI');

  const load = useCallback(async () => {
    const month = localToday().slice(0, 7);
    const [eRes, cRes] = await Promise.all([
      apiRequest<{ expenses: any[] }>(`/expenses?month=${month}`),
      apiRequest<{ categories: any[] }>('/categories'),
    ]);
    setExpenses(eRes.expenses);
    setCategories(cRes.categories);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addExpense() {
    if (!categories[0]) return;
    try {
      await apiRequest('/expenses', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: categories[0].id,
          amountRupees: Number(amount),
          date: localToday(),
          description: desc.trim(),
          paymentMethod: method,
        }),
      });
      setAmount('');
      setDesc('');
      load();
    } catch (err) {
      Alert.alert('Error', (err as Error).message);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.form}>
        <Text style={styles.title}>Expenses</Text>
        <TextInput style={styles.input} placeholder="Amount (INR)" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
        <TextInput style={styles.input} placeholder="Description" value={desc} onChangeText={setDesc} />
        <View style={styles.methodRow}>
          {(['UPI', 'Cash', 'Card'] as const).map((m) => (
            <Pressable key={m} onPress={() => setMethod(m)} style={[styles.methodBtn, method === m && styles.methodActive]}>
              <Text style={method === m ? styles.methodTextActive : styles.methodText}>{m}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable style={styles.saveBtn} onPress={addExpense}>
          <Text style={styles.saveText}>Save expense</Text>
        </Pressable>
      </View>

      <FlatList
        data={expenses}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View>
              <Text style={styles.rowTitle}>{item.description || item.categoryName}</Text>
              <Text style={styles.rowMeta}>{item.categoryName} · {item.paymentMethod} · {item.date}</Text>
            </View>
            <Text style={styles.rowAmount}>{formatInr(item.amountPaise)}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  form: { padding: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#E2E8F0', gap: 10 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  input: { height: 44, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12 },
  methodRow: { flexDirection: 'row', gap: 8 },
  methodBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
  methodActive: { backgroundColor: '#059669', borderColor: '#059669' },
  methodText: { color: '#334155', fontSize: 13 },
  methodTextActive: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  saveBtn: { height: 44, borderRadius: 10, backgroundColor: '#059669', alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#FFFFFF', fontWeight: '600' },
  row: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  rowMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
});
