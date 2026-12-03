import { useState, type FormEvent } from 'react';
import { RefreshCw, Shield, ShieldOff, UserPlus, UserRoundX } from 'lucide-react';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { comicInputClass, comicSelectTriggerClass } from '@/components/comic/field-styles';
import { Input } from '@/components/ui/input';
import { useAsync } from '@/hooks/use-async';
import {
  adminInviteUser,
  adminListUsers,
  adminUpdateUser,
  type OrganizerRole,
  type OrganizerStatus,
  ApiError,
} from '@/lib/api';

function statusLabel(status: OrganizerStatus) {
  if (status === 'invited') return 'Invitation pending';
  return status === 'active' ? 'Active' : 'Deactivated';
}

export default function AdminUsersPage() {
  const { status, data, error, reload } = useAsync(adminListUsers, []);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrganizerRole>('staff');
  const [roleChoices, setRoleChoices] = useState<Record<string, OrganizerRole>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const users = data?.users ?? [];

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviting(true);
    try {
      const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
      await adminInviteUser({ name, email, role });
      toast.success('Invitation sent', { description: `An account setup link was sent to ${email}.` });
      setFirstName('');
      setLastName('');
      setEmail('');
      setRole('staff');
      reload();
    } catch (inviteError) {
      toast.error(inviteError instanceof ApiError ? inviteError.message : 'Could not send the invitation.');
    } finally {
      setInviting(false);
    }
  }

  async function saveRole(id: string) {
    const selectedRole = roleChoices[id];
    if (!selectedRole) return;
    setSaving(id);
    try {
      await adminUpdateUser(id, { role: selectedRole });
      toast.success('Organizer privileges updated.');
      reload();
    } catch (updateError) {
      toast.error(updateError instanceof ApiError ? updateError.message : 'Could not update privileges.');
    } finally {
      setSaving(null);
    }
  }

  async function setStatus(id: string, nextStatus: 'active' | 'deactivated', userName: string) {
    if (nextStatus === 'deactivated'
      && !window.confirm(`Deactivate ${userName}'s organizer access? Their ticket history and account record will be kept.`)) {
      return;
    }
    setSaving(id);
    try {
      await adminUpdateUser(id, { status: nextStatus });
      toast.success(nextStatus === 'active' ? 'Organizer account reactivated.' : 'Organizer access deactivated.');
      reload();
    } catch (updateError) {
      toast.error(updateError instanceof ApiError ? updateError.message : 'Could not update the organizer account.');
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-7">
      <SectionHeading
        eyebrow="Access control"
        title="Organizer users"
        description="Invite separate staff accounts, grant administrator privileges, and deactivate access without deleting audit history."
        action={
          <ComicButton type="button" tone="paper" size="sm" onClick={reload}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            Refresh
          </ComicButton>
        }
      />

      <section className="glass-panel space-y-4 p-5" aria-labelledby="invite-organizer-heading">
        <div>
          <h2 id="invite-organizer-heading" className="flex items-center gap-2 text-xl">
            <UserPlus className="h-5 w-5" aria-hidden />
            Invite an organizer
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            We’ll email a one-time link to create their password. Invites expire after 72 hours.
          </p>
        </div>
        <form onSubmit={invite} className="grid gap-3 md:grid-cols-5">
          <Input
            required
            maxLength={40}
            autoComplete="given-name"
            aria-label="Organizer first name"
            placeholder="First name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            className={comicInputClass}
            disabled={inviting}
          />
          <Input
            required
            maxLength={40}
            autoComplete="family-name"
            aria-label="Organizer last name"
            placeholder="Last name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            className={comicInputClass}
            disabled={inviting}
          />
          <Input
            required
            type="email"
            maxLength={160}
            autoComplete="email"
            aria-label="Organizer email"
            placeholder="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={comicInputClass}
            disabled={inviting}
          />
          <select
            aria-label="Invited organizer role"
            value={role}
            onChange={(event) => setRole(event.target.value as OrganizerRole)}
            className={comicSelectTriggerClass}
            disabled={inviting}
          >
            <option value="staff">Staff</option>
            <option value="admin">Administrator</option>
          </select>
          <ComicButton type="submit" tone="primary" disabled={inviting}>
            <UserPlus className="h-4 w-4" aria-hidden />
            {inviting ? 'Sending invite…' : 'Send invite'}
          </ComicButton>
        </form>
      </section>

      {status === 'loading' ? <LoadingPanel label="Loading organizer users" rows={3} /> : null}
      {status === 'error' ? (
        <ErrorPanel
          title="Could not load organizer users"
          message={error ?? 'The organizer API did not respond.'}
          onRetry={reload}
        />
      ) : null}
      {status === 'success' && users.length === 0 ? (
        <EmptyPanel title="No organizer users" message="The initial administrator should appear here after the API starts." />
      ) : null}

      {status === 'success' && users.length > 0 ? (
        <section className="space-y-3" aria-label="Organizer users">
          {users.map((user) => {
            const selectedRole = roleChoices[user.id] ?? user.role;
            const isSaving = saving === user.id;
            const isCurrentUser = user.id === data.currentUserId;
            return (
              <article key={user.id} className="glass-panel flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg">{user.name}</h2>
                    {isCurrentUser ? (
                      <span className="border-2 border-ink bg-accent px-2 py-0.5 font-comic text-[10px] uppercase tracking-wide">
                        You
                      </span>
                    ) : null}
                    <span className="border-2 border-ink bg-secondary px-2 py-0.5 font-comic text-[10px] uppercase tracking-wide">
                      {statusLabel(user.status)}
                    </span>
                  </div>
                  <p className="break-all text-sm text-muted-foreground">{user.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Added {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(user.createdAt))}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Role for ${user.name}`}
                    value={selectedRole}
                    onChange={(event) => setRoleChoices((current) => ({
                      ...current,
                      [user.id]: event.target.value as OrganizerRole,
                    }))}
                    className={comicSelectTriggerClass}
                    disabled={user.status !== 'active' || isSaving || isCurrentUser}
                  >
                    <option value="staff">Staff</option>
                    <option value="admin">Administrator</option>
                  </select>
                  <ComicButton
                    type="button"
                    tone="paper"
                    size="sm"
                    onClick={() => saveRole(user.id)}
                    disabled={user.status !== 'active' || selectedRole === user.role || isSaving || isCurrentUser}
                  >
                    {selectedRole === 'admin'
                      ? <Shield className="h-4 w-4" aria-hidden />
                      : <ShieldOff className="h-4 w-4" aria-hidden />}
                    Update role
                  </ComicButton>
                  {user.status === 'deactivated' ? (
                    <ComicButton
                      type="button"
                      tone="accent"
                      size="sm"
                      onClick={() => setStatus(user.id, 'active', user.name)}
                      disabled={isSaving || isCurrentUser}
                    >
                      Reactivate
                    </ComicButton>
                  ) : (
                    <ComicButton
                      type="button"
                      tone="paper"
                      size="sm"
                      onClick={() => setStatus(user.id, 'deactivated', user.name)}
                      disabled={isSaving || isCurrentUser || user.status === 'invited'}
                      title={user.status === 'invited' ? 'The invitation must be accepted before deactivation.' : undefined}
                    >
                      <UserRoundX className="h-4 w-4" aria-hidden />
                      Deactivate
                    </ComicButton>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
