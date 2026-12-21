import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import {
  DEFAULT_GROUP_CATEGORIES,
  GROUP_COLORS,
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
  initialGroups?: GroupListItem[];
  onGlobalRefresh: () => void;
}

const GROUP_METHODS: GroupPaymentMethod[] = ['UPI', 'Cash', 'Card', 'Bank Transfer'];

export function GroupsView({ initialGroups, onGlobalRefresh }: GroupsViewProps) {
  const [groups, setGroups] = useState<GroupListItem[]>(() =>
    Array.isArray(initialGroups) ? initialGroups : []
  );
  const [loadingList, setLoadingList] = useState(() => !Array.isArray(initialGroups));
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'summary' | 'pending' | 'bills'>('summary');
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const detailCacheRef = useRef<Map<string, GroupDetail>>(new Map());
  const detailInFlightRef = useRef<Set<string>>(new Set());
  const detailSeqRef = useRef(0);
  const hasLoadedListRef = useRef(Array.isArray(initialGroups));

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters on group list
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'settled'>('all');

  // Modals
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('General');
  const [newGroupCustomCategory, setNewGroupCustomCategory] = useState('');
  const [newGroupColor, setNewGroupColor] = useState(GROUP_COLORS[0]);

  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [editGroupCategory, setEditGroupCategory] = useState('General');
  const [editGroupCustomCategory, setEditGroupCustomCategory] = useState('');
  const [editGroupColor, setEditGroupColor] = useState(GROUP_COLORS[0]);

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    memberCount: number;
    expenseCount: number;
  } | null>(null);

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

  useEffect(() => {
    if (Array.isArray(initialGroups)) {
      hasLoadedListRef.current = true;
      setGroups(initialGroups);
      setLoadingList(false);
    }
  }, [initialGroups]);

  const loadGroups = useCallback(async () => {
    if (!hasLoadedListRef.current) {
      setLoadingList(true);
    }
    try {
      const res = await apiRequest<{ groups: GroupListItem[] }>('/groups');
      hasLoadedListRef.current = true;
      setGroups(Array.isArray(res?.groups) ? res.groups : []);
    } catch (err) {
      if (!hasLoadedListRef.current) {
        setError((err as Error).message || 'Could not load groups.');
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  const prefetchGroupDetail = useCallback((groupId: string) => {
    if (detailCacheRef.current.has(groupId) || detailInFlightRef.current.has(groupId)) return;
    detailInFlightRef.current.add(groupId);
    apiRequest<GroupDetail>(`/groups/${groupId}`)
      .then((res) => {
        detailCacheRef.current.set(groupId, res);
      })
      .catch(() => {})
      .finally(() => {
        detailInFlightRef.current.delete(groupId);
      });
  }, []);

  const loadGroupDetail = useCallback(async (groupId: string) => {
    const seq = ++detailSeqRef.current;
    const cached = detailCacheRef.current.get(groupId);
    if (cached) {
      setDetail(cached);
      setLoadingDetail(false);
    } else {
      setDetail(null);
      setLoadingDetail(true);
    }
    try {
      const res = await apiRequest<GroupDetail>(`/groups/${groupId}`);
      detailCacheRef.current.set(groupId, res);
      if (seq === detailSeqRef.current) {
        setDetail(res);
      }
    } catch (err) {
      if (!cached && seq === detailSeqRef.current) {
        setError((err as Error).message || 'Could not load group details.');
      }
    } finally {
      if (seq === detailSeqRef.current) {
        setLoadingDetail(false);
      }
    }
  }, []);

  useEffect(() => {
    // Only fetch immediately if bootstrap didn't already supply groups.
    if (!hasLoadedListRef.current) {
      loadGroups();
    }
  }, [loadGroups]);

  useEffect(() => {
    if (selectedGroupId) {
      loadGroupDetail(selectedGroupId);
    }
  }, [selectedGroupId, loadGroupDetail]);

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const resolvedCategory =
      newGroupCategory === '__custom__'
        ? newGroupCustomCategory.trim() || 'General'
        : newGroupCategory;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ group: { id: string } }>('/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: newGroupName.trim(),
          description: newGroupDesc.trim(),
          category: resolvedCategory,
          color: newGroupColor,
        }),
      });
      setNewGroupName('');
      setNewGroupDesc('');
      setNewGroupCategory('General');
      setNewGroupCustomCategory('');
      setNewGroupColor(GROUP_COLORS[(groups.length + 1) % GROUP_COLORS.length]);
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

  function openEditGroupModal() {
    if (!detail) return;
    setError(null);
    setEditGroupName(detail.group.name);
    setEditGroupDesc(detail.group.description || '');
    const isPreset = DEFAULT_GROUP_CATEGORIES.includes(detail.group.category);
    setEditGroupCategory(isPreset ? detail.group.category : '__custom__');
    setEditGroupCustomCategory(isPreset ? '' : detail.group.category);
    setEditGroupColor(detail.group.color || GROUP_COLORS[0]);
    setShowEditGroup(true);
  }

  async function handleUpdateGroup(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    const resolvedCategory =
      editGroupCategory === '__custom__'
        ? editGroupCustomCategory.trim() || 'General'
        : editGroupCategory;
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${detail.group.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editGroupName.trim(),
          description: editGroupDesc.trim(),
          category: resolvedCategory,
          color: editGroupColor,
        }),
      });
      setShowEditGroup(false);
      setNotice('Group details updated.');
      await loadGroupDetail(detail.group.id);
      await loadGroups();
      onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDeleteGroup() {
    if (!deleteTarget) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${deleteTarget.id}`, { method: 'DELETE' });
      const deletedName = deleteTarget.name;
      const wasSelected = selectedGroupId === deleteTarget.id;
      detailCacheRef.current.delete(deleteTarget.id);
      setDeleteTarget(null);
      if (wasSelected) {
        setSelectedGroupId(null);
        setDetail(null);
      }
      setNotice(`Group "${deletedName}" deleted.`);
      await loadGroups();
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
    const categoryCounts = new Map<string, number>();
    for (const g of groups) {
      const cat = g.category || 'General';
      categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
    }
    const availableCategories = Array.from(categoryCounts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], undefined, { sensitivity: 'base' })
    );
    const settledCount = groups.filter((g) => g.isSettled).length;
    const activeCount = groups.length - settledCount;

    const filteredGroups = groups.filter((g) => {
      if (categoryFilter !== 'all' && (g.category || 'General') !== categoryFilter) return false;
      if (statusFilter === 'settled' && !g.isSettled) return false;
      if (statusFilter === 'active' && g.isSettled) return false;
      return true;
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Group expenses
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Each group is tracked and color-coded individually — filter by category or settled status.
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
                setNewGroupColor(GROUP_COLORS[groups.length % GROUP_COLORS.length]);
                setShowCreateGroup(true);
              }}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>New group</span>
            </button>
          </div>
        </div>

        {/* Category & Status Filters */}
        {groups.length > 0 && (
          <div className="space-y-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Category:
                </span>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    categoryFilter === 'all'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  All ({groups.length})
                </button>
                {availableCategories.map(([cat, count]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit shrink-0">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
                    statusFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  All ({groups.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('active')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
                    statusFilter === 'active'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Pending ({activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('settled')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
                    statusFilter === 'settled'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  All settled ({settledCount})
                </button>
              </div>
            </div>

            {groups.length > 1 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Showing {filteredGroups.length} of {groups.length} groups. Amounts on each card belong only to that group — never combined across groups.
              </p>
            )}
          </div>
        )}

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
        ) : filteredGroups.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No groups match this filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setStatusFilter('all');
              }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGroups.map((g) => {
              const accent = g.color || '#059669';
              return (
                <div
                  key={g.id}
                  onMouseEnter={() => prefetchGroupDetail(g.id)}
                  onFocus={() => prefetchGroupDetail(g.id)}
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setSelectedGroupId(g.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setError(null);
                      setNotice(null);
                      setSelectedGroupId(g.id);
                    }
                  }}
                  style={{ borderLeftColor: g.isSettled ? '#059669' : accent }}
                  className={`cursor-pointer text-left border border-l-4 rounded-2xl p-5 space-y-4 transition-colors ${
                    g.isSettled
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/80 hover:border-emerald-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: accent }}
                        />
                        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                          {g.name}
                        </h2>
                        <span
                          className="px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap"
                          style={{
                            backgroundColor: `${accent}1A`,
                            color: accent,
                          }}
                        >
                          {g.category || 'General'}
                        </span>
                        {g.isSettled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold whitespace-nowrap">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>All settled</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {g.memberCount} members · {g.expenseCount} bills · Code {g.inviteCode}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap ${
                          g.isSettled
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : g.myNetBalancePaise < 0
                            ? 'text-red-600 dark:text-red-400'
                            : g.myNetBalancePaise > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {g.isSettled
                          ? formatInr(0)
                          : g.myNetBalancePaise > 0
                          ? `+${formatInr(g.myNetBalancePaise)}`
                          : formatInr(g.myNetBalancePaise)}
                      </span>
                      {g.canDelete && (
                        <button
                          type="button"
                          aria-label={`Delete ${g.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setError(null);
                            setDeleteTarget({
                              id: g.id,
                              name: g.name,
                              memberCount: g.memberCount,
                              expenseCount: g.expenseCount,
                            });
                          }}
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    className={`grid grid-cols-3 gap-3 pt-3 border-t text-xs ${
                      g.isSettled
                        ? 'border-emerald-200 dark:border-emerald-800/60'
                        : 'border-slate-100 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Total spent</p>
                      <p
                        className={`font-mono tabular-nums font-semibold mt-0.5 ${
                          g.isSettled
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {formatInr(g.totalExpensePaise)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Outstanding</p>
                      <p
                        className={`font-mono tabular-nums font-semibold mt-0.5 ${
                          g.totalOutstandingPaise > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatInr(g.totalOutstandingPaise)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Status</p>
                      <p
                        className={`font-semibold mt-0.5 ${
                          g.isSettled
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : g.totalPendingVerificationPaise > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : g.expenseCount === 0
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {g.isSettled
                          ? 'All settled'
                          : g.totalPendingVerificationPaise > 0
                          ? 'Verifying'
                          : g.expenseCount === 0
                          ? 'No bills'
                          : 'Unsettled'}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Create Group Modal */}
        {showCreateGroup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
            <form onSubmit={handleCreateGroup} className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Create group
              </h2>
              {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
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
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Category</label>
                <select
                  value={newGroupCategory}
                  onChange={(e) => setNewGroupCategory(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  {DEFAULT_GROUP_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">Custom category...</option>
                </select>
                {newGroupCategory === '__custom__' && (
                  <input
                    required
                    maxLength={40}
                    value={newGroupCustomCategory}
                    onChange={(e) => setNewGroupCustomCategory(e.target.value)}
                    placeholder="Enter category name"
                    className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm mt-1.5"
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Highlight color</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {GROUP_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewGroupColor(hex)}
                      aria-label={`Color ${hex}`}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        newGroupColor === hex
                          ? 'scale-110 border-slate-900 dark:border-white'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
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

        {/* Delete Group Confirmation Modal */}
        {deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-2xl p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Delete group?
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  This permanently deletes <strong>{deleteTarget.name}</strong> along with its {deleteTarget.memberCount} members and {deleteTarget.expenseCount} shared bills. This cannot be undone.
                </p>
              </div>
              {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmDeleteGroup}
                  className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {submitting ? 'Deleting...' : 'Delete group'}
                </button>
              </div>
            </div>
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
          <div className="flex flex-wrap items-center gap-2">
            {detail?.group.color && (
              <span
                className="h-3.5 w-3.5 rounded-full shrink-0"
                style={{ backgroundColor: detail.group.color }}
              />
            )}
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {detail?.group.name || 'Loading group...'}
            </h1>
            {detail && (
              <span
                className="px-2.5 py-0.5 rounded-lg text-xs font-medium whitespace-nowrap"
                style={{
                  backgroundColor: `${detail.group.color || '#059669'}1A`,
                  color: detail.group.color || '#059669',
                }}
              >
                {detail.group.category || 'General'}
              </span>
            )}
            {detail?.isSettled && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>All settled</span>
              </span>
            )}
          </div>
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
          <div className="flex flex-wrap items-center gap-2">
            {detail.canDelete && (
              <>
                <button
                  type="button"
                  onClick={openEditGroupModal}
                  className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit group</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setDeleteTarget({
                      id: detail.group.id,
                      name: detail.group.name,
                      memberCount: detail.members.length,
                      expenseCount: detail.expenses.length,
                    });
                  }}
                  aria-label="Delete group"
                  className="h-10 px-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </>
            )}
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
          {/* All Settled Banner */}
          {detail.isSettled && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    All settled! Every bill and share in this group is paid.
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Outstanding balance is ₹0 and no payments are pending verification.
                  </p>
                </div>
              </div>
              {detail.canDelete && (
                <button
                  type="button"
                  onClick={() =>
                    setDeleteTarget({
                      id: detail.group.id,
                      name: detail.group.name,
                      memberCount: detail.members.length,
                      expenseCount: detail.expenses.length,
                    })
                  }
                  className="h-9 px-3.5 rounded-xl border border-emerald-300 dark:border-emerald-700 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-red-50 hover:border-red-300 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:border-red-800 dark:hover:text-red-300 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete if no longer needed</span>
                </button>
              )}
            </div>
          )}

          {/* Compact 5-Card Summary Strip */}
          {(() => {
            const pendingTransfers = Array.isArray(detail.summary.settlementTransfers)
              ? detail.summary.settlementTransfers
              : [];
            const me = detail.summary.members.find((m) => m.memberId === detail.currentMember.id);
            const net = me?.netBalancePaise || 0;
            const settledCardClass =
              'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800';
            const normalCardClass =
              'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800';
            const cardBase = detail.isSettled ? settledCardClass : normalCardClass;

            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <div className={`border rounded-xl px-3 py-2.5 ${cardBase}`}>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    Total spend
                  </p>
                  <p
                    className={`font-mono tabular-nums text-base sm:text-lg font-semibold mt-0.5 leading-snug ${
                      detail.isSettled
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatInr(detail.summary.totalExpensePaise)}
                  </p>
                </div>

                <div className={`border rounded-xl px-3 py-2.5 ${cardBase}`}>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    Outstanding
                  </p>
                  <p
                    className={`font-mono tabular-nums text-base sm:text-lg font-semibold mt-0.5 leading-snug ${
                      detail.summary.totalOutstandingPaise > 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {formatInr(detail.summary.totalOutstandingPaise)}
                  </p>
                </div>

                <div className={`border rounded-xl px-3 py-2.5 ${cardBase}`}>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    Pending verify
                  </p>
                  <p
                    className={`font-mono tabular-nums text-base sm:text-lg font-semibold mt-0.5 leading-snug ${
                      detail.isSettled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {formatInr(detail.summary.totalPendingVerificationPaise)}
                  </p>
                </div>

                <div className={`border rounded-xl px-3 py-2.5 ${cardBase}`}>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    Your balance
                  </p>
                  <p
                    className={`font-mono tabular-nums text-base sm:text-lg font-semibold mt-0.5 leading-snug ${
                      detail.isSettled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : net < 0
                        ? 'text-red-600 dark:text-red-400'
                        : net > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {net > 0 ? `+${formatInr(net)}` : formatInr(net)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailTab('pending')}
                  className={`col-span-2 sm:col-span-1 text-left border rounded-xl px-3 py-2.5 transition-colors ${
                    pendingTransfers.length > 0
                      ? 'bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900/60 hover:border-red-400'
                      : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 hover:border-emerald-500'
                  }`}
                >
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                    Who pays whom
                  </p>
                  <p
                    className={`text-sm font-semibold mt-0.5 leading-snug truncate ${
                      pendingTransfers.length > 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {pendingTransfers.length > 0
                      ? `${pendingTransfers.length} pending · ${formatInr(detail.summary.totalOutstandingPaise)}`
                      : 'All settled'}
                  </p>
                </button>
              </div>
            );
          })()}

          {/* Group Detail Tabs */}
          {(() => {
            const pendingCount = Array.isArray(detail.summary.settlementTransfers)
              ? detail.summary.settlementTransfers.length
              : 0;
            return (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setDetailTab('summary')}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    detailTab === 'summary'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Settlement summary
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('pending')}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                    detailTab === 'pending'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Who pays whom</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold font-mono ${
                      pendingCount > 0
                        ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                        : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {pendingCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('bills')}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    detailTab === 'bills'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Shared bills ({detail.expenses.length})
                </button>
              </div>
            );
          })()}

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

          {/* Who Pays Whom (Pending) Tab */}
          {detailTab === 'pending' && (() => {
            const transfers = Array.isArray(detail.summary.settlementTransfers)
              ? detail.summary.settlementTransfers
              : [];
            if (transfers.length === 0) {
              return (
                <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 p-8 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <h2 className="font-display text-base font-semibold text-emerald-900 dark:text-emerald-200">
                    All settled! No pending payments.
                  </h2>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Nobody owes anyone in this group right now.
                  </p>
                </div>
              );
            }

            return (
              <div className="space-y-3">
                {transfers.map((t) => {
                  const unpaidItems = detail.expenses.flatMap((exp) =>
                    exp.paidByMemberId !== t.toMemberId
                      ? []
                      : exp.splits
                          .filter(
                            (s) =>
                              !s.isPayer &&
                              s.memberId === t.fromMemberId &&
                              s.remainingPaise > 0
                          )
                          .map((split) => ({ exp, split }))
                  );
                  return (
                    <div
                      key={`${t.fromMemberId}-${t.toMemberId}`}
                      className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-2xl overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-red-50/60 dark:bg-red-950/25 border-b border-red-200/70 dark:border-red-900/50 flex items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {t.fromMemberName}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">pays</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {t.toMemberName}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 text-[10px] font-semibold">
                            Pending
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-base font-bold text-red-600 dark:text-red-400 whitespace-nowrap">
                          {formatInr(t.amountPaise)}
                        </span>
                      </div>

                      {unpaidItems.length > 0 && (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {unpaidItems.map(({ exp, split }) => (
                            <div
                              key={split.id}
                              className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                  {exp.title}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {formatShortDate(exp.date)}
                                  {split.status === 'pending_verification'
                                    ? ` · Claim pending (${formatInr(split.pendingClaimPaise)})`
                                    : split.status === 'partial'
                                    ? ` · Paid ${formatInr(split.verifiedPaidPaise)} of ${formatInr(split.sharePaise)}`
                                    : ` · Share ${formatInr(split.sharePaise)}`}
                                </p>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                                  {formatInr(split.remainingPaise)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(exp, split)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                                >
                                  Update payment
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* Settlement Summary Table */}
          {detailTab === 'summary' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Member settlement summary
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Net balance = remaining to receive − still owes (verified payments already settled are shown separately)
                </p>
              </div>

              {Array.isArray(detail.summary.settlementTransfers) &&
                detail.summary.settlementTransfers.length > 0 && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Who pays whom:
                    </span>
                    {detail.summary.settlementTransfers.map((t) => (
                      <span
                        key={`${t.fromMemberId}-${t.toMemberId}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <strong className="font-semibold">{t.fromMemberName}</strong>
                        <span className="text-slate-500 dark:text-slate-400">→</span>
                        <strong className="font-semibold">{t.toMemberName}</strong>
                        <span className="font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                          {formatInr(t.amountPaise)}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Member</th>
                    <th className="py-3 px-4 text-right">Paid upfront</th>
                    <th className="py-3 px-4 text-right">Own share</th>
                    <th className="py-3 px-4 text-right">Already settled</th>
                    <th className="py-3 px-4 text-right">Still owes</th>
                    <th className="py-3 px-5 text-right">Net balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {detail.summary.members.map((m) => {
                    const repaid = m.totalRepaidByMemberPaise || 0;
                    const received = m.totalReceivedBackPaise || 0;
                    return (
                    <tr
                      key={m.memberId}
                      className={
                        detail.isSettled ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                      }
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-slate-900 dark:text-white">
                            {m.name}
                            {m.memberId === detail.currentMember.id ? ' (You)' : ''}
                          </p>
                          {detail.isSettled && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                              Settled
                            </span>
                          )}
                        </div>
                        {m.email && <p className="text-xs text-slate-500 dark:text-slate-400">{m.email}</p>}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums ${
                          detail.isSettled
                            ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatInr(m.totalPaidUpfrontPaise)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums ${
                          detail.isSettled
                            ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatInr(m.totalOwnSharePaise)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs whitespace-nowrap">
                        {repaid === 0 && received === 0 ? (
                          <span className="text-slate-400 font-mono">—</span>
                        ) : (
                          <div className="space-y-0.5 font-mono tabular-nums">
                            {repaid > 0 && (
                              <p className="text-emerald-700 dark:text-emerald-400">
                                Paid {formatInr(repaid)}
                              </p>
                            )}
                            {received > 0 && (
                              <p className="text-blue-700 dark:text-blue-400">
                                Rec’d {formatInr(received)}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-medium ${m.totalOwedPaise > 0 ? 'text-red-600 dark:text-red-400' : detail.isSettled ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
                        {formatInr(m.totalOwedPaise)}
                      </td>
                      <td className={`py-3 px-5 text-right font-mono tabular-nums font-semibold ${detail.isSettled ? 'text-emerald-700 dark:text-emerald-400' : m.netBalancePaise > 0 ? 'text-emerald-700 dark:text-emerald-400' : m.netBalancePaise < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                        {m.netBalancePaise > 0
                          ? `+${formatInr(m.netBalancePaise)}`
                          : formatInr(m.netBalancePaise)}
                        {!detail.isSettled && m.netBalancePaise !== 0 && (
                          <span className="block text-[10px] font-sans font-normal text-slate-500 dark:text-slate-400">
                            {m.netBalancePaise > 0 ? 'to receive' : 'to pay'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* Group Expenses & Split Status */}
          {detailTab === 'bills' && (
          <div className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Shared bills ({detail.expenses.length})
            </h2>

            {detail.expenses.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No shared bills yet. Add a bill to calculate each member’s share.
              </div>
            ) : (
              detail.expenses.map((exp) => {
                const billSettled =
                  exp.splits.length > 0 &&
                  exp.splits.every((s) => s.isPayer || s.status === 'paid');
                return (
                <div
                  key={exp.id}
                  className={`border rounded-2xl overflow-hidden ${
                    billSettled
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/80'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div
                    className={`px-5 py-4 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                      billSettled
                        ? 'border-emerald-200 dark:border-emerald-800/60'
                        : 'border-slate-100 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          {exp.title}
                        </h3>
                        {billSettled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>All settled</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Paid by {exp.paidByName} · {formatShortDate(exp.date)} · {exp.splitType === 'equal' ? 'Equal split' : 'Custom split'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-mono tabular-nums text-lg font-semibold ${
                          billSettled
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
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
              );
              })
            )}
          </div>
          )}

          {/* Payment History */}
          {detailTab === 'summary' && detail.payments.length > 0 && (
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

      {/* Edit Group Modal */}
      {showEditGroup && detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleUpdateGroup} className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Edit group
            </h2>
            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Group name</label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={editGroupName}
                onChange={(e) => setEditGroupName(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Category</label>
              <select
                value={editGroupCategory}
                onChange={(e) => setEditGroupCategory(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {DEFAULT_GROUP_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">Custom category...</option>
              </select>
              {editGroupCategory === '__custom__' && (
                <input
                  required
                  maxLength={40}
                  value={editGroupCustomCategory}
                  onChange={(e) => setEditGroupCustomCategory(e.target.value)}
                  placeholder="Enter category name"
                  className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm mt-1.5"
                />
              )}
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Highlight color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {GROUP_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setEditGroupColor(hex)}
                    aria-label={`Color ${hex}`}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      editGroupColor === hex
                        ? 'scale-110 border-slate-900 dark:border-white'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Description (optional)</label>
              <input
                maxLength={200}
                value={editGroupDesc}
                onChange={(e) => setEditGroupDesc(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
              />
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setShowEditGroup(false)} className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                {submitting ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Group Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Delete group?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                This permanently deletes <strong>{deleteTarget.name}</strong> along with its {deleteTarget.memberCount} members and {deleteTarget.expenseCount} shared bills. This cannot be undone.
              </p>
            </div>
            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDeleteGroup}
                className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {submitting ? 'Deleting...' : 'Delete group'}
              </button>
            </div>
          </div>
        </div>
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
