import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else if (mode === 'register') {
        await register(name.trim(), email.trim(), password);
      } else {
        const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        });
        Alert.alert('Password Reset', res.message);
        setMode('login');
      }
    } catch (err) {
      Alert.alert('Error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.brand}>SpendMate</Text>
        <Text style={styles.subtitle}>
          {mode === 'login' ? 'Sign in to your account' : mode === 'register' ? 'Create your account' : 'Reset password'}
        </Text>

        {mode === 'register' && (
          <TextInput
            style={styles.input}
            placeholder="Full name"
            value={name}
            onChangeText={setName}
          />
        )}
        <TextInput
          style={styles.input}
          placeholder="Email address"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
        {mode !== 'forgot' && (
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
        )}

        <Pressable style={styles.button} onPress={handleSubmit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Send reset request'}</Text>}
        </Pressable>

        <View style={styles.links}>
          {mode !== 'register' && (
            <Pressable onPress={() => setMode('register')}>
              <Text style={styles.linkText}>Create account</Text>
            </Pressable>
          )}
          {mode === 'login' && (
            <Pressable onPress={() => setMode('forgot')}>
              <Text style={styles.linkText}>Forgot password?</Text>
            </Pressable>
          )}
          {mode !== 'login' && (
            <Pressable onPress={() => setMode('login')}>
              <Text style={styles.linkText}>Back to sign in</Text>
            </Pressable>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, borderWidth: 1, borderColor: '#E2E8F0', gap: 12 },
  brand: { fontSize: 28, fontWeight: '700', color: '#059669' },
  subtitle: { fontSize: 14, color: '#475569', marginBottom: 8 },
  input: { height: 48, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 14, backgroundColor: '#FFFFFF' },
  button: { height: 48, borderRadius: 12, backgroundColor: '#059669', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  linkText: { color: '#059669', fontSize: 13, fontWeight: '500' },
});
