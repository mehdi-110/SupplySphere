// PayFast service (Pakistan) — online payments through the PayFast
// payment gateway, which offers JazzCash, Easypaisa, debit/credit
// cards and bank accounts inside one checkout.
//
// PayFast flow (hosted checkout), verified against the public PayFast
// integration docs (gopayfast.com/docs):
//   1. POST form-encoded MERCHANT_ID + SECURED_KEY + BASKET_ID + TXNAMT
//      to /Ecommerce/api/Transaction/GetAccessToken and get a token.
//   2. Auto-submit a form to /Ecommerce/api/Transaction/PostTransaction
//      with MERCHANT_ID + TOKEN (+ BASKET_ID, TXNAMT and the redirect
//      URLs). The buyer pays on PayFast's page — card numbers and wallet
//      PINs never touch this server.
//   3. PayFast redirects the buyer to SUCCESS_URL / FAILURE_URL and
//      posts the result to CHECKOUT_URL (the IPN endpoint). The result
//      is trusted only when validation_hash matches:
//      sha256(basket_id + "|" + secured_key + "|" + merchant_id
//             + "|" + err_code). err_code "000" means the payment
//      succeeded.
//
// Endpoints:
//   Sandbox: https://ipguat.apps.net.pk
//   Live:    https://ipg1.apps.net.pk
//
// Configuration is env-only (see server/.env.example): PAYFAST_MERCHANT_ID,
// PAYFAST_SECURED_KEY, PAYFAST_SANDBOX (default "true"). Nothing here
// contains a real merchant credential. Stripe and PayPal are NOT used:
// Stripe does not support merchant accounts in Pakistan and PayPal
// does not let Pakistani accounts receive payments.

const crypto = require("crypto");

const SANDBOX_BASE_URL = "https://ipguat.apps.net.pk";
const LIVE_BASE_URL = "https://ipg1.apps.net.pk";

function config() {
  const merchantId = (process.env.PAYFAST_MERCHANT_ID || "").trim();
  const securedKey = (process.env.PAYFAST_SECURED_KEY || "").trim();
  const sandbox =
    String(process.env.PAYFAST_SANDBOX || "true").toLowerCase() !== "false";
  const baseUrl = (process.env.PAYFAST_BASE_URL || "").trim();
  return {
    merchantId,
    securedKey,
    sandbox,
    baseUrl: baseUrl || (sandbox ? SANDBOX_BASE_URL : LIVE_BASE_URL),
  };
}

// True only when the merchant credentials are present. The checkout
// routes answer 503 while this is false, so a missing setup can never
// take a buyer to a broken PayFast page.
function isConfigured() {
  const { merchantId, securedKey } = config();
  return merchantId.length > 0 && securedKey.length > 0;
}

function isSandbox() {
  return config().sandbox;
}

// One basket id per payment attempt. It is stored on the Payment
// record (gatewayBasketId) and is how the callback and the IPN find
// the payment again, so it must be unique.
function buildBasketId(orderId) {
  const suffix = String(orderId).slice(-8);
  return `SS-${suffix}-${Date.now()}`;
}

// Amounts are always PKR, two decimals, as a string — PayFast expects
// TXNAMT like "34200.00".
function formatAmount(amount) {
  return (Math.round(Number(amount) * 100) / 100).toFixed(2);
}

// Step 1: get a one-time access token for a basket. Throws an Error
// with a safe message (never the PayFast response body) on failure.
async function getAccessToken(basketId, amount) {
  const { merchantId, securedKey, baseUrl } = config();
  if (!merchantId || !securedKey) {
    throw new Error("PayFast is not configured");
  }
  const body = new URLSearchParams({
    MERCHANT_ID: merchantId,
    SECURED_KEY: securedKey,
    BASKET_ID: basketId,
    TXNAMT: formatAmount(amount),
  });
  let res;
  try {
    res = await fetch(`${baseUrl}/Ecommerce/api/Transaction/GetAccessToken`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
  } catch (err) {
    throw new Error("Could not reach PayFast. Please try again.");
  }
  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    // PayFast sometimes answers with a plain token string.
    data = null;
  }
  const token =
    data &&
    (data.ACCESS_TOKEN || data.access_token || data.token || data.Token);
  if (!res.ok || !token) {
    throw new Error("PayFast did not return a payment token");
  }
  return String(token);
}

// Step 2: the hosted-checkout URL and the form fields the buyer page
// auto-submits to it. SUCCESS_URL / FAILURE_URL send the buyer back to
// the order page; CHECKOUT_URL is the server-to-server IPN endpoint.
// The same URLs should also be set in the PayFast merchant dashboard.
function buildCheckoutForm({ token, basketId, amount, urls }) {
  const { merchantId, baseUrl } = config();
  return {
    url: `${baseUrl}/Ecommerce/api/Transaction/PostTransaction`,
    fields: {
      MERCHANT_ID: merchantId,
      TOKEN: token,
      BASKET_ID: basketId,
      TXNAMT: formatAmount(amount),
      CURRENCY_CODE: "PKR",
      SUCCESS_URL: urls.successUrl,
      FAILURE_URL: urls.failureUrl,
      CHECKOUT_URL: urls.ipnUrl,
    },
  };
}

// Step 3: verify PayFast's validation_hash. Returns false when the
// hash is missing or does not match — the payment must then NOT be
// applied, however convincing the rest of the callback looks.
function verifyValidationHash({ basketId, errCode, validationHash }) {
  const { merchantId, securedKey } = config();
  if (!validationHash || !merchantId || !securedKey) {
    return false;
  }
  const expected = crypto
    .createHash("sha256")
    .update(`${basketId}|${securedKey}|${merchantId}|${errCode}`)
    .digest("hex");
  return expected.toLowerCase() === String(validationHash).toLowerCase();
}

module.exports = {
  config,
  isConfigured,
  isSandbox,
  buildBasketId,
  formatAmount,
  getAccessToken,
  buildCheckoutForm,
  verifyValidationHash,
};
