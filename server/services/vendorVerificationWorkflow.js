// Compliance records keep the legacy `verified` value; owner-facing APIs
// expose it as `approved`. All post-KYC operations use this backend check.
export function isKycApproved(status) {
  return status === 'verified';
}

export function publicKycStatus(status) {
  if (status === 'verified') return 'approved';
  if (status === 'pending' || status === 'rejected') return status;
  return 'not_submitted';
}
