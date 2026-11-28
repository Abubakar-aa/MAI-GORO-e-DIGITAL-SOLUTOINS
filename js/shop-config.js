// ═══════════════════════════════════════════════════════════
//  MAI GORO SHOP CONFIG — shared by all shop pages
//  (portal-services.html)
//  ★ EDIT your payment details HERE — every page picks it up.
// ═══════════════════════════════════════════════════════════

// Where customers send transfers:
const BANK_DETAILS = {
    bank:          'YOUR BANK NAME',              // ← EDIT  e.g. 'GTBank'
    accountName:   'MAI GORO E-DIGITAL SOLUTIONS', // ← EDIT your account name
    accountNumber: '0000000000'                   // ← EDIT  e.g. '0123456789'
};

// Business WhatsApp line (international format, no + sign):
const WHATSAPP_NUMBER = '2349067997551';

// Enable only on an isolated sandbox/staging website after its Supabase
// project contains the deployed Edge Functions and Paystack test keys. Keep
// false on the customer-facing production site until Paystack live
// credentials are configured.
const PAYSTACK_ACCOUNT_SETUP_ENABLED = true;
