import type { FormEvent } from 'react';
import { UserPlus } from 'lucide-react';

type HotelChoice = { _id: string; name: string };
type ManagerInvite = { _id: string; email: string; employeeName: string; status: string; hotelId?: { _id: string; name?: string } | string };
type ManagerAssignment = {
  _id: string;
  assignmentStatus: 'active' | 'revoked';
  assignedAt: string;
  revokedAt?: string;
  managerId?: { _id: string; name?: string; email?: string; phone?: string } | string;
  assignedBy?: { _id: string; name?: string; email?: string } | string;
  hotelId?: { _id: string; name?: string } | string;
};
type InviteForm = { hotelId: string; name: string; email: string; phone: string; password: string };
type ManagerEdit = { hotelId: string; managerId: string; name: string; email: string; phone: string; password: string };

type Props = {
  hotels: HotelChoice[];
  assignments: ManagerAssignment[];
  invitations: ManagerInvite[];
  inviteForm: InviteForm;
  managerEdit: ManagerEdit | null;
  linkExistingManager: boolean;
  inviteLink: string;
  onCreate: (event: FormEvent) => void;
  onInviteChange: (field: keyof InviteForm, value: string) => void;
  onToggleExisting: () => void;
  onCopyInviteLink: () => void;
  onEditChange: (field: keyof ManagerEdit, value: string) => void;
  onEdit: (assignment: ManagerAssignment) => void;
  onCancelEdit: () => void;
  onSaveEdit: (event: FormEvent) => void;
  onRemoveManager: (hotelId: string, managerId: string) => void;
  onRevokeInvite: (inviteId: string) => void;
};

