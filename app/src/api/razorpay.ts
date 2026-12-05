/** Razorpay Checkout: takes the payer's card, UPI or netbanking details in Razorpay's own window, so none of it touches this app. */
export interface RazorpayCheckout {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  email?: string;
}

interface RzpWindow extends Window {
  Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, f: (r: { error?: { description?: string } }) => void) => void };
}

let loading: Promise<void> | undefined;
const loadScript = (): Promise<void> => {
  if ((window as RzpWindow).Razorpay) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => {
      loading = undefined;
      reject(new Error('Could not load the payment window. Check your connection and try again.'));
    };
    document.head.appendChild(s);
  });
  return loading;
};

/** Opens the payment window. Resolves when the payer has authorised, rejects with words to show if they closed it or it failed. */
export async function payWithRazorpay(c: RazorpayCheckout, name: string): Promise<void> {
  await loadScript();
  const Rzp = (window as RzpWindow).Razorpay;
  if (!Rzp) throw new Error('Could not load the payment window. Try again.');
  await new Promise<void>((resolve, reject) => {
    const rzp = new Rzp({
      key: c.keyId,
      order_id: c.orderId,
      amount: c.amount,
      currency: c.currency,
      name: 'Adsonly',
      description: name,
      prefill: { email: c.email },
      theme: { color: '#0f5132' },
      handler: () => resolve(),
      modal: { ondismiss: () => reject(new Error('Payment was not completed. Nothing was charged.')) },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r.error?.description ?? 'The payment did not go through. Nothing was charged.')));
    rzp.open();
  });
}
