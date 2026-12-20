import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Pencil,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import {
  GroupDetail,
  GroupExpenseView,
  GroupListItem,
  GroupPaymentMethod,
  GroupSplitView,
} from '../types.ts';
import {
  formatInr,
  formatShortDate,
  generateIdempotencyKey,
  getLocalTodayStr,
  paiseToRupeesInput,
} from '../utils/format.ts';

interface GroupsViewProps {
  onGlobalRefresh: () => void;
}

const GROUP_METHODS: GroupPaymentMethod[] = ['UPI', 'Cash', 'Card', 'Bank Transfer'];

export function GroupsView({ onGlobalRefresh }: GroupsViewProps) {
  const [groups, setGroups] = useState<GroupListItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modals
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');

  const [showJoinGroup, setShowJoinGroup] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const [showAddMember, setShowAddMember] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');

  const [showAddExpense, setShowAddExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<GroupExpenseView | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState('');
  const [expPaidBy, setExpPaidBy] = useState('');
  const [expSplitType, setExpSplitType] = useState<'equal' | 'custom'>('equal');
  const [expParticipants, setExpParticipants] = useState<string[]>([]);
  const [customShares, setCustomShares] = useState<Record<string, string>>({});

  // Payment workflow modal
  const [payingContext, setPayingContext] = useState<{
    expense: GroupExpenseView;
    split: GroupSplitView;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<GroupPaymentMethod>('UPI');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payMode, setPayMode] = useState<'claim' | 'verified'>('claim');
  const [payConfirmed, setPayConfirmed] = useState(false);
  const [payKey, setPayKey] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Review confirmation
  const [reviewingPaymentId, setReviewingPaymentId] = useState<string | null>(null);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);

  const loadGroups = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{ groups: GroupListItem[] }>('/groups');
      setGroups(Array.isArray(res?.groups) ? res.groups : []);
    } catch (err) {
      setError((err as Error).message || 'Could not load groups.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadGroupDetail = useCallback(async (groupId: string) => {
    setLoadingDetail(true);
    try {
      const res = await apiRequest<GroupDetail>(`/groups/${groupId}`);
      setDetail(res);
    } catch (err) {
      setError((err as Error).message || 'Could not load group details.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    if (selectedGroupId) {
      loadGroupDetail(selectedGroupId);
    }
  }, [selectedGroupId, loadGroupDetail]);

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ group: { id: string } }>('/groups', {
        method: 'POST',
        body: JSON.stringify({ name: newGroupName.trim(), description: newGroupDesc.trim() }),
      });
      setNewGroupName('');
      setNewGroupDesc('');
      setShowCreateGroup(false);
      await loadGroups();
      setSelectedGroupId(res.group.id);
      onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinGroup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ group: { id: string; name: string } }>('/groups/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: joinCode.trim() }),
      });
      setJoinCode('');
      setShowJoinGroup(false);
      setNotice(`Joined group "${res.group.name}".`);
      await loadGroups();
      setSelectedGroupId(res.group.id);
      onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${detail.group.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ name: memberName.trim(), email: memberEmail.trim() }),
      });
      setMemberName('');
      setMemberEmail('');
      setShowAddMember(false);
      setNotice('Member added to group.');
      await loadGroupDetail(detail.group.id);
      await loadGroups();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function openAddExpense() {
    if (!detail) return;
    setError(null);
    setEditingExpense(null);
    setExpTitle('');
    setExpDesc('');
    setExpAmount('');
    setExpDate('');
    setExpPaidBy(detail.currentMember.id);
    setExpSplitType('equal');
    const allIds = detail.members.map((m) => m.id);
    setExpParticipants(allIds);
    const initialShares: Record<string, string> = {};
    for (const id of allIds) initialShares[id] = '';
    setCustomShares(initialShares);
    setShowAddExpense(true);
  }

  function openEditExpense(exp: GroupExpenseView) {
    if (!detail) return;
    setError(null);
    setEditingExpense(exp);
    setExpTitle(exp.title);
    setExpDesc(exp.description || '');
    setExpAmount(paiseToRupeesInput(exp.amountPaise));
    setExpDate(exp.date);
    setExpPaidBy(exp.paidByMemberId);
    setExpSplitType(exp.splitType);
    const participantIds = exp.splits.map((s) => s.memberId);
    setExpParticipants(participantIds);
    const initialShares: Record<string, string> = {};
    for (const m of detail.members) {
      const existingSplit = exp.splits.find((s) => s.memberId === m.id);
      initialShares[m.id] = existingSplit ? paiseToRupeesInput(existingSplit.sharePaise) : '';
    }
    setCustomShares(initialShares);
    setShowAddExpense(true);
  }

  function toggleParticipant(memberId: string) {
    setExpParticipants((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  }

  async function handleCreateGroupExpense(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    const amountNum = Number(expAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError('Enter a valid expense amount greater than ₹0.');
      return;
    }
    if (expParticipants.length === 0) {
      setError('Select at least one participant.');
      return;
    }
    if (!expDate) {
      setError('Select a date.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        title: expTitle.trim(),
        description: expDesc.trim(),
        amountRupees: amountNum,
        date: expDate,
        paidByMemberId: expPaidBy,
        splitType: expSplitType,
        participantMemberIds: expParticipants,
        customShares:
          expSplitType === 'custom'
            ? expParticipants.map((id) => ({
                memberId: id,
                amountRupees: Number(customShares[id] || 0),
              }))
            : undefined,
      };
      if (editingExpense) {
        await apiRequest(`/groups/${detail.group.id}/expenses/${editingExpense.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest(`/groups/${detail.group.id}/expenses`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowAddExpense(false);
      setEditingExpense(null);
      setNotice(
        editingExpense
          ? 'Shared bill updated and splits recalculated.'
          : 'Group expense added and split calculated.'
      );
      await loadGroupDetail(detail.group.id);
      await loadGroups();
      onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function openPaymentModal(expense: GroupExpenseView, split: GroupSplitView) {
    if (!detail) return;
    setError(null);
    setNotice(null);
    const canVerify =
      detail.currentMember.id === expense.paidByMemberId ||
      detail.currentMember.role === 'admin';
    setPayingContext({ expense, split });
    setPayAmount(paiseToRupeesInput(split.remainingPaise));
    setPayMethod('UPI');
    setPayRef('');
    setPayNote('');
    setPayMode(canVerify ? 'verified' : 'claim');
    setPayConfirmed(false);
    setPayKey(generateIdempotencyKey());
  }

  async function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    if (!detail || !payingContext) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${detail.group.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          splitId: payingContext.split.id,
          amountRupees: Number(payAmount),
          method: payMethod,
          referenceId: payRef.trim(),
          note: payNote.trim(),
          mode: payMode,
          confirmationAcknowledged: payConfirmed,
          idempotencyKey: payKey,
        }),
      });
      setPayingContext(null);
      setNotice(
        payMode === 'verified'
          ? 'Payment verified and balance updated.'
          : 'Payment claim submitted for verification. Balance updates once verified by the recipient.'
      );
      await loadGroupDetail(detail.group.id);
      await loadGroups();
      onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReviewPayment(paymentId: string, action: 'verify' | 'reject') {
    if (!detail) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${detail.group.id}/payments/${paymentId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          confirmationAcknowledged: action === 'verify' ? reviewConfirmed : undefined,
        }),
      });
      setReviewingPaymentId(null);
      setReviewConfirmed(false);
      setNotice(action === 'verify' ? 'Payment verified and deducted from balance.' : 'Payment claim rejected.');
      await loadGroupDetail(detail.group.id);
      await loadGroups();
      onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyInviteCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setNotice(`Invite code ${code} copied.`);
    } catch {
      setNotice(`Invite code: ${code}`);
    }
  }

  // ---------- GROUP LIST VIEW ----------
  if (!selectedGroupId) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Group expenses
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Split shared bills equally or with custom shares, and verify every payment.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowJoinGroup(true);
              }}
              className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium whitespace-nowrap"
            >
              Join by code
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowCreateGroup(true);
              }}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>New group</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {loadingList ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
            <Users className="h-8 w-8 text-slate-400 mx-auto" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No groups yet
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Create a group for roommates, trips, or office lunches, or join an existing group using an invite code.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateGroup(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              <span>Create first group</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setSelectedGroupId(g.id);
                }}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 dark:hover:border-emerald-600/60 rounded-2xl p-5 space-y-4 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                      {g.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {g.memberCount} members · {g.expenseCount} bills · Code {g.inviteCode}
                    </p>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap ${
                      g.myNetBalancePaise < 0
                        ? 'text-red-600 dark:text-red-400'
                        : g.myNetBalancePaise > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {g.myNetBalancePaise > 0 ? `+${formatInr(g.myNetBalancePaise)}` : formatInr(g.myNetBalancePaise)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Total spent</p>
                    <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                      {formatInr(g.totalExpensePaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Outstanding</p>
                    <p className={`font-mono tabular-nums font-semibold mt-0.5 ${g.totalOutstandingPaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                      {formatInr(g.totalOutstandingPaise)}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Create Group Modal */}
        {showCreateGroup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
            <form onSubmit={handleCreateGroup} className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Create group
              </h2>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Group name</label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g. Goa Trip or Office Lunch"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Description (optional)</label>
                <input
                  maxLength={200}
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Shared meals and stay"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowCreateGroup(false)} className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                  {submitting ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Join Group Modal */}
        {showJoinGroup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
            <form onSubmit={handleJoinGroup} className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Join group
              </h2>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Invite code</label>
                <input
                  required
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. A1B2C3"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 font-mono uppercase text-sm"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowJoinGroup(false)} className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                  {submitting ? 'Joining...' : 'Join'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ---------- GROUP DETAIL VIEW ----------
  const pendingPayments = Array.isArray(detail?.payments)
    ? detail.payments.filter((p) => p.status === 'pending_verification')
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSelectedGroupId(null);
              setDetail(null);
              setError(null);
              setNotice(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All groups</span>
          </button>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {detail?.group.name || 'Loading group...'}
          </h1>
          {detail && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{detail.members.length} members</span>
              <span>·</span>
              <button
                type="button"
                onClick={() => copyInviteCode(detail.group.inviteCode)}
                className="inline-flex items-center gap-1 font-mono text-slate-700 dark:text-slate-300 hover:underline"
              >
                <span>Code: {detail.group.inviteCode}</span>
                <Copy className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {detail && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowAddMember(true);
              }}
              className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add member</span>
            </button>
            <button
              type="button"
              onClick={openAddExpense}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Add bill</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loadingDetail || !detail ? (
        <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total group spend</p>
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white">
                {formatInr(detail.summary.totalExpensePaise)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total outstanding</p>
              <p className={`font-mono tabular-nums text-xl font-semibold ${detail.summary.totalOutstandingPaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                {formatInr(detail.summary.totalOutstandingPaise)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pending verification</p>
              <p className="font-mono tabular-nums text-xl font-semibold text-amber-700 dark:text-amber-400">
                {formatInr(detail.summary.totalPendingVerificationPaise)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">Your net balance</p>
              {(() => {
                const me = detail.summary.members.find((m) => m.memberId === detail.currentMember.id);
                const net = me?.netBalancePaise || 0;
                return (
                  <p className={`font-mono tabular-nums text-xl font-semibold ${net < 0 ? 'text-red-600 dark:text-red-400' : net > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                    {net > 0 ? `+${formatInr(net)}` : formatInr(net)}
                  </p>
                );
              })()}
            </div>
          </div>

          {/* Pending Verification Queue */}
          {pendingPayments.length > 0 && (
            <section className="rounded-2xl border border-amber-300 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 p-5 space-y-3">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4" />
                <span>Payments awaiting verification ({pendingPayments.length})</span>
              </div>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                These claims do not reduce outstanding balances until verified by the recipient or a group admin.
              </p>
              <div className="divide-y divide-amber-200/80 dark:divide-amber-900/50">
                {pendingPayments.map((p) => {
                  const canVerify =
                    detail.currentMember.id === p.toMemberId ||
                    detail.currentMember.role === 'admin';
                  const isReviewing = reviewingPaymentId === p.id;
                  return (
                    <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="text-sm">
                        <span className="font-semibold text-slate-900 dark:text-white">{p.fromMemberName}</span>
                        <span className="text-slate-600 dark:text-slate-400"> → {p.toMemberName} · </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {formatInr(p.amountPaise)}
                        </span>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {p.method}
                          {p.referenceId ? ` · Ref: ${p.referenceId}` : ''}
                          {p.note ? ` · ${p.note}` : ''}
                        </p>
                      </div>

                      {canVerify ? (
                        isReviewing ? (
                          <div className="flex flex-col sm:items-end gap-2">
                            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                              <input
                                type="checkbox"
                                checked={reviewConfirmed}
                                onChange={(e) => setReviewConfirmed(e.target.checked)}
                              />
                              I confirm receipt of {formatInr(p.amountPaise)}
                            </label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!reviewConfirmed || submitting}
                                onClick={() => handleReviewPayment(p.id, 'verify')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => handleReviewPayment(p.id, 'reject')}
                                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                              >
                                Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewingPaymentId(null);
                                  setReviewConfirmed(false);
                                }}
                                className="px-2 py-1 text-xs text-slate-600 dark:text-slate-400"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingPaymentId(p.id);
                              setReviewConfirmed(false);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap"
                          >
                            Review payment
                          </button>
                        )
                      ) : (
                        <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                          Waiting for {p.toMemberName}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Settlement Summary Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Member settlement summary
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Member</th>
                    <th className="py-3 px-4 text-right">Paid upfront</th>
                    <th className="py-3 px-4 text-right">Own share</th>
                    <th className="py-3 px-4 text-right">Still owes</th>
                    <th className="py-3 px-5 text-right">Net balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {detail.summary.members.map((m) => (
                    <tr key={m.memberId}>
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {m.name}
                          {m.memberId === detail.currentMember.id ? ' (You)' : ''}
                        </p>
                        {m.email && <p className="text-xs text-slate-500 dark:text-slate-400">{m.email}</p>}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatInr(m.totalPaidUpfrontPaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatInr(m.totalOwnSharePaise)}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-medium ${m.totalOwedPaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                        {formatInr(m.totalOwedPaise)}
                      </td>
                      <td className={`py-3 px-5 text-right font-mono tabular-nums font-semibold ${m.netBalancePaise > 0 ? 'text-emerald-700 dark:text-emerald-400' : m.netBalancePaise < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                        {m.netBalancePaise > 0 ? `+${formatInr(m.netBalancePaise)}` : formatInr(m.netBalancePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Group Expenses & Split Status */}
          <div className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Shared bills ({detail.expenses.length})
            </h2>

            {detail.expenses.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No shared bills yet. Add a bill to calculate each member’s share.
              </div>
            ) : (
              detail.expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {exp.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Paid by {exp.paidByName} · {formatShortDate(exp.date)} · {exp.splitType === 'equal' ? 'Equal split' : 'Custom split'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                        {formatInr(exp.amountPaise)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditExpense(exp)}
                        aria-label={`Edit ${exp.title}`}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {exp.splits.map((s) => (
                      <div key={s.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {s.memberName}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                            {s.isPayer
                              ? `Paid ${formatInr(exp.amountPaise)} · own share ${formatInr(s.sharePaise)}`
                              : s.status === 'paid'
                              ? `Paid ${formatInr(s.sharePaise)}`
                              : s.status === 'partial'
                              ? `Partial: paid ${formatInr(s.verifiedPaidPaise)}, owes ${formatInr(s.remainingPaise)}`
                              : s.status === 'pending_verification'
                              ? `Pending verification (${formatInr(s.pendingClaimPaise)}) · owes ${formatInr(s.remainingPaise)}`
                              : `Not paid · owes ${formatInr(s.remainingPaise)}`}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`text-xs font-semibold whitespace-nowrap ${
                              s.isPayer || s.status === 'paid'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : s.status === 'pending_verification'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {s.isPayer
                              ? 'Payer (Settled)'
                              : s.status === 'paid'
                              ? 'Paid'
                              : s.status === 'partial'
                              ? 'Partial'
                              : s.status === 'pending_verification'
                              ? 'Pending verification'
                              : 'Not paid'}
                          </span>
                          {!s.isPayer && s.remainingPaise > 0 && (
                            <button
                              type="button"
                              onClick={() => openPaymentModal(exp, s)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                            >
                              Update payment
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Payment History */}
          {detail.payments.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Payment history
                </h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {detail.payments.map((p) => (
                  <div key={p.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-white">{p.fromMemberName}</span>
                      <span className="text-slate-500 dark:text-slate-400"> paid </span>
                      <span className="font-medium text-slate-900 dark:text-white">{p.toMemberName}</span>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {p.method}
                        {p.referenceId ? ` · Ref ${p.referenceId}` : ''}
                        {' · '}
                        {new Date(p.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-semibold ${
                          p.status === 'verified'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : p.status === 'rejected'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {p.status === 'verified'
                          ? 'Verified'
                          : p.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending verification'}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatInr(p.amountPaise)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Add Member Modal */}
      {showAddMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddMember} className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Add group member
            </h2>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Name</label>
              <input
                required
                minLength={2}
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="e.g. Priya Nair"
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Email (optional)</label>
              <input
                type="email"
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="priya@example.com"
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                If they register with this email later, they automatically gain access to this group.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setShowAddMember(false)} className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                {submitting ? 'Adding...' : 'Add member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Group Expense Modal */}
      {showAddExpense && detail && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreateGroupExpense} className="w-full sm:max-w-lg bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {editingExpense ? 'Edit shared bill' : 'Add shared bill'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowAddExpense(false);
                  setEditingExpense(null);
                }}
                aria-label="Close"
                className="h-9 w-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Bill title</label>
                <input
                  required
                  minLength={2}
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Team Lunch"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Total amount (INR)</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="1000"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 font-mono tabular-nums text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Paid by</label>
                <select
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  {detail.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.id === detail.currentMember.id ? '(You)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">Split method</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setExpSplitType('equal')}
                  className={`py-2 text-sm font-medium rounded-lg ${expSplitType === 'equal' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  Split equally
                </button>
                <button
                  type="button"
                  onClick={() => setExpSplitType('custom')}
                  className={`py-2 text-sm font-medium rounded-lg ${expSplitType === 'custom' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  Custom shares
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Participants ({expParticipants.length})
              </span>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {detail.members.map((m) => {
                  const checked = expParticipants.includes(m.id);
                  const equalEstimate =
                    checked && expSplitType === 'equal' && expParticipants.length > 0 && Number(expAmount) > 0
                      ? Number(expAmount) / expParticipants.length
                      : 0;
                  return (
                    <div key={m.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParticipant(m.id)}
                        />
                        <span>{m.name}</span>
                      </label>
                      {checked && expSplitType === 'equal' && (
                        <span className="font-mono tabular-nums text-xs text-slate-500">
                          ₹{equalEstimate.toFixed(2)}
                        </span>
                      )}
                      {checked && expSplitType === 'custom' && (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={customShares[m.id] || ''}
                          onChange={(e) =>
                            setCustomShares((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          placeholder="0.00"
                          className="w-28 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono tabular-nums text-xs text-right"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddExpense(false);
                  setEditingExpense(null);
                }}
                className="flex-1 h-11 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                {submitting ? 'Saving...' : editingExpense ? 'Save changes' : 'Save bill'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Recording & Verification Modal */}
      {payingContext && detail && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSubmitPayment} className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Update payment
              </h2>
              <button type="button" onClick={() => setPayingContext(null)} aria-label="Close" className="h-9 w-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <p className="text-xs text-slate-600 dark:text-slate-400">
              {payingContext.split.memberName} → {payingContext.expense.paidByName} for <strong>{payingContext.expense.title}</strong>. Remaining balance:{' '}
              <span className="font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                {formatInr(payingContext.split.remainingPaise)}
              </span>
            </p>

            {(() => {
              const canVerify =
                detail.currentMember.id === payingContext.expense.paidByMemberId ||
                detail.currentMember.role === 'admin';
              return (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPayMode('claim')}
                    className={`py-2 text-xs font-medium rounded-lg ${payMode === 'claim' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Submit claim
                  </button>
                  <button
                    type="button"
                    disabled={!canVerify}
                    onClick={() => setPayMode('verified')}
                    className={`py-2 text-xs font-medium rounded-lg disabled:opacity-40 ${payMode === 'verified' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Verify received
                  </button>
                </div>
              );
            })()}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Amount (INR)</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  max={paiseToRupeesInput(payingContext.split.remainingPaise)}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 font-mono tabular-nums text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as GroupPaymentMethod)}
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  {GROUP_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Reference / UTR ID {payMode === 'claim' && payMethod !== 'Cash' ? '(required)' : '(optional)'}
              </label>
              <input
                required={payMode === 'claim' && payMethod !== 'Cash'}
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. UPI42891038472"
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 font-mono text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Note (optional)</label>
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Partial settlement"
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
              />
            </div>

            {payMode === 'verified' ? (
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-3">
                <input
                  type="checkbox"
                  checked={payConfirmed}
                  onChange={(e) => setPayConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm this payment has actually been received and verified. Mark this share updated accordingly.
                </span>
              </label>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Submitting a claim marks it <strong>Pending verification</strong>. The owed balance is only reduced once the recipient verifies receipt.
              </p>
            )}

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setPayingContext(null)} className="flex-1 h-11 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || (payMode === 'verified' && !payConfirmed)}
                className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {submitting ? 'Saving...' : payMode === 'verified' ? 'Verify & record' : 'Submit claim'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
