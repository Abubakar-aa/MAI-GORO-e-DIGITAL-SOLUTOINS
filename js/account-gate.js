// ══════════════════════════════════════════════════════════════════════════
// MAI GORO — account activation gate (shared)
//
// A brand-new customer cannot use a signed-in page until they either create
// their virtual account (instant, no BVN or NIN needed) or choose to be served
// through the contact page / WhatsApp. Customers who already have a funding
// account or any real activity are never blocked.
//
// Used by portal customer pages, including funding and PIN order requests.
// Requires: the Supabase client `sb` (js/slider-config.js). Optional global
//           WHATSAPP_NUMBER (js/shop-config.js) — falls back to the main line.
// Exposes:  window.MGAccountGate.state(user, meta, balance) -> {unlocked}
//           window.MGAccountGate.open(user, meta)            -> shows the dialog
// ══════════════════════════════════════════════════════════════════════════
window.MGAccountGate = (function () {
    const GATE_KEY = 'mg_portal_unlock';
    // Scoped per account so a shared browser cannot hand one customer's
    // unlock to the next person who signs in on it.
    const keyFor = user => GATE_KEY + ':' + user.id;
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    async function state(user, meta, balance) {
        meta = meta || {};
        if (meta.portal_unlock || localStorage.getItem(keyFor(user))) return { unlocked: true };
        if (Number(balance || 0) > 0) return { unlocked: true };
        try {
            // All three checks run together so the page only waits once.
            // payment_accounts comes from sql/phase8-run-this-migration.sql —
            // until it exists that query fails, which keeps a new customer gated.
            const [acct, req, tx] = await Promise.all([
                sb.from('payment_accounts').select('id').eq('user_id', user.id).limit(1),
                sb.from('verify_requests').select('id').eq('user_id', user.id).limit(1),
                sb.from('wallet_transactions').select('id').eq('user_id', user.id).limit(1)
            ]);
            if (!acct.error && acct.data && acct.data.length) return { unlocked: true };
            // If we genuinely cannot tell, do not lock an existing customer out.
            if (req.error || tx.error) return { unlocked: true };
            const used = (req.data && req.data.length) > 0 || (tx.data && tx.data.length) > 0;
            return { unlocked: used };
        } catch (_) { return { unlocked: true }; }
    }

    async function signOut() {
        try { await sb.auth.signOut(); } catch (_) {}
        location.href = 'login.html';
    }

    // opts.enterLabel — wording of the button that dismisses the dialog
    // (the portal says "Enter my dashboard"; the funding page and the PIN
    // shop point back at the page the customer is actually on).
    function open(user, meta, opts) {
        meta = meta || {};
        opts = opts || {};
        if (document.getElementById('accountGate')) return;
        const waNumber = (typeof WHATSAPP_NUMBER !== 'undefined' && WHATSAPP_NUMBER) ? WHATSAPP_NUMBER : '2349067997551';
        const waLink = 'https://wa.me/' + waNumber + '?text=' + encodeURIComponent('Hello Mai Goro, I just opened my portal account and I would like to use a service. Please assist me.');
        const nameValue = esc(meta.full_name || meta.username || '');
        const phoneValue = esc(meta.phone || meta.phone_number || '');

        const gate = document.createElement('div');
        gate.className = 'account-gate';
        gate.id = 'accountGate';
        gate.hidden = true;
        gate.setAttribute('role', 'dialog');
        gate.setAttribute('aria-modal', 'true');
        gate.setAttribute('aria-labelledby', 'gateTitle');
        gate.innerHTML = `
            <div class="gate-card">
                <div id="gateIntro">
                    <div class="gate-icon"><i class="fa-solid fa-vault" aria-hidden="true"></i></div>
                    <p class="gate-eyebrow">One-time activation</p>
                    <h2 id="gateTitle">Create your virtual account</h2>
                    <p class="gate-sub">Before you can fund your wallet or place a request, generate your personal
                        virtual account. It is free, takes a few seconds, and needs no BVN or NIN.</p>
                </div>

                <form id="gateForm" novalidate>
                    <div class="gate-field">
                        <label for="gateName">Account name</label>
                        <input id="gateName" type="text" autocomplete="name" placeholder="Name your bank has on your account" value="${nameValue}">
                    </div>
                    <div class="gate-field">
                        <label for="gatePhone">Phone number</label>
                        <input id="gatePhone" type="tel" autocomplete="tel" inputmode="tel" placeholder="e.g. 08144372466" value="${phoneValue}">
                    </div>
                    <label class="gate-consent" for="gateConsent">
                        <input id="gateConsent" type="checkbox">
                        <span>I agree that Mai Goro may create a dedicated bank account in my name to receive my wallet funding.</span>
                    </label>
                    <button type="submit" class="gate-cta" id="gateSubmit">Generate my virtual account</button>
                    <p class="gate-msg" id="gateMsg" role="status" aria-live="polite"></p>
                </form>

                <div class="gate-or"><span>or</span></div>
                <p class="gate-alt-title">Rather do it with our team?</p>
                <p class="gate-alt-sub">Skip the virtual account for now and use any service through our contact page —
                    or chat with us on WhatsApp and we will handle everything for you.</p>
                <div class="gate-actions">
                    <a class="gate-btn" id="gateContact" href="contact.html"><i class="fa-solid fa-envelope" aria-hidden="true"></i> Use the contact page</a>
                    <a class="gate-btn gate-btn-wa" id="gateWa" href="${waLink}" target="_blank" rel="noreferrer"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Chat on WhatsApp</a>
                </div>

                <p class="gate-signout"><button type="button" id="gateSignOut">Sign out of this account</button></p>
            </div>`;
        document.body.appendChild(gate);

        const form = gate.querySelector('#gateForm');
        const msg = gate.querySelector('#gateMsg');
        const say = (text, ok) => { msg.textContent = text || ''; msg.classList.toggle('is-ok', !!ok); };

        const remember = mode => {
            localStorage.setItem(keyFor(user), mode);
            return sb.auth.updateUser({ data: { ...meta, portal_unlock: mode } }).catch(() => null);
        };

        const withBusy = async (el, label, run) => {
            const old = el.innerHTML;
            el.setAttribute('aria-disabled', 'true');
            el.style.pointerEvents = 'none';
            el.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> ' + label;
            try { await run(); } finally {
                el.innerHTML = old;
                el.removeAttribute('aria-disabled');
                el.style.pointerEvents = '';
            }
        };

        const fundingRows = account => {
            const rows = [['Bank', account.bank_name], ['Account number', account.account_number], ['Account name', account.account_name]]
                .filter(([, v]) => v)
                .map(([k, v]) => `<div class="funding-account-row"><span><span class="fa-label">${esc(k)}</span><span class="fa-value">${esc(v)}</span></span><button class="fa-copy" type="button" data-copy="${esc(v)}" aria-label="Copy ${esc(k)}">Copy</button></div>`)
                .join('');
            return `<div class="funding-account">${rows}</div>`;
        };

        const renderSuccess = (account, saved, providerError) => {
            const ok = document.createElement('div');
            ok.className = 'gate-success';
            ok.innerHTML = `
                <div class="gate-icon"><i class="fa-solid ${account ? 'fa-circle-check' : 'fa-hourglass-half'}" aria-hidden="true"></i></div>
                <h2>${account ? 'Your virtual account is ready' : 'Your account setup is in progress'}</h2>
                <p class="gate-sub">${account
                    ? 'Send funds to this account to top up your wallet. Use it only from your own bank account.'
                    : (providerError || 'Your virtual account will appear on your Wallet page as soon as it is ready.')}</p>
                ${account ? fundingRows(account) : ''}
                ${saved ? '' : '<p class="gate-note">Your profile could not be updated just now, so please check your account name in Account Settings later. You can still continue for now.</p>'}
                <button type="button" class="gate-cta" id="gateEnter">${esc(opts.enterLabel || 'Enter my dashboard')}</button>`;
            form.replaceWith(ok);
            ok.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
                const was = b.textContent;
                let done = false;
                try { await navigator.clipboard.writeText(b.dataset.copy); done = true; }
                catch (_) {
                    try {
                        const ta = document.createElement('textarea');
                        ta.value = b.dataset.copy;
                        ta.setAttribute('readonly', '');
                        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
                        document.body.appendChild(ta);
                        ta.select();
                        done = document.execCommand('copy');
                        ta.remove();
                    } catch (_) { done = false; }
                }
                if (!done) {
                    const v = b.parentElement && b.parentElement.querySelector('.fa-value');
                    if (v) {
                        const range = document.createRange();
                        range.selectNodeContents(v);
                        const sel = window.getSelection();
                        sel.removeAllRanges();
                        sel.addRange(range);
                    }
                }
                b.textContent = done ? 'Copied' : 'Selected — Ctrl+C';
                setTimeout(() => { b.textContent = was; }, 1500);
            });
            const intro = gate.querySelector('#gateIntro');
            if (intro) intro.hidden = true;
            const doneTitle = ok.querySelector('h2');
            if (doneTitle) { doneTitle.id = 'gateDoneTitle'; gate.setAttribute('aria-labelledby', 'gateDoneTitle'); }
            ok.querySelector('#gateEnter').addEventListener('click', closeGate);
            ok.querySelector('#gateEnter').focus();
        };

        form.addEventListener('submit', async e => {
            e.preventDefault();
            const name = gate.querySelector('#gateName').value.trim();
            const phone = gate.querySelector('#gatePhone').value.trim().replace(/[\s-]/g, '');
            const consent = gate.querySelector('#gateConsent').checked;
            const btn = gate.querySelector('#gateSubmit');

            if (name.length < 3) { say('Enter the name your bank has on your account.'); gate.querySelector('#gateName').focus(); return; }
            if (!/^(\+?234|0)[789][01]\d{8}$/.test(phone)) { say('Enter a valid Nigerian phone number.'); gate.querySelector('#gatePhone').focus(); return; }
            if (!consent) { say('Tick the box so we can create your virtual account.'); return; }

            say('');
            btn.disabled = true;
            btn.textContent = 'Creating your account…';

            // 1. Save the account name to the profile first, so nothing is lost
            //    if the provider call fails halfway through.
            let saved = true;
            try {
                const profile = { ...meta, full_name: name, phone, virtual_account_status: 'pending' };
                const r = await sb.auth.updateUser({ data: profile });
                if (r.error) saved = false; else Object.assign(meta, profile);
            } catch (_) { saved = false; }

            // 2. Ask the platform to assign the virtual account (no BVN needed).
            let account = null;
            let providerError = '';
            try {
                const { data, error } = await sb.functions.invoke('create-reserved-account', { body: { phone } });
                if (!error && data && data.account) account = data.account;
                else {
                    // Show the server's real reason, wherever supabase-js hid it:
                    // data, error.context, or a parsed/plain-text body.
                    const keys = ['error', 'message', 'msg', 'error_description', 'details'];
                    for (const part of [data, error && error.context, error && error.data]) {
                        let value = part;
                        if (typeof value === 'string') {
                            const text = value.trim();
                            try { value = JSON.parse(text); } catch (_) { if (text && text[0] !== '<' && text.length < 400) { providerError = text; break; } else continue; }
                        }
                        if (value && typeof value === 'object') {
                            for (const key of keys) {
                                if (typeof value[key] === 'string' && value[key].trim()) { providerError = value[key].trim(); break; }
                            }
                            if (providerError) break;
                        }
                    }
                    if (error) {
                        const ctx = error.context ?? error.data;
                        console.error('account gate: create-reserved-account failed:', error.message, '| context:',
                            typeof ctx === 'string' ? ctx.slice(0, 300) : ctx);
                    }
                }
            } catch (err) { account = null; console.error('account gate: invoke threw:', err); }

            // 3. The customer did their part — open the portal either way.
            try {
                await sb.auth.updateUser({ data: { ...meta, virtual_account_status: account ? 'active' : 'pending', portal_unlock: 'account' } });
            } catch (_) {}
            localStorage.setItem(keyFor(user), 'account');

            btn.disabled = false;
            btn.textContent = 'Generate my virtual account';
            renderSuccess(account, saved, providerError);
        });

        gate.querySelector('#gateContact').addEventListener('click', async e => {
            e.preventDefault();
            const el = e.currentTarget;
            await withBusy(el, 'Opening…', () => remember('contact'));
            location.href = 'contact.html';
        });
        gate.querySelector('#gateWa').addEventListener('click', async e => {
            e.preventDefault();
            const el = e.currentTarget;
            await withBusy(el, 'Opening…', () => remember('contact'));
            window.open(el.href, '_blank', 'noopener');
        });
        gate.querySelector('#gateSignOut').addEventListener('click', signOut);

        // Freeze the page behind the dialog.
        const behind = [document.querySelector('.page-container'), document.querySelector('main'), document.querySelector('.site-footer')]
            .filter(Boolean)
            .filter((el, i, arr) => arr.indexOf(el) === i);
        behind.forEach(el => { try { el.inert = true; } catch (_) {} });
        document.body.style.overflow = 'hidden';
        gate.hidden = false;
        gate.querySelector('#gateName').focus();

        function closeGate() {
            gate.hidden = true;
            document.body.style.overflow = '';
            behind.forEach(el => { try { el.inert = false; } catch (_) {} });
            gate.remove();
            const main = document.getElementById('portalMain');
            if (main) { main.setAttribute('tabindex', '-1'); main.focus({ preventScroll: true }); }
        }
    }

    return { state, open };
})();
