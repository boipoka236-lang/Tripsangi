import crypto from 'crypto';

export class RazorpayError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'RazorpayError';
    this.statusCode = statusCode;
  }
}

const getCredentials = () => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new RazorpayError('Online payment is not configured. Please contact support.', 503);
  }
  return { keyId, keySecret };
};

async function razorpayRequest(path, options = {}) {
  const { keyId, keySecret } = getCredentials();
  let response;
  try {
    response = await fetch(`https://api.razorpay.com${path}`, {
      ...options,
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
  } catch (error) {
    throw new RazorpayError('Could not connect to Razorpay. Please retry shortly.');
  }

  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    console.error('Razorpay API request failed:', response.status, data?.error?.code || 'unknown_error');
    throw new RazorpayError('Razorpay could not process this request. Please retry shortly.');
  }
  return { data, keyId };
}

export async function fetchRazorpayLinkedAccountReadiness(accountId, productId) {
  if (!/^acc_[A-Za-z0-9]+$/.test(accountId) || !/^acc_prd_[A-Za-z0-9]+$/.test(productId)) {
    throw new RazorpayError('Provide a valid Razorpay linked account and Route product configuration ID.', 400);
  }
  const accountPath = `/v2/accounts/${accountId}`;
  const { data: account } = await razorpayRequest(accountPath);
  const { data: product } = await razorpayRequest(`${accountPath}/products/${productId}`);
  const accountMatches = account?.id === accountId;
  const productMatches = product?.id === productId && product?.account_id === accountId && product?.product_name === 'route';
  const accountStatus = accountMatches ? account.status || 'unknown' : 'unknown';
  const productStatus = productMatches ? product.activation_status || 'unknown' : 'unknown';
  const settlements = product?.active_configuration?.settlements;
  const settlementConfigured = Boolean(settlements?.account_number && settlements?.ifsc_code);
  // The account can be "created" while the Route product itself is activated.
  const eligible = ['created', 'activated'].includes(accountStatus) && productStatus === 'activated' && settlementConfigured;
  const blockedStatus = [accountStatus, productStatus].find((status) =>
    ['suspended', 'rejected', 'under_review', 'needs_clarification'].includes(status));
  return {
    accountId: accountMatches ? account.id : '',
    accountStatus,
    productId: productMatches ? product.id : '',
    productStatus,
    activeConfiguration: Boolean(product?.active_configuration),
    settlementConfigured,
    eligible,
    linkedAccountStatus: eligible ? 'activated' : blockedStatus || 'submitted',
  };
}

export async function createRazorpayOrder({ bookingId, amountPaise, notes, transfers = [] }) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    throw new RazorpayError('The booking total is not a valid payment amount.', 400);
  }
  if (transfers.length && process.env.RAZORPAY_ROUTE_ENABLED !== 'true') {
    throw new RazorpayError('Marketplace payments are paused until Razorpay Route activation is confirmed.', 503);
  }
  const { data, keyId } = await razorpayRequest('/v1/orders', {
    method: 'POST',
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: String(bookingId),
      notes,
      ...(transfers.length ? { transfers } : {}),
    }),
  });
  if (typeof data?.id !== 'string' || data.amount !== amountPaise || data.currency !== 'INR') {
    throw new RazorpayError('Razorpay returned an invalid order response.');
  }
  return { id: data.id, amount: data.amount, currency: data.currency, keyId };
}

export function isValidRazorpayPaymentSignature({ orderId, paymentId, signature, keySecret }) {
  if (![orderId, paymentId, signature, keySecret].every((value) => typeof value === 'string' && value.length > 0)) {
    return false;
  }
  if (!/^[a-f\d]{64}$/i.test(signature)) return false;
  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  const suppliedSignature = Buffer.from(signature, 'hex');
  return suppliedSignature.length === expectedSignature.length && crypto.timingSafeEqual(suppliedSignature, expectedSignature);
}

export async function verifyCapturedRazorpayPayment({ orderId, paymentId, signature, amountPaise }) {
  const { keySecret } = getCredentials();
  if (!isValidRazorpayPaymentSignature({ orderId, paymentId, signature, keySecret })) {
    throw new RazorpayError('Payment signature is invalid.', 400);
  }

  const paymentPath = `/v1/payments/${encodeURIComponent(paymentId)}`;
  let { data: payment } = await razorpayRequest(paymentPath);
  if (
    payment?.order_id !== orderId ||
    payment?.amount !== amountPaise ||
    payment?.currency !== 'INR'
  ) {
    throw new RazorpayError('Payment details do not match this booking.', 400);
  }
  if (payment.status === 'authorized') {
    ({ data: payment } = await razorpayRequest(`${paymentPath}/capture`, {
      method: 'POST',
      body: JSON.stringify({ amount: amountPaise, currency: 'INR' }),
    }));
  }
  if (payment?.status !== 'captured') {
    throw new RazorpayError('Payment has not been captured; the booking is not confirmed.', 409);
  }
  return payment;
}

export async function fetchRazorpayPaymentTransfers(paymentId) {
  const { data } = await razorpayRequest(`/v1/payments/${encodeURIComponent(paymentId)}/transfers`);
  return Array.isArray(data?.items) ? data.items : [];
}

export async function reverseRazorpayTransfer(transferId, amountPaise, notes = {}) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) throw new RazorpayError('A valid transfer reversal amount is required.', 400);
  const { data } = await razorpayRequest(`/v1/transfers/${encodeURIComponent(transferId)}/reversals`, {
    method: 'POST', body: JSON.stringify({ amount: amountPaise, notes }),
  });
  if (typeof data?.id !== 'string') throw new RazorpayError('Razorpay did not confirm the transfer reversal.');
  return data;
}

export async function fetchRazorpayPaymentRefunds(paymentId) {
  const { data } = await razorpayRequest(`/v1/payments/${encodeURIComponent(paymentId)}/refunds`);
  return Array.isArray(data?.items) ? data.items : [];
}

export async function createRazorpayRefund(paymentId, amountPaise, notes) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) throw new RazorpayError('A valid refund amount is required.', 400);
  const { data } = await razorpayRequest(`/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: 'POST', body: JSON.stringify({ amount: amountPaise, notes }),
  });
  if (typeof data?.id !== 'string' || data.amount !== amountPaise) throw new RazorpayError('Razorpay returned an invalid refund response.');
  return data;
}