export default function HotelOwnerManagersSection(props: Props) {
  const hotelName = (hotel: ManagerAssignment['hotelId'] | ManagerInvite['hotelId']) => typeof hotel === 'string'
    ? props.hotels.find((item) => item._id === hotel)?.name || 'Hotel'
    : hotel?.name || 'Hotel';

  return <section className='space-y-5'>
    <form onSubmit={props.onCreate} className='grid gap-3 rounded-2xl border bg-white p-4 dark:bg-gray-900 md:grid-cols-2'>
      <div className='md:col-span-2'>
        <h2 className='flex items-center gap-2 text-xl font-bold'><UserPlus className='h-5 w-5' />{props.linkExistingManager ? 'Connect an existing TripSangi account' : 'Create a hotel manager login'}</h2>
        <p className='mt-1 text-sm text-slate-500'>{props.linkExistingManager ? 'We will invite them to connect this hotel using their current TripSangi login.' : 'Create their email and password. They will use these details to sign in.'} Add their phone with country code. A hotel can have several managers; each manager can manage one hotel at a time.</p>
        <button type='button' onClick={props.onToggleExisting} className='mt-2 text-sm font-semibold text-blue-700'>{props.linkExistingManager ? 'Create a new manager account instead' : 'Connect someone with an existing TripSangi account'}</button>
      </div>
      <select required aria-label='Hotel to connect this manager to' value={props.inviteForm.hotelId} onChange={(event) => props.onInviteChange('hotelId', event.target.value)} className='rounded-lg border bg-transparent p-2'><option value=''>Choose a hotel</option>{props.hotels.map((hotel) => <option key={hotel._id} value={hotel._id}>{hotel.name}</option>)}</select>
      <input required maxLength={120} autoComplete='name' placeholder='Manager full name' value={props.inviteForm.name} onChange={(event) => props.onInviteChange('name', event.target.value)} className='rounded-lg border bg-transparent p-2' />
      <input required type='email' autoComplete='email' placeholder='Manager login email' value={props.inviteForm.email} onChange={(event) => props.onInviteChange('email', event.target.value)} className='rounded-lg border bg-transparent p-2' />
      <label className='text-sm text-slate-600 dark:text-slate-300 md:col-span-2'>Manager phone number with country code<input required type='tel' autoComplete='tel' maxLength={24} placeholder='+91 98765 43210' value={props.inviteForm.phone} onChange={(event) => props.onInviteChange('phone', event.target.value)} className='mt-1 w-full rounded-lg border bg-transparent p-2' /><span className='text-xs text-slate-500'>{props.linkExistingManager ? 'Example: +919876543210. Existing accounts keep their current phone; you can update it after they accept.' : 'Example: +919876543210. This number is saved on the manager’s account.'}</span></label>
      {!props.linkExistingManager && <input required type='password' minLength={8} maxLength={128} autoComplete='new-password' placeholder='Initial password (at least 8 characters)' value={props.inviteForm.password} onChange={(event) => props.onInviteChange('password', event.target.value)} className='rounded-lg border bg-transparent p-2' />}
      <button disabled={!props.hotels.length} className='rounded-lg bg-blue-600 p-2 font-semibold text-white disabled:opacity-50 md:col-span-2'>{props.linkExistingManager ? 'Send manager invitation' : 'Create manager account'}</button>
      {props.inviteLink && <div className='break-all rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-100 md:col-span-2'><p className='font-semibold'>Secure invitation link</p><p>{props.inviteLink}</p><button type='button' onClick={props.onCopyInviteLink} className='mt-2 rounded-lg border px-3 py-1'>Copy link</button></div>}
    </form>

    <div className='grid gap-4 lg:grid-cols-2'>
      <div className='space-y-3'><h3 className='font-bold'>Managers connected to your hotels</h3>
        {props.assignments.map((assignment) => {
          const managerId = typeof assignment.managerId === 'string' ? assignment.managerId : assignment.managerId?._id || '';
          const managerName = typeof assignment.managerId === 'string' ? assignment.managerId : assignment.managerId?.name || assignment.managerId?.email || 'Manager';
          const managerEmail = typeof assignment.managerId === 'string' ? '' : assignment.managerId?.email || '';
          const managerPhone = typeof assignment.managerId === 'string' ? '' : assignment.managerId?.phone || '';
          const hotelId = typeof assignment.hotelId === 'string' ? assignment.hotelId : assignment.hotelId?._id || '';
          const assignedBy = typeof assignment.assignedBy === 'string' ? 'a hotel owner' : assignment.assignedBy?.name || 'a hotel owner';
          const editing = props.managerEdit?.managerId === managerId && props.managerEdit.hotelId === hotelId;
          return <article key={assignment._id} className='rounded-xl border bg-white p-3 dark:bg-gray-900'>
            <div className='flex items-center justify-between gap-2'><div><p className='font-semibold'>{managerName}</p><p className='text-xs text-slate-500'>{managerEmail} · {managerPhone || 'Phone not set'} · {hotelName(assignment.hotelId)} · {assignment.assignmentStatus} since {new Date(assignment.assignedAt).toLocaleDateString()} · Access added by {assignedBy}</p></div>
              {assignment.assignmentStatus === 'active' && hotelId && managerId && <div className='flex gap-2'><button type='button' onClick={() => props.onEdit(assignment)} className='rounded-lg border px-2 py-1 text-xs'>Edit manager</button><button type='button' onClick={() => props.onRemoveManager(hotelId, managerId)} className='rounded-lg border px-2 py-1 text-xs text-red-600'>Remove manager</button></div>}
            </div>
            {editing && props.managerEdit && <form onSubmit={props.onSaveEdit} className='mt-3 grid gap-2 sm:grid-cols-2'>
              <input required maxLength={120} aria-label='Manager name' value={props.managerEdit.name} onChange={(event) => props.onEditChange('name', event.target.value)} className='rounded-lg border bg-transparent p-2 text-sm' />
              <input required type='email' aria-label='Manager login email' value={props.managerEdit.email} onChange={(event) => props.onEditChange('email', event.target.value)} className='rounded-lg border bg-transparent p-2 text-sm' />
              <input required type='tel' maxLength={24} aria-label='Manager phone with country code' placeholder='+91 98765 43210' value={props.managerEdit.phone} onChange={(event) => props.onEditChange('phone', event.target.value)} className='rounded-lg border bg-transparent p-2 text-sm' />
              <input type='password' minLength={8} maxLength={128} autoComplete='new-password' aria-label='New manager password, optional' placeholder='New password (leave blank to keep current)' value={props.managerEdit.password} onChange={(event) => props.onEditChange('password', event.target.value)} className='rounded-lg border bg-transparent p-2 text-sm' />
              <div className='flex gap-2 sm:col-span-2'><button className='rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white'>Save manager details</button><button type='button' onClick={props.onCancelEdit} className='rounded-lg border px-3 py-2 text-xs'>Cancel</button></div>
            </form>}
          </article>;
        })}
        {props.assignments.length === 0 && <Empty message='No managers connected yet. Create a manager account to get started.' />}
      </div>
      <div className='space-y-3'><h3 className='font-bold'>Invitations</h3>{props.invitations.map((invitation) => <article key={invitation._id} className='flex items-center justify-between gap-2 rounded-xl border bg-white p-3 dark:bg-gray-900'><div><p className='font-semibold'>{invitation.employeeName}</p><p className='text-xs text-slate-500'>{invitation.email} · {hotelName(invitation.hotelId)} · {invitation.status}</p></div>{invitation.status === 'pending' && <button onClick={() => props.onRevokeInvite(invitation._id)} className='rounded-lg border px-3 py-1 text-xs text-red-600'>Revoke</button>}</article>)}{props.invitations.length === 0 && <Empty message='No invitations yet.' />}</div>
    </div>
  </section>;
}

function Empty({ message }: { message: string }) { return <p className='rounded-xl border border-dashed p-6 text-center text-sm text-slate-500'>{message}</p>; }
