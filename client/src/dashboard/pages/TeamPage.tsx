import React, { useState, useEffect } from 'react';
import { Plus, Shield, UserCheck, X, Mail, Clock, Copy, CheckCircle2 } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { useApp } from '../context/AppContext';
import { Portal } from '../components/common/Portal';
import { isPharmacyBusiness } from '../../shared/industryConfig';
import { userApi } from '../../api/userApi.js';

export const TeamPage: React.FC = () => {
  const { users, addUser, updateUserStatus, businessProfile, currentUser } = useApp();
  const isPharmacy = isPharmacyBusiness(businessProfile);
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'salesperson'>('all');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [teamRoles, setTeamRoles] = useState<Array<{ roleId: string; name: string }>>([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    userApi
      .listRoles()
      .then((roles: any[]) => {
        const assignable = (Array.isArray(roles) ? roles : []).filter(
          (r) => r.roleId !== 'ROLE-ADMIN' && !r.permissions?.includes('manage_users')
        );
        setTeamRoles(assignable.map((r) => ({ roleId: r.roleId, name: r.name })));
        if (assignable.length > 0) {
          setSelectedRoleId((prev) => prev || assignable[0].roleId);
        }
      })
      .catch(() => {});
  }, []);
  const [formError, setFormError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState<{ name: string; email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setFormError('');
    try {
      const created = await addUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role: 'salesperson',
        ...(selectedRoleId ? { roleId: selectedRoleId } : {}),
        avatarInitials: name.slice(0, 2).toUpperCase(),
        status: 'active',
      } as any);
      setCreatedCredentials({
        name: created.user.name,
        email: created.user.email,
        password: created.temporaryPassword,
      });
      setName('');
      setEmail('');
      setIsAddDrawerOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to create salesperson.');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (userId: string, status: 'active' | 'suspended') => {
    setUpdatingId(userId);
    setStatusError('');
    try {
      await updateUserStatus(userId, status);
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Unable to update salesperson status.');
    } finally {
      setUpdatingId('');
    }
  };

  const copyTemporaryPassword = async () => {
    if (!createdCredentials) return;
    setCopyError('');
    try {
      await navigator.clipboard.writeText(createdCredentials.password);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyError('Clipboard access failed. Select and copy the password manually.');
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = staffSearch.trim().toLowerCase();
    const matchesSearch = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Header (matching Port 3000 Team Directory) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Team Directory
          </h1>
          <p className="text-[13.5px] text-[#666B7F] mt-1">
            Manage store managers, POS cashiers, and staff branch assignments
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddDrawerOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus size={16} />
          <span>Add Team Member</span>
        </button>
      </div>

      {/* Filter Bar Card (matching Port 3000) */}
      <div className="bg-white border border-[#EAE9F2] rounded-[15px] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <input
          type="text"
          value={staffSearch}
          onChange={(e) => setStaffSearch(e.target.value)}
          placeholder="Search staff by name or email..."
          aria-label="Search staff by name or email"
          className="flex-1 bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] placeholder:text-[#969BB0] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
        />
        <select
          value={roleFilter}
          aria-label="Filter team by role"
          onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'salesperson')}
          className="w-full sm:w-52 bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors cursor-pointer shrink-0"
        >
          <option value="all">All Roles</option>
          <option value="admin">Owner / Admin</option>
          <option value="salesperson">Salesperson</option>
        </select>
      </div>

      {/* Role explanation banner */}
      <div className={`bg-[#FAF9FE] border border-[#EAE9F2] rounded-[16px] p-4 grid grid-cols-1 ${isPharmacy ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4 text-xs`}>
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-[10px] bg-[#ECE7FD] border border-[#DFD7FA] flex items-center justify-center text-[#5329D6] shrink-0">
            <Shield size={16} />
          </div>
          <div>
            <div className="font-bold text-[#11131E]">{isPharmacy ? 'Pharmacy Owner' : 'Admin (Owner)'}</div>
            <p className="text-[#666B7F] mt-0.5 leading-relaxed">
              {isPharmacy
                ? 'Full administrative control, drug license compliance, distributor purchasing, profit margin reports, and store settings.'
                : 'Full unconstrained access to dashboard, products, stock adjustments, suppliers, purchase orders, financial reports, team, and settings.'}
            </p>
          </div>
        </div>

        {isPharmacy && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-[10px] bg-[#EBF2FA] border border-[#D7E5F5] flex items-center justify-center text-[#2563EB] shrink-0">
              <UserCheck size={16} />
            </div>
            <div>
              <div className="font-bold text-[#11131E]">Pharmacist</div>
              <p className="text-[#666B7F] mt-0.5 leading-relaxed">
                Licensed drug dispensing, doctor prescription review, lot-wise batch management, and 30/60-day expiry radar.
              </p>
            </div>
          </div>
        )}

        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-[10px] bg-[#E8F8EE] border border-[#C6EED3] flex items-center justify-center text-[#15803D] shrink-0">
            <Clock size={16} />
          </div>
          <div>
            <div className="font-bold text-[#11131E]">{isPharmacy ? 'Cashier' : 'Salesperson'}</div>
            <p className="text-[#666B7F] mt-0.5 leading-relaxed">
              {isPharmacy
                ? 'Rapid counter checkout, MRP-compliant billing, payment settlement (Cash, UPI, Card), and customer receipts.'
                : 'Restricted exclusively to POS terminal and own billing records. All back-office pages are hidden and blocked by security guards.'}
            </p>
          </div>
        </div>
      </div>

      {/* Team Grid View (matching Port 3000 3-col cards) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredUsers.map((u) => {
          const isOwner = u.role === 'admin' || (u.role as any) === 'owner';
          const displayName = u.name || (isOwner ? currentUser.name : '') || 'Team Member';
          const displayEmail = u.email || (isOwner ? currentUser.email : '') || '—';
          const displayInitials =
            u.avatarInitials ||
            (displayName !== 'Team Member' ? displayName.slice(0, 2).toUpperCase() : 'TM');
          const displayLastLogin = u.lastLogin || 'Active now';

          return (
            <div
              key={u.id}
              className="bg-white rounded-[16px] p-5 border border-[#EAE9F2] hover:border-[#CFC4F6] transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                {/* Header: Avatar + Name/Role + Status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[#ECE7FD] text-[#5329D6] flex items-center justify-center font-bold text-[14px] uppercase shrink-0">
                      {displayInitials}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-[15px] text-[#11131E] tracking-tight truncate">
                        {displayName}
                      </h4>
                      <p className="text-[12.5px] font-medium text-[#5329D6]">
                        {isOwner
                          ? 'Owner / Admin'
                          : (u as any).roleName ||
                            teamRoles.find((r) => r.roleId === (u as any).roleId)?.name ||
                            'Team Member'}
                      </p>
                    </div>
                  </div>
                  <Badge variant={u.status === 'active' ? 'success' : 'danger'}>
                    {u.status === 'active' ? 'Active' : 'Suspended'}
                  </Badge>
                </div>

                {/* Details: Email & Last Active */}
                <div className="mt-4 space-y-1.5 text-[12.5px] text-[#4E5266]">
                  <div className="flex items-center gap-2">
                    <Mail size={13} className="text-[#858AA0] shrink-0" />
                    <span className="truncate">{displayEmail}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#666B7F] text-[12px]">
                    <Clock size={13} className="text-[#858AA0] shrink-0" />
                    <span>Last active: {displayLastLogin}</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-[#F2F1F8] flex items-center justify-between">
                {!isOwner ? (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(
                      u.id,
                      u.status === 'active' ? 'suspended' : 'active'
                    )}
                    disabled={updatingId === u.id}
                    className={`w-full py-1.5 px-3 text-[12px] font-semibold rounded-[10px] border transition-colors cursor-pointer ${
                      u.status === 'active'
                        ? 'border-[#F9C2C2] bg-[#FDECEC] text-[#C53030] hover:bg-[#FAD7D7]'
                        : 'border-[#E2E1EC] bg-white text-[#1E2030] hover:bg-[#F8F7FC]'
                    }`}
                  >
                    {updatingId === u.id ? 'Saving…' : u.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                ) : (
                  <div className="w-full py-1.5 px-3 text-center text-[12px] text-[#666B7F] bg-[#FAF9FE] rounded-[10px] border border-[#EAE9F2] font-medium">
                    Primary Owner
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Member Drawer */}
      {statusError && <p className="text-sm text-red-700" role="alert">{statusError}</p>}
      {isAddDrawerOpen && (
        <Portal>
          <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs"
            onClick={() => setIsAddDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white border-l border-[#EAE9F2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200 p-5">
              <div>
                <div className="flex items-center justify-between border-b border-[#EAE9F2] pb-3 mb-4">
                  <h3 className="font-bold text-base text-[#11131E]">Add Team Member</h3>
                  <button
                    type="button"
                    onClick={() => setIsAddDrawerOpen(false)}
                    className="p-1 rounded-lg text-[#666B7F] hover:bg-[#FAF9FE]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form id="team-form" onSubmit={handleAddMember} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-[#11131E] mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Deepak Joshi"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none focus:border-[#5329D6]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#11131E] mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="deepak@Inventory.app"
                      className="w-full px-3.5 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6]"
                    />
                  </div>

                  {teamRoles.length > 0 && (
                    <div>
                      <label className="block font-semibold text-[#11131E] mb-1">Assigned Role *</label>
                      <select
                        value={selectedRoleId}
                        onChange={(e) => setSelectedRoleId(e.target.value)}
                        aria-label="Assigned Role"
                        required
                        className="w-full px-3.5 py-2 rounded-[10px] border border-[#E2E1EC] bg-white text-[13.5px] text-[#11131E] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6]"
                      >
                        {teamRoles.map((r) => (
                          <option key={r.roleId} value={r.roleId}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <p className="text-[#666B7F] leading-relaxed">
                    A secure temporary password will be generated automatically and shown once after creation.
                  </p>
                  {formError && <p className="text-red-700" role="alert">{formError}</p>}
                </form>
              </div>

              <div className="pt-4 border-t border-[#EAE9F2] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddDrawerOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#666B7F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="team-form"
                  disabled={creating}
                  className="px-5 py-2 rounded-xl bg-[#5329D6] hover:bg-[#451EB8] text-white text-xs font-semibold"
                >
                  {creating ? 'Creating…' : 'Create Salesperson'}
                </button>
              </div>
            </div>
          </div>
        </div>
        </Portal>
      )}
      {createdCredentials && (
        <Portal>
          <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/55 p-5">
          <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="team-credential-title">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="team-credential-title" className="text-lg font-bold text-[#11131E]">Salesperson created</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#666B7F]">
                  Share this temporary password securely with {createdCredentials.name}. It will not be available again and must be changed at first sign-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatedCredentials(null);
                  setCopied(false);
                  setCopyError('');
                }}
                aria-label="Dismiss temporary password"
                className="rounded-lg p-1 text-[#666B7F] hover:bg-[#FAF9FE]"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-4 text-sm font-medium text-[#11131E]">{createdCredentials.email}</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-lg bg-[#F6F5FB] p-3 font-mono text-sm text-[#11131E]">
                {createdCredentials.password}
              </code>
              <button type="button" onClick={() => void copyTemporaryPassword()} className="rounded-lg border border-[#EAE9F2] p-3" aria-label="Copy temporary password">
                {copied ? <CheckCircle2 size={17} /> : <Copy size={17} />}
              </button>
            </div>
            {copied && <p className="mt-2 text-xs text-green-700" role="status">Temporary password copied.</p>}
            {copyError && <p className="mt-2 text-xs text-red-700" role="alert">{copyError}</p>}
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setCreatedCredentials(null);
                  setCopied(false);
                  setCopyError('');
                }}
                className="rounded-xl bg-[#5329D6] hover:bg-[#451EB8] px-4 py-2 text-xs font-semibold text-white"
              >
                Done and dismiss
              </button>
            </div>
          </section>
        </div>
        </Portal>
      )}
    </div>
  );
};
