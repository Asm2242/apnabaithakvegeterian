let loading;
export function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve(true);
  if (loading) return loading;
  loading = new Promise(resolve => {
    const script = document.createElement("script");
    const timer = setTimeout(() => finish(false), 15000);
    function finish(ok) {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      if (!ok) { script.remove(); loading = null; }
      resolve(ok);
    }
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => finish(Boolean(window.Razorpay));
    script.onerror = () => finish(false);
    document.body.appendChild(script);
  });
  return loading;
}
