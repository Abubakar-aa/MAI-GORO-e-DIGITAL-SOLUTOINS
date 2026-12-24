(() => {
    const page = document.body.dataset.portalPage || 'dashboard';
    const menu = [
        ['dashboard', 'Dashboard', 'fa-gauge-high', 'portal.html'],
        ['transactions', 'Transactions', 'fa-receipt', 'portal-transactions.html'],
        ['settings', 'Account Settings', 'fa-user-gear', 'portal-settings.html'],
        ['services', 'Verification Services', 'fa-shield-halved', 'portal-services.html'],
        ['modification', 'Modification Menu', 'fa-user-pen', 'portal-modification.html'],
        ['cac', 'C.A.C Services', 'fa-briefcase', 'portal-cac.html'],
        ['history', 'Verification History', 'fa-list-check', 'portal-history.html'],
        ['pins', 'Exam PIN Orders', 'fa-graduation-cap', 'portal-exam-pins.html']
    ];
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    async function edgeFunctionErrorMessage(error,data,fallback){
        if(data?.message)return String(data.message);
        const response=error?.context;
        if(response&&typeof response.clone==='function'){
            try{const payload=await response.clone().json();if(payload?.message)return String(payload.message);if(payload?.error)return String(payload.error);}catch(e){}
            if(response.status)return `${fallback} (HTTP ${response.status}).`;
        }
        return fallback;
    }
    const money = n => '₦' + Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 });
    const date = value => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    const AVATAR_BUCKET = 'avatars';
    const AVATAR_MAX_BYTES = 10 * 1024 * 1024;
    const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    const safeAvatarUrl = url => /^https?:\/\//i.test(String(url || '')) ? String(url) : '';
    const avatarInitial = name => String(name || 'M').trim().charAt(0).toUpperCase() || 'M';
    const cleanMsg=m=>String(m||'').replace(/S8V/gi,'').replace(/\s{2,}/g,' ').trim();
    const renderAvatar = (el, url, name) => {
        if (!el) return;
        const safe = safeAvatarUrl(url);
        if (safe) {
            el.innerHTML = `<img src="${esc(safe)}" alt="" loading="lazy">`;
            el.classList.add('has-photo');
        } else {
            el.textContent = avatarInitial(name);
            el.classList.remove('has-photo');
        }
    };
    /* Shrink the chosen photo to at most 512px and re-encode as JPEG so a
       phone-camera picture stays small and uploads quickly. */
    const compressAvatar = file => new Promise((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            const max = 512;
            let width = img.naturalWidth || img.width;
            let height = img.naturalHeight || img.height;
            if (!width || !height) { reject(new Error('Could not read that image.')); return; }
            if (width > max || height > max) {
                const scale = Math.min(max / width, max / height);
                width = Math.max(1, Math.round(width * scale));
                height = Math.max(1, Math.round(height * scale));
            }
            const canvas = document.createElement('canvas');
            canvas.width = width; canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) { reject(new Error('Could not process that image.')); return; }
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not process that image.')), 'image/jpeg', 0.86);
        };
        img.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('Could not read that image.')); };
        img.src = objectUrl;
    });
    const content = document.getElementById('portalContent');
    const sidebar = document.getElementById('portalSidebarMount');

    sidebar.innerHTML = `
        <button type="button" class="rail-toggle" id="portalRailToggle" aria-expanded="false" aria-controls="portalShortcuts" aria-label="Account menu"><i class="fa-solid fa-bars"></i><span class="rail-toggle-label">Account Menu</span></button>
        <button type="button" class="rail-backdrop" id="railBackdrop" hidden aria-label="Close account menu"></button>
        <nav class="service-shortcuts" id="portalShortcuts" aria-label="Account shortcuts">
            <div class="rail-user"><a class="rail-avatar-link" href="portal-settings.html" aria-label="Change profile photo" title="Change profile photo"><div class="rail-avatar" id="railAvatar" style="display:grid;place-items:center;font-size:27px;font-weight:700;color:#fff;background:var(--brand)">M</div><span class="rail-avatar-cam" aria-hidden="true"><i class="fa-solid fa-camera"></i></span></a><h3 class="rail-name" id="railUserName">Customer</h3><div class="rail-wallet">Wallet: <strong class="rail-badge" id="railWalletBalance">…</strong></div></div>
            ${menu.map(([key,label,icon,url],i) => `${i===1?'<div class="rail-header-label">Account</div>':''}${i===3?'<div class="rail-header-label">Services</div>':''}<a class="rail-item ${page===key?'is-active':''}" href="${url}" ${page===key?'aria-current="page"':''}><i class="fa-solid ${icon}" aria-hidden="true"></i><span>${label}</span></a>`).join('')}
            <div class="rail-footer-links"><a class="rail-item" href="fund-wallet.html"><i class="fa-solid fa-building-columns"></i><span>Fund Wallet</span></a><a class="rail-item" href="portal-services.html"><i class="fa-solid fa-id-card"></i><span>New Verification</span></a><button type="button" class="rail-logout" id="railLogout"><i class="fa-solid fa-right-from-bracket"></i><span>Sign Out</span></button></div>
        </nav>`;

    const descriptions = {
        dashboard: `<section class="dashboard-header"><div class="user-greeting"><a class="user-avatar-wrap" href="portal-settings.html" aria-label="Change profile photo" title="Change profile photo"><div class="user-avatar" id="portalInitial">M</div><span class="user-avatar-cam" aria-hidden="true"><i class="fa-solid fa-camera"></i></span></a><div class="user-meta"><h1>Welcome, <span id="portalName">Customer</span></h1><p><span id="portalEmail">—</span><span id="portalPhone">—</span></p></div></div></section>
            <h2 class="portal-section-title">Wallet balance</h2><section class="dash-cards-row"><article class="dash-card"><div class="dash-card-title">Available balance</div><div class="dash-card-val" id="walletBalance">—</div><div class="dash-card-sub" id="walletSub">Loading your wallet…</div><div class="dash-card-actions"><a class="v-btn v-btn-copy" href="fund-wallet.html">Fund Wallet</a></div></article></section><h2 class="portal-section-title">Quick services</h2><section class="dash-cards-row quick-services"><a class="dash-card quick-service-card" href="portal-services.html"><div class="dash-card-title"><i class="fa-solid fa-shield-halved"></i> Verification Services</div><div class="dash-card-sub">Browse verification services and current prices.</div><span class="v-btn v-btn-copy">Open services <i class="fa-solid fa-arrow-right"></i></span></a><a class="dash-card quick-service-card" href="portal-exam-pins.html"><div class="dash-card-title"><i class="fa-solid fa-graduation-cap"></i> Exam PINs</div><div class="dash-card-sub">Browse and request available exam PINs.</div><span class="v-btn v-btn-copy">Browse PINs <i class="fa-solid fa-arrow-right"></i></span></a><a class="dash-card quick-service-card" href="portal-history.html"><div class="dash-card-title"><i class="fa-solid fa-list-check"></i> Verification History</div><div class="dash-card-sub">Review your submitted verification requests.</div><span class="v-btn v-btn-copy">View history <i class="fa-solid fa-arrow-right"></i></span></a></section>
            `,
        wallet: `<section class="dash-cards-row"><article class="dash-card"><div class="dash-card-title">Available balance</div><div class="dash-card-val" id="walletBalance">—</div><div class="dash-card-sub" id="walletSub">Loading your wallet…</div><div class="dash-card-actions"><a href="fund-wallet.html" class="v-btn v-btn-copy">Fund wallet</a><a href="portal-transactions.html" class="v-btn v-btn-copy">Transaction history</a></div></article><article class="dash-card"><div class="dash-card-title">Dedicated Funding Account</div><div id="fundingAccount"><div class="dash-card-val dash-card-val-sm" id="fundingAccountState">Checking…</div><div class="dash-card-sub" id="fundingAccountSub">Loading your assigned account details.</div></div><div class="dash-card-actions"><a href="fund-wallet.html" class="v-btn v-btn-copy">Funding options</a></div></article></section>`,
        transactions: `<section class="tx-panel"><div class="table-scroll"><table class="ledger-table"><thead><tr><th>Reference</th><th>Description</th><th>Amount</th><th>Balance</th><th>Status</th><th>Date</th></tr></thead><tbody id="txTableBody"><tr><td colspan="6">Loading your transactions…</td></tr></tbody></table></div></section>`,
        settings: `<section class="profile-grid"><article class="profile-card"><h3>Profile details</h3><p class="pc-sub">Update the contact details used for your account.</p><div class="profile-avatar-row"><button type="button" class="profile-avatar-btn" id="profAvatarPick" aria-label="Change profile photo"><span class="profile-avatar" id="profAvatarPreview">M</span><span class="profile-avatar-cam" aria-hidden="true"><i class="fa-solid fa-camera"></i></span><span class="profile-avatar-loading" id="profAvatarLoading" aria-hidden="true"><i class="fa-solid fa-spinner fa-spin"></i></span></button><div class="profile-avatar-actions"><strong class="profile-avatar-title">Profile photo</strong><p class="profile-avatar-hint">Tap the photo to change it. JPG, PNG or WebP, up to 10MB.</p><div class="profile-avatar-buttons"><button type="button" class="profile-upload-btn" id="profAvatarChoose"><i class="fa-solid fa-camera"></i> Choose photo</button><button type="button" class="profile-remove-btn" id="profAvatarRemove" hidden><i class="fa-regular fa-trash-can"></i> Remove</button></div></div><input id="profAvatarInput" type="file" accept="image/jpeg,image/png,image/webp" hidden></div><div class="profile-field"><label for="profName">Full name</label><input id="profName" type="text"></div><div class="profile-field"><label for="profEmail">Email address</label><input id="profEmail" type="email" readonly></div><div class="profile-field"><label for="profPhone">Phone number</label><input id="profPhone" type="tel"></div><div class="profile-field"><label for="profAddress">Address</label><input id="profAddress" type="text"></div><button class="profile-submit" id="profileSave" type="button">Save changes</button><div id="profileNotice" class="profile-notice" role="status"></div></article><article class="profile-card"><h3>Change password</h3><p class="pc-sub">Use at least 8 characters and enter your current password.</p><form id="passwordForm" novalidate><div class="profile-field"><label for="pwCurrent">Current password</label><input id="pwCurrent" type="password" autocomplete="current-password"></div><div class="profile-field"><label for="pwNew">New password</label><input id="pwNew" type="password" autocomplete="new-password"></div><div class="profile-field"><label for="pwConfirm">Confirm new password</label><input id="pwConfirm" type="password" autocomplete="new-password"></div><button class="profile-submit" id="pwSubmit" type="submit">Update password</button><div id="pwNotice" class="profile-notice" role="status"></div></form></article></section>`,
        services: `<h2 class="portal-section-title">Available Services &amp; Pricing</h2><p class="pc-sub">Choose a slip type and a lookup method below to generate your NIN or BVN slip, or scroll to More services for IPE clearance.</p><hr class="slip-divider" aria-hidden="true"><div class="slip-pills" id="slipPills" role="tablist" aria-label="Choose an identity section"><button class="slip-pill is-active" type="button" role="tab" aria-selected="true" data-pill="nin">NIN slips</button><button class="slip-pill" type="button" role="tab" aria-selected="false" data-pill="bvn">BVN slips</button></div><div class="slip-shop-panel" id="slipShopPanel"></div><h2 class="portal-section-title">More services</h2><div id="serviceGroups"><p class="orders-loading">Loading available services…</p></div><section class="request-panel" id="serviceRequestPanel" hidden></section>`,
        modification: `<h2 class="portal-section-title">Modification Menu</h2><div class="inperson-note" role="note"><strong><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i> Coming soon</strong><p>NIN and BVN corrections — name, date of birth and phone number — are being upgraded and will be available here shortly. Nothing is charged until they go live.</p></div><p class="pc-sub">Need a correction urgently? <a href="contact.html">Contact our team</a> and we will advise you.</p>`,
        cac: `<h2 class="portal-section-title">C.A.C registration services</h2><p class="pc-sub">Have ready: the proposed names, your full name, NIN and phone number, plus your passport photograph and signature (JPG or PNG, up to 5MB each) — they are uploaded securely with the request.</p><div id="serviceGroups"><p class="orders-loading">Loading available services…</p></div><section class="request-panel" id="serviceRequestPanel" hidden></section>`,
        history: `<section class="portal-orders"><p class="orders-loading" id="verifyState">Loading your verification requests…</p><div id="verifyList"></div></section>`,
        pins: `<h2 class="portal-section-title">Browse exam PINs</h2><p class="pc-sub">Choose an exam PIN below and request it here — no payment is taken up front. Your PIN orders and deliveries appear under Your PIN orders.</p><div id="serviceGroups"><p class="orders-loading">Loading available PINs…</p></div><section class="request-panel" id="serviceRequestPanel" hidden></section><h2 class="portal-section-title">Your PIN orders</h2><section class="portal-orders"><p class="orders-loading" id="ordersState">Loading your orders…</p><div id="ordersList"></div></section>`
    };
    content.innerHTML = descriptions[page] || descriptions.dashboard;

    document.getElementById('portalRailToggle').addEventListener('click', () => {
        const open = !document.body.classList.contains('service-rail-open');
        document.body.classList.toggle('service-rail-open', open);
        document.getElementById('portalRailToggle').setAttribute('aria-expanded', String(open));
        document.getElementById('railBackdrop').hidden = !open;
    });
    document.getElementById('railBackdrop').addEventListener('click', () => {
        document.body.classList.remove('service-rail-open');
        document.getElementById('portalRailToggle').setAttribute('aria-expanded', 'false');
        document.getElementById('railBackdrop').hidden = true;
    });

    /* ── Account activation gate ───────────────────────────────────────
       The dialog itself lives in js/account-gate.js so fund-wallet.html and
       the PIN product flow can reuse the same account gate.
       the portal still works — it just skips the gate. */
    const accountGate = window.MGAccountGate;
    const activationGateState = (user, meta, balance) =>
        accountGate ? accountGate.state(user, meta, balance) : Promise.resolve({ unlocked: true });
    const openAccountGate = (user, meta) => {
        if (!accountGate) { console.warn('js/account-gate.js did not load — activation gate skipped'); return; }
        accountGate.open(user, meta);
    };

    function redirectToLogin(reason) {
        const next = encodeURIComponent(location.pathname.split('/').pop() || 'portal.html');
        const suffix = reason ? '&reason=' + encodeURIComponent(reason) : '';
        location.replace('login.html?next=' + next + suffix);
    }

    async function start() {
        let sessionResult;
        try {
            sessionResult = await sb.auth.getSession();
        } catch (err) {
            console.error('Could not read the login session:', err);
            redirectToLogin('session_expired');
            return;
        }
        const { data, error } = sessionResult || {};
        if (error || !data?.session?.user) {
            redirectToLogin(error ? 'session_expired' : 'login_required');
            return;
        }
        const user = data.session.user;
        /* Supabase refreshes the session automatically while the browser is
           open. Do not force a client-side time limit here: it used to sign
           customers out after 2 hours even when their session was still valid. */
        const meta = user.user_metadata || {};
        const name = meta.full_name || meta.username || (user.email || '').split('@')[0] || 'Customer';
        const put = (id,value) => { const el=document.getElementById(id); if(el) el.value=value ?? ''; };
        const set = (id,value) => { const el=document.getElementById(id); if(el) el.textContent=value ?? ''; };
        set('railUserName',name);
        renderAvatar(document.getElementById('railAvatar'), meta.avatar_url, name);
        renderAvatar(document.getElementById('portalInitial'), meta.avatar_url, name);
        renderAvatar(document.getElementById('profAvatarPreview'), meta.avatar_url, name);
        set('portalName',name); set('portalEmail',user.email || '—'); set('portalPhone',meta.phone || 'Phone not added');
        put('profName',name); put('profEmail',user.email || ''); put('profPhone',meta.phone); put('profAddress',meta.address);
        let walletRaw = 0;
        try {
            const {data: wallet,error:walletError}=await sb.from('wallets').select('balance').eq('user_id',user.id).maybeSingle();
            if(walletError) throw walletError;
            walletRaw=Number(wallet?.balance||0);
            const amount=money(wallet?.balance || 0); set('railWalletBalance',amount); set('walletBalance',amount);
            set('walletSub',wallet?'Live balance from your wallet account':'No wallet account has been opened yet.');
        } catch (_) { set('railWalletBalance','Unavailable'); set('walletBalance','Unavailable'); set('walletSub','Could not load your balance. Refresh to retry.'); }
        const gate = await activationGateState(user, meta, walletRaw);
        document.getElementById('portalLoading').classList.add('gone');
        document.getElementById('portalMain').classList.add('ready');
        document.getElementById('railLogout').addEventListener('click', logout);
        document.getElementById('logoutBtn')?.addEventListener('click', logout);
        document.getElementById('mobileLogout')?.addEventListener('click', e=>{e.preventDefault();logout();});
        document.getElementById('profileSave')?.addEventListener('click', async()=>{
            const notice=document.getElementById('profileNotice'); notice.className='profile-notice visible';
            const full_name=document.getElementById('profName').value.trim(), phone=document.getElementById('profPhone').value.trim(), address=document.getElementById('profAddress').value.trim();
            if(!full_name){notice.textContent='Enter your full name.';return;}
            const btn=document.getElementById('profileSave');btn.disabled=true;
            const {error:saveError}=await sb.auth.updateUser({data:{...meta,full_name,phone,address}});
            btn.disabled=false; notice.classList.add(saveError?'err':'ok'); notice.textContent=saveError?'Could not save your profile. Please try again.':'Profile updated.';
            if(!saveError){set('railUserName',full_name);set('portalName',full_name);}
        });
        /* ── Profile picture ─────────────────────────────────────────────
           The image goes to the public `avatars` bucket under the customer's
           own user id, and the public URL is saved in auth metadata as
           avatar_url. Older photos are deleted after a successful replace. */
        const avatarInput=document.getElementById('profAvatarInput');
        const avatarPreview=document.getElementById('profAvatarPreview');
        const avatarRemove=document.getElementById('profAvatarRemove');
        const avatarPick=document.getElementById('profAvatarPick');
        const avatarChoose=document.getElementById('profAvatarChoose');
        const avatarNotice=document.getElementById('profileNotice');
        const setAvatarBusy=busy=>{
            if(avatarPick){ avatarPick.classList.toggle('is-busy',busy); avatarPick.disabled=busy; avatarPick.setAttribute('aria-busy',String(busy)); }
            if(avatarChoose) avatarChoose.disabled=busy;
            if(avatarRemove) avatarRemove.disabled=busy;
        };
        const avatarSay=(text,ok)=>{ if(!avatarNotice) return; avatarNotice.className='profile-notice visible '+(ok?'ok':'err'); avatarNotice.textContent=text; };
        const avatarPathFromUrl=url=>{
            const marker='/storage/v1/object/public/'+AVATAR_BUCKET+'/';
            const safe=safeAvatarUrl(url);
            if(!safe.includes(marker)) return '';
            return decodeURIComponent(safe.split(marker)[1].split('?')[0]);
        };
        const removeStoredAvatar=async url=>{
            const path=avatarPathFromUrl(url);
            if(!path) return;
            try{ await sb.storage.from(AVATAR_BUCKET).remove([path]); }catch(_){}
        };
        const paintAvatars=url=>{
            renderAvatar(avatarPreview,url,name);
            renderAvatar(document.getElementById('railAvatar'),url,name);
            renderAvatar(document.getElementById('portalInitial'),url,name);
        };
        if(avatarRemove) avatarRemove.hidden=!safeAvatarUrl(meta.avatar_url);
        [avatarPick,avatarChoose].forEach(btn=>btn?.addEventListener('click',()=>{ if(!avatarInput||avatarInput.disabled) return; avatarInput.click(); }));
        avatarInput?.addEventListener('change', async()=>{
            const file=avatarInput.files && avatarInput.files[0];
            if(!file) return;
            if(!AVATAR_TYPES.includes(file.type)){ avatarSay('Choose a JPG, PNG or WebP image.',false); avatarInput.value=''; return; }
            if(file.size>AVATAR_MAX_BYTES){ avatarSay('That photo is larger than 10MB. Choose a smaller one.',false); avatarInput.value=''; return; }
            avatarInput.disabled=true; setAvatarBusy(true); avatarSay('Uploading your photo…',true);
            try{
                const blob=await compressAvatar(file);
                const path=user.id+'/avatar-'+Date.now()+'.jpg';
                const {error:uploadError}=await sb.storage.from(AVATAR_BUCKET).upload(path,blob,{contentType:'image/jpeg',upsert:false});
                if(uploadError) throw uploadError;
                const {data:pub}=sb.storage.from(AVATAR_BUCKET).getPublicUrl(path);
                const url=pub?.publicUrl||'';
                if(!url) throw new Error('Could not create the photo link.');
                const oldUrl=meta.avatar_url;
                const {error:metaError}=await sb.auth.updateUser({data:{...meta,avatar_url:url}});
                if(metaError) throw metaError;
                meta.avatar_url=url; paintAvatars(url);
                if(avatarRemove) avatarRemove.hidden=false;
                await removeStoredAvatar(oldUrl);
                avatarSay('Profile photo updated.',true);
            }catch(err){
                const msg=/bucket/i.test(String(err?.message||''))
                    ? 'Profile photo storage is not set up yet. Please contact support.'
                    : (err?.message||'Could not upload your photo. Please try again.');
                avatarSay(msg,false);
            }
            finally{ setAvatarBusy(false); avatarInput.disabled=false; avatarInput.value=''; }
        });
        avatarRemove?.addEventListener('click', async()=>{
            if(!confirm('Remove your profile photo?')) return;
            const oldUrl=meta.avatar_url;
            setAvatarBusy(true);
            try{
                const {error}=await sb.auth.updateUser({data:{...meta,avatar_url:null}});
                if(error) throw error;
                meta.avatar_url=null; paintAvatars(null);
                avatarRemove.hidden=true;
                await removeStoredAvatar(oldUrl);
                avatarSay('Profile photo removed.',true);
            }catch(err){ avatarSay(err?.message||'Could not remove your photo.',false); }
            finally{ setAvatarBusy(false); }
        });
        document.getElementById('passwordForm')?.addEventListener('submit',async e=>{
            e.preventDefault();const notice=document.getElementById('pwNotice'),btn=document.getElementById('pwSubmit');notice.className='profile-notice visible';
            const current=document.getElementById('pwCurrent').value,next=document.getElementById('pwNew').value,confirm=document.getElementById('pwConfirm').value;
            if(!current||!next){notice.textContent='Fill in your current and new password.';return;} if(next.length<8){notice.textContent='New password must be at least 8 characters.';return;} if(next!==confirm){notice.textContent='New passwords do not match.';return;}
            btn.disabled=true;try{const auth=await sb.auth.signInWithPassword({email:user.email,password:current});if(auth.error)throw new Error('Current password is not correct.');const result=await sb.auth.updateUser({password:next});if(result.error)throw result.error;e.target.reset();notice.classList.add('ok');notice.textContent='Password updated.';}catch(err){notice.classList.add('err');notice.textContent=err.message||'Could not update password.';}finally{btn.disabled=false;}
        });
        if(!gate.unlocked) openAccountGate(user, meta);
        await loadPage(user);
    }
    async function logout(){await sb.auth.signOut();location.href='login.html';}

    async function loadPage(user) {
        if(page==='wallet'){
            const {data,error}=await sb.from('payment_accounts').select('bank_name,account_number,account_name,status').eq('user_id',user.id).limit(1);
            const account=data?.[0];
            if(error){document.getElementById('fundingAccountState').textContent='Temporarily unavailable';document.getElementById('fundingAccountSub').textContent='Could not read funding account details.';return;}
            if(!account){document.getElementById('fundingAccountState').textContent='No assigned account';document.getElementById('fundingAccountSub').textContent='A personal virtual account will appear here if a payment provider assigns one. Use Funding options to see current ways to add funds.';return;}
            document.getElementById('fundingAccount').innerHTML=`<div class="funding-account">${[['Bank',account.bank_name],['Account number',account.account_number],['Account name',account.account_name]].filter(([,v])=>v).map(([k,v])=>`<div class="funding-account-row"><span><span class="fa-label">${esc(k)}</span><span class="fa-value">${esc(v)}</span></span><button class="fa-copy" type="button" data-copy="${esc(v)}" aria-label="Copy ${esc(k)}">Copy</button></div>`).join('')}</div><p class="funding-warning">Only use account details shown here for your own profile.</p>`;
            document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>navigator.clipboard?.writeText(b.dataset.copy));
        }
        if(page==='transactions') await loadTransactions(user);
        if(page==='services'||page==='cac'||page==='pins') await loadServices();
        if(page==='history') await loadHistory(user);
        if(page==='pins') await loadPinOrders(user);
    }
    async function loadTransactions(user){
        const body=document.getElementById('txTableBody');let result=await sb.from('wallet_transactions').select('reference,amount,balance_before,balance_after,status,type,description,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100);
        if(result.error) result=await sb.from('wallet_transactions').select('reference,amount,status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100);
        const {data,error}=result;
        if(error){body.innerHTML='<tr><td colspan="6">Could not load transactions. Refresh to retry.</td></tr>';return;}if(!data?.length){body.innerHTML='<tr><td colspan="6">No transactions yet.</td></tr>';return;}
        body.innerHTML=data.map(t=>{const type=String(t.type||'').toLowerCase(),debit=type==='service'||/debit|charge|purchase|payment/i.test(type)||Number(t.amount)<0;const status=String(t.status||'pending').toLowerCase();const label={completed:'Completed',approved:'Completed',successful:'Completed',pending:'Pending',processing:'Processing',failed:'Failed',rejected:'Failed',refunded:'Refunded'}[status]||esc(status);const balance=t.balance_before!=null&&t.balance_after!=null?`${money(t.balance_before)} → ${money(t.balance_after)}`:'—';return `<tr><td class="tx-ref" data-label="Reference">${esc(t.reference||'—')}</td><td data-label="Description">${esc(t.description||type||'Wallet transaction')}</td><td class="tx-amt ${debit?'debit':'credit'}" data-label="Amount">${debit?'−':'+'}${money(Math.abs(Number(t.amount)||0))}</td><td data-label="Balance">${balance}</td><td data-label="Status">${label}</td><td class="tx-date" data-label="Date">${date(t.created_at)}</td></tr>`}).join('');
    }
    /* Category identity for the pricing cards: accent colour + icon. */
    const CATEGORIES={
        nin:{title:'NIN Verification',icon:'fa-id-card'},
        bvn:{title:'BVN Verification',icon:'fa-building-columns'},
        cac:{title:'C.A.C Registration',icon:'fa-briefcase'},
        exam:{title:'Exam PINs',icon:'fa-graduation-cap'},
        ipe:{title:'IPE Clearance',icon:'fa-bolt'},
        modification:{title:'Modification Menu',icon:'fa-user-pen'}
    };
    /* Per-service icons were dropped along with the card badge row (each card
       now shows its own preview image instead). */
    const SERVICE_IMAGES={
        nin_search:'nin.webp',nin_search_v3:'nin.webp',nin_search_v4:'nin.webp',nin_search_v5:'nin.webp',
        nin_by_phone:'nin.webp',nin_by_phone_v3:'nin.webp',nin_ipe_clearance:'nin.webp',nin_personalization_express:'nin.webp',ipe_clearance:'nin.webp',
        nin_standard_slip:'standard.jpeg',nin_premium_slip:'premium.jpeg',nin_validation:'nin.webp',
        nin_modification:'nin.webp',
        bvn_search:'bvncard.jpeg',bvn_pro:'bvncard.jpeg',bvn_by_phone:'bvncard.jpeg',
        bvn_premium_slip:'bvncard.jpeg',bvn_modification:'bvncard.jpeg',
        cac_business_name:'company.webp',cac_company_ltd:'company.webp',cac_organization_registration:'company.webp',
        mod_nin_name:'nin.webp',mod_nin_dob:'nin.webp',mod_nin_phone:'nin.webp',
        mod_bvn_name:'bvncard.jpeg',mod_bvn_dob:'bvncard.jpeg',mod_bvn_phone:'bvncard.jpeg'
    };
    const SERVICE_CATEGORY_IMAGES={nin:'nin.webp',bvn:'bvncard.jpeg',cac:'company.webp',exam:'pin.webp',ipe:'nin.webp',modification:'nin.webp'};
    const PIN_PRODUCT_IMAGES={waec:'waec.png',neco:'neco-token.png',nabteb:'nabteb.png',nbais:'nbais.png'};
    function serviceImageMarkup(file,alt){
        if(!file)return '';
        return `<span class="svc-card-image"><img src="img/services/${esc(file)}" alt="${esc(alt)}" loading="lazy" decoding="async"></span>`;
    }
    /* Agency identifiers were dropped along with the card badge row (each card
       now shows its own preview image instead). Kept out of the markup on
       purpose — do not reintroduce text-and-icon chips on the cards. */
    /* The services page switches between the NIN and BVN catalogues with the
       two pills at the top instead of making customers scroll between groups. */
    function setupSlipPills(services){
        const pills=document.getElementById('slipPills');
        if(!pills)return;
        const show=cat=>{
            pills.querySelectorAll('.slip-pill').forEach(button=>{
                const on=button.dataset.pill===cat;
                button.classList.toggle('is-active',on);
                button.setAttribute('aria-selected',String(on));
            });
            document.querySelectorAll('#serviceGroups .svc-group').forEach(group=>{
                group.hidden=group.dataset.cat!==cat&&group.dataset.cat!=='ipe';
            });
            renderSlipShop(cat,services);
        };
        pills.addEventListener('click',event=>{const button=event.target.closest('.slip-pill');if(button)show(button.dataset.pill);});
        const params=new URLSearchParams(location.search);
        show(params.get('service')&&params.get('service').startsWith('bvn')?'bvn':params.get('category')==='bvn'?'bvn':'nin');
    }
    /* The slip shop panel sits directly under the pills — no service cards to
       click first. Switching pills re-renders it for the other identity. */
    function renderSlipShop(kind,services){
        const holder=document.getElementById('slipShopPanel');
        if(!holder)return;
        openSlipPanel(holder,kind==='bvn'?'bvn':'nin',services||[]);
    }
    /* Old deep links (?service=nin_search / nin_by_phone / bvn_search) simply
       activate the matching tab; the panel is already on the page. */
    function activateSlipTab(cat){
        const pills=document.getElementById('slipPills');
        if(!pills)return;
        const button=pills.querySelector('[data-pill="'+cat+'"]');
        if(button&&!button.classList.contains('is-active'))button.click();
    }
    async function loadServices(){
        /* Modification is temporarily marked Coming Soon — no catalogue, no ordering. */
        if(page==='modification') return;
        /* Old "Browse Exam PINs" links pointed at this page with ?category=exam;
           the PIN catalogue now lives on its own Exam PIN Orders page. */
        if(page==='services'&&new URLSearchParams(location.search).get('category')==='exam'){location.replace('portal-exam-pins.html');return;}
        const root=document.getElementById('serviceGroups');
        let result=await sb.from('verify_services').select('code,name,category,price,active,description').eq('active',true);
        if(result.error) result=await sb.from('verify_services').select('code,name,price,active,description').eq('active',true);
        if(result.error) result=await sb.from('verify_services').select('code,name,price,active').eq('active',true);
        const {data,error}=result;
        if(error){root.innerHTML='<p class="orders-empty">Services are temporarily unavailable. Refresh to retry.</p>';return;}
        const allowed={
            nin:['nin_ipe_clearance','nin_personalization_express','nin_validation'],
            bvn:['bvn_by_phone'],
            ipe:['ipe_clearance'],
            exam:['neco_token','waec_result_checker','nabteb_token','nbais_token'],
            cac:['cac_business_name','cac_company_ltd','cac_organization_registration'],
            modification:['mod_nin_name','mod_bvn_name','mod_nin_dob','mod_bvn_dob','mod_nin_phone','mod_bvn_phone']
        };
        /* The main services catalogue also exposes the C.A.C cards; its
           dedicated side-panel page remains available. */
        const pageCategories={services:['nin','bvn','ipe'],modification:['modification'],cac:['cac'],pins:['exam']}[page]||Object.keys(allowed);
        const names={nin_by_phone:'NIN Phone Number',nin_search:'NIN Verification',nin_search_v3:'NIN Verification V3',nin_search_v4:'NIN Search V4',nin_search_v5:'NIN Verification V5',nin_by_phone_v3:'NIN By Phone V3',nin_ipe_clearance:'Personalization Services',nin_personalization_express:'Express Personalization',nin_validation:'NIN Validation',ipe_clearance:'IPE Clearance',bvn_search:'BVN Verification',bvn_by_phone:'BVN Retrieval by Phone',cac_business_name:'CAC Business Name Registration',cac_company_ltd:'CAC Limited Company Registration',cac_organization_registration:'CAC Organization Registration',mod_nin_name:'Correction of Name NIN',mod_bvn_name:'Correction of Name BVN',mod_nin_dob:'Correction of DOB NIN',mod_bvn_dob:'Correction of DOB BVN',mod_nin_phone:'Change of Phone Number NIN',mod_bvn_phone:'Change of Phone Number BVN'};
        const groups=[];let products=[];
        for(const [cat,codes] of Object.entries(allowed)){
            if(!pageCategories.includes(cat))continue;
            const rows=(data||[]).filter(service=>codes.includes(service.code)).sort((a,b)=>codes.indexOf(a.code)-codes.indexOf(b.code));
            if(cat==='exam'){
                const pins=await sb.from('pin_products').select('id,exam,name,price,stock_count').eq('active',true).order('price');
                products=pins.error?[]:(pins.data||[]);
                const cards=products.map(pinCard).concat(rows.map(service=>serviceCard(service,names[service.code]||service.name,cat)));
                const note=pins.error?'<p class="svc-group-note">Exam PIN prices could not be loaded. Refresh to try again.</p>':'';
                if(cards.length||pins.error)groups.push(serviceGroup(cat,cards,note));
                continue;
            }
            const cards=rows.map(service=>serviceCard(service,names[service.code]||service.name,cat));
            if(cat==='bvn')cards.push(categoryShortcutCard('BVN Modification','BVN name, date-of-birth and phone-number corrections are coming soon.','portal-modification.html','Coming soon','fa-user-pen','bvn','Coming soon'));
            if(!cards.length)continue;
            groups.push(serviceGroup(cat,cards,''));
        }
        const emptyHint=page==='modification'?'No corrections are listed yet. <small>Site owner: run <b>sql/RUN-ALL-PENDING-MIGRATIONS.sql</b> in the Supabase SQL Editor, then refresh this page.</small>':page==='cac'?'No C.A.C services are listed yet. <small>Site owner: run <b>sql/RUN-ALL-PENDING-MIGRATIONS.sql</b> in the Supabase SQL Editor, then refresh this page.</small>':page==='pins'?'No exam PINs are listed yet. <small>Site owner: run <b>sql/RUN-ALL-PENDING-MIGRATIONS.sql</b> in the Supabase SQL Editor, then refresh this page.</small>':'No services are currently available.';
        root.innerHTML=groups.join('')||`<p class="orders-empty">${emptyHint}</p>`;
        if(page==='services')setupSlipPills(data||[]);
        await openServiceRequest(data||[]);
        await openPinOrderRequest(products);
        const requestedCategory=new URLSearchParams(location.search).get('category');
        if(requestedCategory&&Object.prototype.hasOwnProperty.call(allowed,requestedCategory)){
            // Chrome drops a smooth scrollIntoView that fires while the page is
            // still loading, so wait for the load event when we are still early.
            const scrollToGroup=()=>document.querySelector(`.svc-group[data-cat="${requestedCategory}"]`)?.scrollIntoView({behavior:'smooth',block:'start'});
            if(document.readyState==='complete')scrollToGroup();else window.addEventListener('load',scrollToGroup,{once:true});
        }
    }
    /* Request links stay on whichever portal page the customer is browsing. */
    const here = location.pathname.split('/').pop() || 'portal-services.html';
    /* The service card is one component for every service: icon, name, what it
       does, the live price and the action that opens the request form. */
    function serviceCard(service,name,cat){
        const price=Number(service.price)||0;
        const noImage=['nin_ipe_clearance','nin_personalization_express','nin_validation','ipe_clearance'].includes(service.code);
        const image=noImage?'':(SERVICE_IMAGES[service.code]||SERVICE_CATEGORY_IMAGES[cat]||'pin.webp');
        return `<a class="svc-card${image?' has-image':''}" data-cat="${cat}" href="${esc(here)}?service=${encodeURIComponent(service.code)}#serviceRequestPanel">`
            +(image?serviceImageMarkup(image,name):'')
            +`<h3 class="svc-card-title">${esc(name)}</h3>`
            +`<p class="svc-card-desc">${esc(service.description||service.name)}</p>`
            +`<span class="svc-card-foot"><span class="svc-card-price${price?'':' is-request'}">${price?money(price):'Price on request'}</span>`
            +`<span class="svc-card-cta">Start request<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></span></a>`;
    }
    function categoryShortcutCard(name,description,url,action,icon,cat,priceLabel){
        const image=SERVICE_CATEGORY_IMAGES[cat]||'pin.webp';
        return `<a class="svc-card has-image" data-cat="${cat}" href="${esc(url)}">`
            +serviceImageMarkup(image,name)
            +`<h3 class="svc-card-title">${esc(name)}</h3>`
            +`<p class="svc-card-desc">${esc(description)}</p>`
            +`<span class="svc-card-foot"><span class="svc-card-price is-request">${esc(priceLabel||'Correction options')}</span>`
            +`<span class="svc-card-cta">${esc(action)}<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></span></a>`;
    }
    function pinCard(product){
        const exam=String(product.exam||'').trim();
        const image=PIN_PRODUCT_IMAGES[exam.toLowerCase()]||'pin.webp';
        const stock=Number(product.stock_count)||0;
        const available=stock>0;
        const href=available?`${esc(here)}?pin_product=${encodeURIComponent(product.id)}#serviceRequestPanel`
            :`https://wa.me/${esc(WHATSAPP_NUMBER)}?text=${encodeURIComponent(`Hello, do you have ${exam} PIN available? I want to buy.`)}`;
        return `<a class="svc-card has-image${available?'':' is-unavailable'}" data-cat="exam" href="${href}"${available?'':' target="_blank" rel="noopener"'}>`
            +serviceImageMarkup(image,`${exam} PIN preview`)
            +`<span class="pin-stock${available?' in':' out'}"><i class="fa-solid ${available?'fa-circle-check':'fa-circle-xmark'}" aria-hidden="true"></i>${available?`${stock} available`:'Not available'}</span>`
            +`<h3 class="svc-card-title">${esc(product.name||exam||'Exam PIN')}</h3>`
            +`<p class="svc-card-desc">Exam PIN for ${esc(exam||'your exam')}.</p>`
            +`<span class="svc-card-foot"><span class="svc-card-price">${money(product.price)}</span>`
            +`<span class="svc-card-cta">${available?'Buy PIN':'Contact us'}<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></span></a>`;
    }
    function serviceGroup(cat,cards,foot,title){
        const meta=CATEGORIES[cat]||{title:'Services',icon:'fa-shield-halved'};
        const count=cards.length;
        const sub=count?`${count} service${count===1?'':'s'} available`:'Pricing temporarily unavailable';
        return `<section class="svc-group" data-cat="${cat}">`
            +`<header class="svc-group-head"><span class="svc-group-icon" aria-hidden="true"><i class="fa-solid ${meta.icon}"></i></span>`
            +`<div class="svc-group-headings"><h2 class="svc-group-title">${esc(title||meta.title)}</h2>`
            +`<p class="svc-group-sub">${sub}</p></div></header>`
            +`<div class="svc-grid">${cards.join('')}</div>${foot||''}</section>`;
    }
    /* Dependency-free PDF receipt for an instantly delivered exam PIN.
       Built in the browser from the purchase response — no server call. */
    /* PIN delivery receipt — designed like the business data-sheet sample:
       deep navy header, light page, white record card with field boxes and
       a PIN table, and the Mai Goro logo in the footer. */
    /* PIN delivery receipt — A5 (half of an A4 sheet), styled like the
       business data-sheet sample: navy header, white record card with
       field boxes, a PIN table, notice, and the Mai Goro logo footer. */
    /* PIN delivery receipt — half of an A4 sheet in LANDSCAPE
       (595 x 421 pt). Navy header with logo, white record card with
       field boxes, a PIN table and a short notice below the card. */
    /* PIN delivery receipt — A5 landscape (half of an A4 sheet sideways),
       styled like the business data-sheet sample. No amount or balance
       fields: the customer already paid through the wallet flow. */
    function buildPinReceiptPdf(info){
        const enc=new TextEncoder();
        const LOGO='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';
        const clean=v=>String(v??'').replace(/[^\x20-\x7E]/g,' ').replace(/([\\()])/g,'\\$1');
        const W=595.28,H=419.53,d=[];
        const box=(x0,y0,x1,y1,r,g,b)=>d.push(`q ${r} ${g} ${b} rg ${x0} ${y0.toFixed(2)} ${(x1-x0).toFixed(2)} ${(y1-y0).toFixed(2)} re f Q`);
        const stroke=(x0,y0,x1,y1,r,g,b)=>d.push(`q ${r} ${g} ${b} RG 0.6 w ${x0} ${y0.toFixed(2)} ${(x1-x0).toFixed(2)} ${(y1-y0).toFixed(2)} re S Q`);
        const line=(x0,y,x1,r,g,b)=>d.push(`q ${r} ${g} ${b} RG 0.5 w ${x0} ${y.toFixed(2)} m ${x1} ${y.toFixed(2)} l S Q`);
        const txt=(x,y,str,size=9,font='F1',r=0.08,g=0.12,b=0.18)=>d.push(`BT /${font} ${size} Tf ${r} ${g} ${b} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${clean(str)}) Tj ET`);
        const center=(str,size,font,y,r,g,b)=>txt((W-str.length*size*0.52)/2,y,str,size,font,r,g,b);
        const roundBox=(x0,y0,x1,y1,rad,r,g,b)=>{
            const k=rad*0.55228475;
            d.push(`q ${r} ${g} ${b} rg ${x0+rad} ${y0} m ${x1-rad} ${y0} l ${x1-rad+k} ${y0} ${x1} ${y0+rad-k} ${x1} ${y0+rad} c ${x1} ${y1-rad} l ${x1} ${y1-rad+k} ${x1-rad+k} ${y1} ${x1-rad} ${y1} c ${x0+rad} ${y1} l ${x0+rad-k} ${y1} ${x0} ${y1-rad+k} ${x0} ${y1-rad} c ${x0} ${y0+rad} l ${x0} ${y0+rad-k} ${x0+rad-k} ${y0} ${x0+rad} ${y0} c h f Q`);
        };
        box(0,0,W,H,0.95,0.965,0.98);
        box(0,H-78,W,H,0.055,0.12,0.23);
        box(0,H-81,W,H-78,0.22,0.84,0.76);
        // Brand mark and clear receipt identity in the header.
        roundBox(28,H-64,76,H-16,9,1,1,1);
        txt(88,H-34,'MAI GORO',12,'F4',1,1,1);
        txt(88,H-49,'E-DIGITAL SOLUTIONS',6.5,'F2',0.73,0.81,0.91);
        txt(374,H-34,'EXAM PIN RECEIPT',12,'F4',1,1,1);
        txt(374,H-50,'CUSTOMER COPY',6.5,'F2',0.73,0.81,0.91);
        roundBox(520,H-55,558,H-31,8,0.08,0.48,0.38);
        txt(526,H-46,'SECURE',6.2,'F2',1,1,1);
        // Main receipt card
        roundBox(26,48,569,H-92,12,1,1,1);
        stroke(26,48,569,H-92,0.86,0.89,0.93);
        txt(42,H-111,'Your exam PINs',13,'F4',0.08,0.14,0.25);
        txt(42,H-127,'Keep this receipt as proof of PIN delivery.',7.5,'F1',0.39,0.45,0.54);
        line(42,H-137,553,0.89,0.91,0.94);
        const examName=String(info.product_name||info.exam||'Exam PIN');
        txt(42,H-153,'EXAM / PRODUCT',6.5,'F2',0.39,0.45,0.54);
        roundBox(42,H-190,553,H-158,6,0.94,0.97,0.99);
        txt(52,H-179,examName,16,'F4',0.08,0.14,0.25);
        const field=(label,value,x,y,w,size=8)=>{
            txt(x,y+14,label,6.2,'F2',0.39,0.45,0.54);
            roundBox(x,y-17,x+w,y+7,5,0.975,0.98,0.99);
            txt(x+7,y-7,String(value),size,'F2',0.12,0.19,0.29);
        };
        field('QUANTITY',(info.quantity||1)+' PIN'+(Number(info.quantity)>1?'s':''),42,H-220,120);
        field('DATE',info.date||new Date().toLocaleString('en-NG'),172,H-220,180,7.5);
        field('CUSTOMER',info.customer||'-',362,H-220,191,7.5);
        // Compact, legible PIN delivery table
        const ty=H-252;
        roundBox(42,ty-22,553,ty,5,0.055,0.12,0.23);
        txt(51,ty-15,'#',7,'F2',1,1,1);
        txt(82,ty-15,'PIN CODE / TOKEN',7,'F2',1,1,1);
        txt(458,ty-15,'STATUS',7,'F2',1,1,1);
        const codes=String(info.codes||'').split(/\r?\n/).map(c=>c.trim()).filter(Boolean);
        codes.slice(0,4).forEach((code,i)=>{
            const top=ty-24-i*21, bottom=top-20, baseline=top-13;
            if(i%2===0) box(42,bottom,553,top,0.975,0.98,0.99);
            line(42,bottom,553,0.9,0.92,0.95);
            txt(51,baseline,String(i+1).padStart(2,'0'),7.5,'F2',0.39,0.45,0.54);
            txt(82,baseline,code,9,'F3',0.08,0.14,0.25);
            roundBox(458,baseline-3,525,baseline+9,5,0.88,0.97,0.93);
            txt(463,baseline+1,'DELIVERED',5.2,'F2',0.08,0.48,0.36);
        });
        if(codes.length>4) txt(82,55,'View your portal order for the remaining PINs.',6.5,'F1',0.39,0.45,0.54);
        // Customer-facing handling reminder and support line
        txt(42,31,'Keep your PINs private and store this receipt safely.',6.5,'F1',0.39,0.45,0.54);
        txt(42,18,'Need help? WhatsApp +234 906 799 7551',6.5,'F2',0.08,0.38,0.42);
        const bin=atob(LOGO),bytes=new Uint8Array(bin.length);
        for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
        d.push(`q 38 0 0 38 33 ${(H-59).toFixed(2)} cm /ImLogo Do Q`);
        const stream=enc.encode(d.join('\n'));
        const objects=[
            {h:'<< /Type /Catalog /Pages 2 0 R >>\n'},
            {h:'<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n'},
            {h:'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 419.53] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R /F4 7 0 R >> /XObject << /ImLogo 9 0 R >> >> /Contents 8 0 R >>\n'},
            {h:'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n'},
            {h:'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\n'},
            {h:'<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\n'},
            {h:'<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>\n'},
            {h:`<< /Length ${stream.length} >>\nstream\n`,data:stream,t:'\nendstream\n'},
            {h:'<< /Type /XObject /Subtype /Image /Width 220 /Height 220 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n',data:bytes,t:'\nendstream\n'},
        ];
        const chunks=[enc.encode('%PDF-1.4\n')],offsets=[];let total=chunks[0].length;
        objects.forEach((o,i)=>{
            offsets.push(total);
            const h=enc.encode(`${i+1} 0 obj\n${o.h}`);chunks.push(h);total+=h.length;
            if(o.data){chunks.push(o.data);total+=o.data.length;}
            const t=enc.encode((o.t||'')+'endobj\n');chunks.push(t);total+=t.length;
        });
        let xref=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
        for(const o of offsets)xref+=String(o).padStart(10,'0')+' 00000 n \n';
        xref+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${total}\n%%EOF`;
        const tail=enc.encode(xref);
        const out=new Uint8Array(total+tail.length);
        let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}
        out.set(tail,at);
        return out;
    }

    async function openPinOrderRequest(products){
        const productId=new URLSearchParams(location.search).get('pin_product');
        if(!productId)return;
        const panel=document.getElementById('serviceRequestPanel');
        const product=(products||[]).find(item=>String(item.id)===productId);
        panel.hidden=false;
        if(!product){panel.innerHTML='<p class="orders-empty">That PIN product is unavailable. Choose an active product from the Exam PINs menu.</p>';return;}
        const exam=String(product.exam||'').trim(), stock=Number(product.stock_count)||0;
        const waLink=`https://wa.me/${encodeURIComponent(WHATSAPP_NUMBER)}?text=${encodeURIComponent(`Hello, do you have ${exam} PIN available? I want to buy.`)}`;
        if(stock<=0){
            panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap exam"><i class="fa-solid fa-circle-xmark"></i></span><h2>${esc(product.name)} is not available</h2><p>We currently have no ${esc(exam)} PINs in stock. Message us and we’ll tell you when they arrive.</p><div class="request-actions"><a class="profile-submit" href="${esc(waLink)}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Message us on WhatsApp</a><a class="v-btn v-btn-copy" href="portal-exam-pins.html">Back to exam PINs</a></div></div>`;
            panel.scrollIntoView({behavior:'smooth',block:'start'});return;
        }
        const maxQty=Math.min(100,stock);
                panel.innerHTML=`<div class="request-heading"><div><h2>Buy ${esc(product.name)}</h2><p>${esc(exam)} · ${money(product.price)} each · <strong>${stock} available</strong></p></div><strong id="pinOrderTotal">${money(product.price)}</strong></div><form id="pinOrderForm" novalidate><div class="request-fields"><label class="request-field" for="pinOrderQuantity">Quantity (1–${maxQty})<input id="pinOrderQuantity" type="number" min="1" max="${maxQty}" step="1" value="1" required></label></div><p class="request-note">Your wallet will be charged ${money(product.price)} per PIN on purchase. Fund your wallet first if your balance is low. Your PIN code(s) will appear here instantly after purchase.</p><div class="request-actions"><button class="profile-submit" id="pinOrderSubmit" type="submit">Buy PIN</button><a class="v-btn v-btn-copy" href="fund-wallet.html">Fund Wallet</a></div><div class="profile-notice" id="pinOrderNotice" role="status"></div></form>`;
        panel.scrollIntoView({behavior:'smooth',block:'start'});
        const quantityInput=document.getElementById('pinOrderQuantity');
        quantityInput.addEventListener('input',()=>{const quantity=Math.min(maxQty,Math.max(1,Number(quantityInput.value)||1));quantityInput.value=quantity;document.getElementById('pinOrderTotal').textContent=money(Number(product.price)*quantity);});
        document.getElementById('pinOrderForm').addEventListener('submit',async event=>{
            event.preventDefault();const notice=document.getElementById('pinOrderNotice'),button=document.getElementById('pinOrderSubmit');notice.className='profile-notice visible';
            const quantity=Number(quantityInput.value);
            if(!Number.isInteger(quantity)||quantity<1||quantity>maxQty){notice.classList.add('err');notice.textContent=`Choose between 1 and ${maxQty} PINs.`;quantityInput.focus();return;}
            const {data:sessionData,error:sessionError}=await sb.auth.getSession(),customer=sessionData?.session?.user;
            if(sessionError||!customer){location.replace('login.html?next='+encodeURIComponent('portal-exam-pins.html?pin_product='+productId));return;}
            const total=Number(product.price)*quantity;
            if(!window.confirm(`Buy ${quantity} × ${product.name} for ${money(total)} from your wallet?\n\nYour balance will be charged now and your PIN code(s) will be shown immediately.`))return;
            button.disabled=true;button.textContent='Buying…';
            try{
                const {data:purchase,error}=await sb.rpc('buy_pin',{p_product_id:product.id,p_quantity:quantity});
                if(error)throw error;
                if(!purchase?.ok)throw new Error(purchase?.message||'Could not complete the purchase.');
                const codes=String(purchase.delivered_codes||'').split(/\r?\n/).map(c=>c.trim()).filter(Boolean);
                const codesHtml=codes.length?`<div class="pin-delivered"><h3>Your PIN code${codes.length===1?'':'s'}</h3>${codes.map((code,i)=>`<div class="pin-delivered-row"><span>${codes.length===1?'PIN':`PIN ${i+1}`}</span><code>${esc(code)}</code><button class="v-btn v-btn-copy" type="button" data-copy-code="${esc(code)}"><i class="fa-regular fa-copy" aria-hidden="true"></i> Copy</button></div>`).join('')}<p class="pin-delivered-note">Save these codes now. They are also in <a href="portal-history.html">your PIN orders</a>.</p></div>`:'';
                panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap exam"><i class="fa-solid fa-check"></i></span><h2>PIN purchase confirmed</h2><p>${esc(purchase.product_name||product.name)} × ${quantity} · ${money(purchase.amount)} charged from your wallet.</p><p>Order reference: <strong>${esc(purchase.order_code||'—')}</strong></p>${codesHtml}<p>Wallet balance: <strong>${money(purchase.balance)}</strong></p><a class="profile-submit" id="pinReceipt" download><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> Download PIN receipt (PDF)</a><a class="v-btn v-btn-copy" href="portal-exam-pins.html">View my PIN orders</a></div>`;
                panel.querySelectorAll('[data-copy-code]').forEach(btn=>btn.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(btn.dataset.copyCode);btn.textContent='Copied!';}catch(e){prompt('Copy this PIN:',btn.dataset.copyCode);}}));
                const receiptBtn=panel.querySelector('#pinReceipt');
                if(receiptBtn){
                    const pdf=buildPinReceiptPdf({exam:product.exam||'',order_code:purchase.order_code,product_name:purchase.product_name||product.name,quantity:purchase.quantity||quantity,amount:purchase.amount||total,balance:purchase.balance,codes:purchase.delivered_codes,date:new Date().toLocaleString('en-NG'),customer:customerName||''});
                    const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
                    receiptBtn.href=url;receiptBtn.download=`${String(codes[0]||'pin').replace(/[^A-Za-z0-9]/g,'')}_receipt.pdf`;
                }
            }catch(error){
                const msg=String(error.message||'');
                notice.classList.add('err');
                notice.textContent=/wallet|balance|fund/i.test(msg)?'Not enough wallet balance. Please fund your wallet first, then try again.':(/stock|available/i.test(msg)?'Sorry, that many PINs are no longer available. Refresh the page.':(msg||'Could not complete this purchase. Please try again.'));
                button.disabled=false;button.textContent='Buy PIN';
            }
        });
    }
    /* ─── NIN/BVN slip shop ────────────────────────────────────────────
       One panel replaces the old one-card-per-lookup-variant spread:
       pick a slip type, pick how the record is looked up, then submit.
       The request saves against the chosen slip product, so the price
       recorded in history is always that slip's own price. */
    const SLIP_SHOPS={
        nin:{slips:['nin_premium_slip','nin_standard_slip','nin_standard_slip','vnin_slip'],
             images:{nin_premium_slip:'premium.jpeg',nin_standard_slip:'standard.jpeg',nin_standard_slip:'regular.png',vnin_slip:'nin.webp'},
             lookups:[['nin','NIN number'],['phone','Phone number']]},
        bvn:{slips:['bvn_premium_slip','bvn_standard_slip'],
             images:{bvn_premium_slip:'bvncard.jpeg',bvn_standard_slip:'bvnslip.png'},
             lookups:[['bvn','BVN number']]}
    };
    function chargeFmt(price){return '₦'+Number(price||0).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});}
    function slipLookupFields(kind){
        if(kind==='phone')return [['slipPhone','Registered phone number','tel']];
        if(kind==='bvn')return [['slipBvn','BVN','text']];
        return [['slipNin','NIN','text']];
    }
    function slipFieldsHtml(kind){
        const fields=slipLookupFields(kind);
        const body=fields.map(([id,label,type])=>`<label class="request-field"><span>${esc(label)} *</span><input id="${id}" type="${type}" required ${['slipNin','slipBvn'].includes(id)?'maxlength="11" inputmode="numeric" placeholder="11 digits"':''}></label>`).join('');
        return `<div class="request-fields${fields.length===1?' slip-single':''}" id="slipFields">${body}</div>`;
    }
    /* Render the first page of a generated slip PDF as an image so the
       customer can confirm the details before downloading. pdf.js is loaded
       on demand from a CDN; if it fails we fall back to an inline PDF frame. */
    let pdfJsLoader=null;
    function loadPdfJs(){
        if(window.pdfjsLib)return Promise.resolve(window.pdfjsLib);
        if(pdfJsLoader)return pdfJsLoader;
        pdfJsLoader=new Promise((resolve,reject)=>{
            const script=document.createElement('script');
            script.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            script.onload=()=>{
                try{
                    window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
                    resolve(window.pdfjsLib);
                }catch(error){reject(error);}
            };
            script.onerror=()=>reject(new Error('pdf.js failed to load'));
            document.head.appendChild(script);
        });
        return pdfJsLoader;
    }
    async function renderSlipPreview(container,bytes,fallbackUrl){
        if(!container)return;
        try{
            const pdfjsLib=await loadPdfJs();
            const pdf=await pdfjsLib.getDocument({data:bytes}).promise;
            const page=await pdf.getPage(1);
            const base=page.getViewport({scale:1});
            const maxWidth=Math.min(container.clientWidth||680,760);
            const scale=Math.max(1,Math.min(2.2,maxWidth/base.width));
            const viewport=page.getViewport({scale});
            const canvas=document.createElement('canvas');
            canvas.width=Math.ceil(viewport.width);
            canvas.height=Math.ceil(viewport.height);
            canvas.style.width='100%';
            canvas.style.height='auto';
            canvas.style.display='block';
            await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
            container.innerHTML='';
            container.appendChild(canvas);
        }catch(error){
            if(fallbackUrl){
                container.innerHTML='<iframe src="'+fallbackUrl+'" title="Slip preview" style="width:100%;height:540px;border:0;display:block"></iframe>';
            }else{
                container.innerHTML='<p style="padding:16px;margin:0;color:#5b6b7a">Preview is not available in this browser. You can still download the PDF below.</p>';
            }
        }
    }
    function openSlipPanel(panel,kind,services){
        const shop=kind==='bvn'?SLIP_SHOPS.bvn:SLIP_SHOPS.nin;
        const slips=shop.slips.map(slipCode=>services.find(item=>item.code===slipCode)).filter(Boolean);
        if(!slips.length){panel.hidden=false;panel.innerHTML='<p class="orders-empty">Slip products are unavailable right now. Refresh this page to try again.</p>';return;}
        let slipId=slips[0].code;
        let lookup=kind==='bvn'?'bvn':'nin';
        panel.hidden=false;
        const cards=slips.map(slip=>{
            const selected=slip.code===slipId;
            return `<button class="slip-type-card${selected?' is-selected':''}" type="button" role="radio" aria-checked="${selected}" data-slip="${esc(slip.code)}" tabindex="${selected?0:-1}">`
                +`<span class="slip-type-price">${chargeFmt(slip.price)}</span>`
                +`<span class="slip-type-name">${esc(slip.name)}</span>`
                +`<span class="slip-type-image"><img src="img/services/${esc(shop.images[slip.code]||'nin.webp')}" alt="${esc(slip.name)} preview" loading="lazy" decoding="async"></span>`
                +`<i class="fa-solid fa-circle-check" aria-hidden="true"></i></button>`;
        }).join('');
        const lookupPills=shop.lookups.length>1?`<div class="slip-step"><h3 class="slip-step-title">Lookup method</h3><div class="lookup-pills" role="radiogroup" aria-label="Lookup method">${shop.lookups.map(([kind,label])=>`<button class="lookup-pill${kind===lookup?' is-active':''}" type="button" role="radio" aria-checked="${kind===lookup}" data-lookup="${kind}">${esc(label)}</button>`).join('')}</div></div>`:'';
        const head=kind==='bvn'?['BVN slips','Choose your slip type, then enter the 11-digit BVN.']:['NIN slips','Choose your slip type, then how the record should be looked up.'];
        panel.innerHTML=`<div class="request-heading"><div><h2>${esc(head[0])}</h2><p>${esc(head[1])}</p></div></div>`
            +`<form id="slipShopForm" novalidate>`
            +`<div class="slip-step"><h3 class="slip-step-title">Select slip type</h3><div class="slip-type-grid${slips.length===2?' two-up':''}" role="radiogroup" aria-label="Select slip type">${cards}</div></div>`
            +lookupPills
            +`<div class="slip-step" id="slipFieldStep">${slipFieldsHtml(lookup)}</div>`
            +`<div class="slip-charge-bar"><span class="slip-charge">Charge <b id="slipCharge">${chargeFmt(slips[0].price)}</b></span><button class="slip-generate" id="slipGenerate" type="submit">Verify</button></div>`
            +`<p class="request-note">Your wallet is charged instantly on submit. The verified record and your slip PDF are ready immediately.</p>`
            +`<div class="profile-notice" id="slipNotice" role="status"></div></form>`;
        const chosenSlip=()=>slips.find(slip=>slip.code===slipId)||slips[0];
        /* One place updates the selected card AND the charge line, so the
           displayed price can never drift from the chosen slip type. */
        const applySelection=()=>{
            panel.querySelectorAll('.slip-type-card').forEach(choice=>{
                const selected=choice.dataset.slip===slipId;
                choice.classList.toggle('is-selected',selected);
                choice.setAttribute('aria-checked',String(selected));
                choice.tabIndex=selected?0:-1;
            });
            const charge=panel.querySelector('#slipCharge');
            if(charge)charge.textContent=chargeFmt(chosenSlip().price);
        };
        panel.addEventListener('click',event=>{
            const card=event.target.closest('.slip-type-card');
            if(card&&panel.contains(card)){slipId=card.dataset.slip;applySelection();return;}
            const pill=event.target.closest('.lookup-pill');
            if(!pill||!panel.contains(pill))return;
            lookup=pill.dataset.lookup;
            panel.querySelectorAll('.lookup-pill').forEach(choice=>{
                const selected=choice===pill;
                choice.classList.toggle('is-active',selected);
                choice.setAttribute('aria-checked',String(selected));
            });
            panel.querySelector('#slipFieldStep').innerHTML=slipFieldsHtml(lookup);
        });
        panel.addEventListener('keydown',event=>{
            if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(event.key))return;
            const grid=panel.querySelector('.slip-type-grid');
            if(!grid||!grid.contains(document.activeElement))return;
            const all=[...grid.querySelectorAll('.slip-type-card')];
            const at=all.indexOf(document.activeElement);
            if(at<0)return;
            event.preventDefault();
            const step=['ArrowRight','ArrowDown'].includes(event.key)?1:-1;
            const next=all[(at+step+all.length)%all.length];
            next.focus();next.click();
        });
        panel.querySelector('#slipShopForm').addEventListener('submit',async event=>{
            event.preventDefault();
            const notice=panel.querySelector('#slipNotice'),button=panel.querySelector('#slipGenerate');
            notice.className='profile-notice visible';
            const slip=chosenSlip(),values={};
            for(const [id] of slipLookupFields(lookup)){const input=panel.querySelector('#'+id);values[id]=input?input.value.trim():'';if(input&&!values[id]){notice.classList.add('err');notice.textContent='Please complete all required fields.';input.focus();return;}}
            if(lookup==='nin'&&!/^\d{11}$/.test(values.slipNin)){notice.classList.add('err');notice.textContent='NIN must be exactly 11 digits.';return;}
            if(lookup==='bvn'&&!/^\d{11}$/.test(values.slipBvn)){notice.classList.add('err');notice.textContent='BVN must be exactly 11 digits.';return;}
            if(lookup==='phone'&&!/^(\+?234|0)[789][01]\d{8}$/.test(values.slipPhone.replace(/\s/g,''))){notice.classList.add('err');notice.textContent='Enter a valid Nigerian phone number.';return;}
            const {data:sessionData,error:sessionError}=await sb.auth.getSession(),customer=sessionData?.session?.user;
            if(sessionError||!customer){location.replace('login.html?next='+encodeURIComponent('portal-services.html'));return;}
            const metadata=customer.user_metadata||{},customerName=String(metadata.full_name||metadata.name||'').trim(),customerPhone=String(metadata.phone||metadata.phone_number||'').trim().replace(/[\s-]/g,'');
            if(!customerName||!customerPhone){notice.classList.add('err');notice.textContent='Add your full name and phone number in Account Settings before submitting.';return;}
            const lookupLabel=(shop.lookups.find(([kind])=>kind===lookup)||['',''])[1];
            if(!window.confirm(`Charge ${chargeFmt(slip.price)} from your wallet and generate your ${slip.name} now?\n\nLookup method: ${lookupLabel}\n\nYour wallet is charged only if the slip is generated successfully.`))return;
            button.disabled=true;button.textContent='Verifying…';
            try{
                const payload={slip_code:slip.code,lookup_method:lookup,nin:values.slipNin||undefined,bvn:values.slipBvn||undefined,phone:values.slipPhone||undefined};
                const {data,error}=await sb.functions.invoke('verify-slip',{body:payload});
                if(error)throw new Error('Could not reach the verification service. Please try again.');
                if(!data?.ok){
                    notice.classList.add('err');
                    if(data?.error==='insufficient_balance'){notice.textContent=`Your wallet balance (${chargeFmt(data?.balance||0)}) is not enough. Fund your wallet, then try again.`;}
                    else notice.textContent=data?.message||'Could not generate this slip. Nothing was charged. Please try again.';
                    button.disabled=false;button.textContent='Verify';return;
                }
                const u=data.user_data||{};
                const rows=[['NIN',u.nin],['Name',[u.first_name,u.middle_name,u.last_name].filter(Boolean).join(' ')],['Gender',u.gender],['Date of birth',u.date_of_birth],['Phone',u.phone_number],['Address',u.address]].filter(row=>row[1]);
                panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap nin"><i class="fa-solid fa-check"></i></span><h2>Slip generated</h2><p>${esc(slip.name)} · ${chargeFmt(data.amount)} charged from your wallet.</p><dl class="slip-result">${rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl><p class="pc-sub" style="margin:16px 0 8px">Preview — check that the name, photo and details match before you download.</p><div id="slipPreview" style="margin:0 0 16px;border:1px solid rgba(12,48,65,.16);border-radius:12px;overflow:hidden;background:#f6f8fb;min-height:140px;display:flex;align-items:center;justify-content:center"><p style="padding:18px;margin:0;color:#5b6b7a">Preparing preview…</p></div><a class="profile-submit" id="slipDownload"><i class="fa-solid fa-download" aria-hidden="true"></i> Download slip PDF</a><p class="slip-success-note">Also saved in <a href="portal-history.html">your history</a> — you can download it again any time.</p></div>`;
                const link=panel.querySelector('#slipDownload');
                const slipType=slip.code.replace(/^(nin|bvn)_/,'');
                const slipNumber=String(u.nin||u.bvn||values.slipNin||values.slipBvn||values.slipPhone||'slip').replace(/[^\dA-Za-z]/g,'');
                const preview=panel.querySelector('#slipPreview');
                if(data.pdf_base64){
                    const chars=atob(data.pdf_base64);
                    const bytes=new Uint8Array(chars.length);
                    for(let i=0;i<chars.length;i++)bytes[i]=chars.charCodeAt(i);
                    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
                    link.href=url;link.download=`${slipNumber}_${slipType}.pdf`;
                    renderSlipPreview(preview,bytes.slice(),url);
                }else{
                    if(preview)preview.remove();
                    link.removeAttribute('href');link.style.display='none';
                }
            }catch(error){
                notice.classList.add('err');
                notice.textContent=error.message||'Could not generate this slip. Please try again.';
                button.disabled=false;button.textContent='Verify';
            }
        });
    }
    /* Instant IPE clearance: submit the tracking ID to the provider, charge the
       wallet only after the provider accepts, then show the reference. */
    async function loadIpeRecent(serviceCode){
        const wrap=document.getElementById('ipeRecentWrap');
        if(!wrap)return;
        const codes=['ipe_clearance','nin_ipe_clearance','nin_personalization_express'];
        try{
            const {data:sessionData}=await sb.auth.getSession();
            const uid=sessionData?.session?.user?.id;
            if(!uid){wrap.innerHTML='';return;}
            const {data}=await sb.from('verify_requests').select('request_code,service_name,lookup_value,status,extra_details,created_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(20);
            const rows=(data||[]).filter(r=>{try{const ex=JSON.parse(r.extra_details||'{}');return codes.includes(String(ex.service_code||''));}catch(e){return false;}}).slice(0,5);
            if(!rows.length){wrap.innerHTML='';return;}
            wrap.innerHTML=`<div class="ipe-recent-card"><div class="ipe-recent-head"><strong>Recent IPE / Personalization</strong><button type="button" class="v-btn v-btn-copy" id="ipeRecentToggle">Hide</button></div><div id="ipeRecentBody" class="ipe-recent-body"><table class="ipe-recent-table"><thead><tr><th>Tracking ID</th><th>Service</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map(r=>{let provider='',serviceCode='',pdfPath='';try{const ex=JSON.parse(r.extra_details||'{}');provider=String(ex.provider||'');serviceCode=String(ex.service_code||'');pdfPath=String(ex.pdf_path||'');}catch(e){}const canCheck=provider==='s8v'&&r.status==='pending';const canSlip=!pdfPath&&provider==='s8v'&&r.status==='approved'&&(serviceCode==='nin_ipe_clearance'||serviceCode==='nin_personalization_express');const action=canCheck?`<button type="button" class="v-btn v-btn-copy ipe-recent-check" data-code="${esc(r.request_code||'')}">Check</button>`:canSlip?`<button type="button" class="v-btn v-btn-copy ipe-recent-slip" data-code="${esc(r.request_code||'')}">Standard slip</button>`:pdfPath?`<button type="button" class="v-btn v-btn-copy ipe-recent-download" data-path="${esc(pdfPath)}" data-code="${esc(r.request_code||'')}">Download slip</button>`:'—';return `<tr><td>${esc(r.lookup_value||'—')}</td><td>${esc(r.service_name||'')}</td><td><span class="order-status ${esc(r.status||'')}">${esc(r.status||'')}</span></td><td>${action}</td></tr>`;}).join('')}</tbody></table></div></div>`;
            const toggle=document.getElementById('ipeRecentToggle');
            const body=document.getElementById('ipeRecentBody');
            if(toggle&&body){toggle.onclick=()=>{const hidden=body.style.display==='none';body.style.display=hidden?'':'none';toggle.textContent=hidden?'Hide':'Show';};}
            wrap.querySelectorAll('.ipe-recent-check').forEach(btn=>btn.addEventListener('click',async()=>{
                if(btn.disabled)return;btn.disabled=true;btn.textContent='Checking…';
                try{const {data,error}=await sb.functions.invoke('verify-s8v',{body:{action:'status',request_code:btn.dataset.code}});if(error)throw new Error(await edgeFunctionErrorMessage(error,data,'Could not check status.'));if(!data?.ok)throw new Error(data?.message||'Could not check status.');if(data.status==='approved'&&(data.service_code==='nin_ipe_clearance'||data.service_code==='nin_personalization_express')){btn.textContent='Generating slip…';try{await sb.functions.invoke('verify-slip',{body:{action:'render_s8v_personalization',request_code:btn.dataset.code}});}catch(e){}}await loadIpeRecent(serviceCode);if(data.status==='pending')alert(cleanMsg(data.message)||'Your request is being processed. Please check back shortly...');}
                catch(err){alert(cleanMsg(err.message)||'Could not check status.');btn.disabled=false;btn.textContent='Check';}
            }));
            wrap.querySelectorAll('.ipe-recent-slip').forEach(btn=>btn.addEventListener('click',async()=>{
                if(btn.disabled)return;btn.disabled=true;btn.textContent='Generating…';
                try{const {data,error}=await sb.functions.invoke('verify-slip',{body:{action:'render_s8v_personalization',request_code:btn.dataset.code}});if(error)throw new Error(await edgeFunctionErrorMessage(error,data,'Could not generate slip.'));if(!data?.ok)throw new Error(data?.message||'Could not generate slip.');await loadIpeRecent(serviceCode);if(data.pdf_base64){const chars=atob(data.pdf_base64);const bytes=new Uint8Array(chars.length);for(let i=0;i<chars.length;i++)bytes[i]=chars.charCodeAt(i);const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download='nin_standard_slip.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}}
                catch(err){alert(err.message||'Could not generate slip.');btn.disabled=false;btn.textContent='Standard slip';}
            }));

            wrap.querySelectorAll('.ipe-recent-download').forEach(btn=>btn.addEventListener('click',async()=>{
                if(btn.disabled)return;btn.disabled=true;btn.textContent='Opening...';
                try{const {data:signed,error:signError}=await sb.storage.from('slips').createSignedUrl(btn.dataset.path,300); if(signError||!signed?.signedUrl) throw new Error('Could not create download link.'); const a=document.createElement('a'); a.href=signed.signedUrl; a.download='nin_standard_slip.pdf'; document.body.appendChild(a); a.click(); a.remove(); btn.disabled=false; btn.textContent='Download slip';}
                catch(err){alert(err.message||'Could not download slip.');btn.disabled=false;btn.textContent='Download slip';}
            }));        }catch(e){/* ignore */}
    }
    function openIpeRequest(service){
        const panel=document.getElementById('serviceRequestPanel');
        if(!panel)return;
        const price=Number(service.price)||0;
        const isPersonalization=service.code==='nin_ipe_clearance'||service.code==='nin_personalization_express';
        const isS8v=service.code==='ipe_clearance'||service.code==='nin_ipe_clearance'||service.code==='nin_personalization_express';
        const providerLabel=isS8v?'the provider':'Abjiktech';
        const submitLabel=isPersonalization?'Submit personalization':price?`Submit IPE — ${money(price)}`:'Submit IPE request';
        panel.hidden=false;
        panel.innerHTML=`<div class="request-heading"><div><h2>${esc(service.name)}</h2><p>${esc(service.description||'Clear a stuck NIN enrolment tracking ID.')}</p></div><strong>${price?money(price):'Price on request'}</strong></div><form id="ipeForm" novalidate><div class="request-fields"><label class="request-field"><span>Enrolment Tracking ID *</span><input id="ipeTrackingId" type="text" required autocomplete="off" spellcheck="false" placeholder="e.g. WN0123456789ABC"></label></div><div class="request-actions"><button class="profile-submit" id="ipeSubmit" type="submit">${submitLabel}</button><a class="v-btn v-btn-copy" href="portal-history.html">View request history</a></div><div class="profile-notice" id="ipeNotice" role="status"></div></form><div id="ipeRecentWrap" style="margin-top:14px"></div>`;
        panel.scrollIntoView({behavior:'smooth',block:'start'});
        loadIpeRecent(service.code);
        document.getElementById('ipeForm').addEventListener('submit',async event=>{
            event.preventDefault();
            const notice=document.getElementById('ipeNotice'),button=document.getElementById('ipeSubmit');
            notice.className='profile-notice visible';
            const input=document.getElementById('ipeTrackingId');
            const trackingId=String(input.value||'').replace(/\s+/g,'').toUpperCase();
            if(isPersonalization?!/^[A-Z0-9]{15}$/.test(trackingId):!/^[A-Z0-9]{1,20}$/.test(trackingId)){notice.classList.add('err');notice.textContent=isPersonalization?'Personalization tracking IDs must be exactly 15 letters or numbers.':'Enter a valid tracking ID with 1 to 20 letters or numbers.';input.focus();return;}
            const {data:sessionData,error:sessionError}=await sb.auth.getSession(),customer=sessionData?.session?.user;
            if(sessionError||!customer){location.replace('login.html?next='+encodeURIComponent('portal-services.html?service='+service.code));return;}
            const metadata=customer.user_metadata||{},customerName=String(metadata.full_name||metadata.name||'').trim(),customerPhone=String(metadata.phone||metadata.phone_number||'').trim().replace(/[\s-]/g,'');
            if(!customerName||!customerPhone){notice.classList.add('err');notice.textContent='Add your full name and phone number in Account Settings before submitting.';return;}
            const refundNote=isPersonalization
                ? 'Personalization fee is non-refundable once the provider accepts the request.'
                : 'The listed price will be charged if the provider accepts the request. If the provider later refunds/fails the case, admin can review it.';
            if(!window.confirm(`${refundNote}\n\n${service.name}\nTracking ID: ${trackingId}\nPrice: ${money(price)}`))return;
            button.disabled=true;button.textContent='Submitting…';
            try{
                const {data,error}=await sb.functions.invoke(isS8v?'verify-s8v':'verify-abjiktech',{body:{service_code:service.code,tracking_id:trackingId}});
                if(error)throw new Error(await edgeFunctionErrorMessage(error,data,'The service request failed. Check your connection and try again.'));
                if(!data?.ok){
                    notice.classList.add('err');
                    if(data?.error==='insufficient_balance'){notice.textContent=`Your wallet balance (${money(data?.balance||0)}) is not enough. Fund your wallet, then try again.`;}
                    else notice.textContent=data?.message||'Could not submit this IPE request. Nothing was charged. Please try again.';
                    button.disabled=false;button.textContent=submitLabel;return;
                }
                if(typeof data.balance==='number'){
                    const balance=money(data.balance);
                    const rail=document.getElementById('railWalletBalance');if(rail)rail.textContent=balance;
                    const wallet=document.getElementById('walletBalance');if(wallet)wallet.textContent=balance;
                }
                const pending=['pending','processing','inprogress'].includes(String(data.status||'pending').toLowerCase());
                if(isPersonalization&&!pending&&data.request_code){try{await sb.functions.invoke('verify-slip',{body:{action:'render_s8v_personalization',request_code:data.request_code}});}catch(e){}}
                panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap spec"><i class="fa-solid fa-check"></i></span><h2>${isPersonalization?'Personalization request submitted':'IPE request submitted'}</h2><p>${esc(service.name)} · ${data.amount?`${money(data.amount)} charged from your wallet.`:'No wallet charge was made.'}</p><dl class="slip-result"><div><dt>Tracking ID</dt><dd>${esc(trackingId)}</dd></div><div><dt>Provider reference</dt><dd>${esc(data.provider_reference||'—')}</dd></div><div><dt>Status</dt><dd>${esc(data.status||'pending')}</dd></div></dl><p class="pc-sub" style="margin:16px 0 8px">${pending?`${providerLabel} is processing this request. Use verification history to check its status.`:'The provider has completed this request. Check verification history for the result.'}</p><a class="profile-submit" href="portal-history.html">View verification history</a></div>`;
            }catch(error){
                notice.classList.add('err');notice.textContent=error.message||'Could not submit this IPE request. Please try again.';
                button.disabled=false;button.textContent=submitLabel;
            }
        });
    }
    async function openServiceRequest(services){
        const panel=document.getElementById('serviceRequestPanel');
        const code=new URLSearchParams(location.search).get('service');
        if(!code)return;
        if(!panel)return;
        /* All Modification services are temporarily marked Coming Soon. */
        if(['mod_nin_name','mod_bvn_name','mod_nin_dob','mod_bvn_dob','mod_nin_phone','mod_bvn_phone'].includes(code)){
            panel.hidden=false;
            panel.innerHTML='<p class="orders-empty">Modification is coming soon. NIN and BVN corrections will be available here shortly — nothing is charged until they go live.</p>';
            return;
        }
        /* The old per-variant lookups (V3/V4/V5) are retired: the slip shop
           panel below covers NIN and BVN with its own lookup toggle. Checked
           before the catalogue lookup so the message stays friendly even
           after the database rows are switched off. */
        if(['nin_search_v3','nin_search_v4','nin_search_v5','nin_by_phone_v3'].includes(code)){
            panel.hidden=false;
            panel.innerHTML='<p class="orders-empty">This lookup was replaced by the slip shop. Open <b>NIN Verification</b> or <b>NIN Phone Number</b> and pick your slip type and lookup method there.</p>';
            return;
        }
        if(['nin_demographics','ipe_modification'].includes(code)){
            panel.hidden=false;
            panel.innerHTML='<p class="orders-empty">This service is no longer available. Choose an available service from the list.</p>';
            return;
        }
        const service=services.find(item=>item.code===code);
        if(!service){panel.hidden=false;panel.innerHTML='<p class="orders-empty">This service is unavailable right now. Choose an available service from the list.</p>';return;}
        if(['ipe_clearance','nin_ipe_clearance','nin_personalization_express'].includes(code)){openIpeRequest(service);return;}
        if(page==='services'&&(code==='nin_search'||code==='nin_by_phone'||code==='bvn_search')){activateSlipTab(code.startsWith('bvn')?'bvn':'nin');return;}
        const fieldSpecs={
            nin_by_phone:[['inputPhoneLookup','Registered phone number','tel','required']],nin_search:[['inputNin','NIN','text','required']],nin_validation:[['inputNin','NIN to validate','text','required'],['ninValidationType','Validation issue','select:No Record Found|SIM/Bank Validation|Modification Validation|Photographic Error','required']],nin_ipe_clearance:[['inputTrackingId','Tracking ID','text','required']],nin_personalization_express:[['inputTrackingId','Tracking ID','text','required']],ipe_clearance:[['inputTrackingId','Tracking ID','text','required']],bvn_search:[['inputBvn','BVN','text','required']],bvn_by_phone:[['inputPhoneLookup','Registered phone number','tel','required'],['bvnLastName','Surname linked to the phone number','text','required'],['bvnFirstName','First name (optional)','text',false]],bvn_modification:[['inputBvn','BVN','text','required']],mod_bvn_name:[['inputBvn','BVN','text','required'],['modCorrectName','Correct full name (how it should be)','text','required']],mod_bvn_dob:[['inputBvn','BVN','text','required'],['modCorrectDob','Correct date of birth','date','required']],mod_bvn_phone:[['inputBvn','BVN','text','required'],['modCorrectPhone','New phone number','tel','required']],cac_business_name:[['inputCacName1','Proposed business name 1','text','required'],['inputCacName2','Proposed business name 2','text','required'],['cacOwnerName','Proprietor / proposer full name','text','required'],['cacOwnerNin','Proprietor NIN','text','required'],['cacPhone','Contact phone number','tel','required'],['cacNature','Nature of business','text','required']],cac_company_ltd:[['inputCacName1','Proposed company name 1','text','required'],['inputCacName2','Proposed company name 2','text','required'],['cacOwnerName','Director full name','text','required'],['cacOwnerNin','Director NIN','text','required'],['cacPhone','Contact phone number','tel','required'],['cacNature','Object of business','text','required']],cac_organization_registration:[['inputCacName1','Proposed organization name 1','text','required'],['inputCacName2','Proposed company name 2','text','required'],['cacOwnerName','Chairperson / trustee full name','text','required'],['cacOwnerNin','Trustee NIN','text','required'],['cacPhone','Contact phone number','tel','required'],['cacAddress','Registered address','text','required']]
        };
        const modificationCodes=['mod_nin_name','mod_bvn_name','mod_nin_dob','mod_bvn_dob','mod_nin_phone','mod_bvn_phone'];
        const isModification=modificationCodes.includes(code);
        /* Only NIN corrections need live face capture at a branch; the three
           BVN corrections are completed online by the team. */
        const isBranchVisit=isModification&&code.startsWith('mod_nin_');
        const isOnlineMod=isModification&&!isBranchVisit;
        const isCac=['cac_business_name','cac_company_ltd','cac_organization_registration'].includes(code);
        const fields=fieldSpecs[code]||[];
        if(code==='mod_nin_name'&&fields[1])fields[1][1]='Correct full name (how it should be as in NIN)';
        const visitFields=isBranchVisit?[['modVisitDate','Preferred branch visit date','date','required']]:[];
        /* C.A.C filings need the customer's passport photograph and signature;
           they are uploaded to private Supabase Storage with the request. */
        const cacDocFields=isCac?[['cacPhoto','Passport photograph (JPG or PNG, max 5MB)','file','required'],['cacSignature','Signature (JPG or PNG, max 5MB)','file','required']]:[];
        const allFields=fields.concat(visitFields,cacDocFields);
        const fieldHtml=allFields.map(([id,label,type,required])=>{const requiredAttr=required?'required':'';const control=type.startsWith('select:')?`<select id="${id}" ${requiredAttr}><option value="">Choose ${esc(label.toLowerCase())}</option>${type.slice(7).split('|').map(option=>`<option>${esc(option)}</option>`).join('')}</select>`:type==='file'?`<input id="${id}" type="file" accept="image/jpeg,image/png,image/webp" ${requiredAttr}>`:`<input id="${id}" type="${type}" ${requiredAttr} ${['inputNin','inputBvn','cacOwnerNin'].includes(id)?'maxlength="11" inputmode="numeric"':''}>`;return `<label class="request-field"><span>${esc(label)}${required?' *':''}</span>${control}</label>`}).join('');
        panel.hidden=false;
        const modificationNotice=isBranchVisit?'<div class="inperson-note" role="note"><strong><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Branch visit required</strong><p>This correction cannot be completed remotely. You must visit a Mai Goro branch for live face capture and identity checks. Do not enter your NIN or BVN here; our team will guide you at the branch.</p></div>':isOnlineMod?'<div class="inperson-note" role="note"><strong><i class="fa-solid fa-globe" aria-hidden="true"></i> Completed online</strong><p>This correction is done online — no branch visit needed. Enter your BVN and the correct details below; our team reviews and processes it remotely and contacts you about payment.</p></div>':'';
        const confirmation=isBranchVisit?'<label class="request-check-field"><input id="modVisitConfirm" type="checkbox" required><span>I understand that I must visit a Mai Goro branch for live face capture before this modification can be processed.</span></label>':'';
        const isAbjiktechBvn=code==='bvn_by_phone',isAbjiktechValidation=code==='nin_validation';
        const requestNote=isBranchVisit?'This is a branch visit request only. It does not debit your wallet. Our team will confirm the visit details and payment before processing.':isCac?'Your passport photograph and signature are uploaded securely with this request. Submitting does not debit your wallet; our team reviews the filing and contacts you about payment and processing.':isAbjiktechBvn?'Abjiktech checks the phone number and surname. Your wallet is charged only for a request accepted by the provider; a no-match is refunded.':isAbjiktechValidation?'Abjiktech processes this as a pending validation request. Your wallet is charged if accepted; failed processing is refunded.':'Your request will be reviewed by our team. Submitting does not debit your wallet or return an instant verification result.';
        const submitLabel=isBranchVisit?'Request branch visit':isAbjiktechBvn?'Retrieve BVN':isAbjiktechValidation?'Submit validation':'Submit for review';
        panel.innerHTML=`<div class="request-heading"><div><h2>${esc(service.name)}</h2><p>${esc(service.description||'Enter the required details to submit this request for review.')}</p></div><strong>${Number(service.price)>0?money(service.price):'Price on request'}</strong></div><form id="portalVerifyForm" novalidate>${modificationNotice}<div class="request-fields">${fieldHtml}</div>${confirmation}<p class="request-note">${requestNote}</p><div class="request-actions"><button class="profile-submit" id="portalVerifySubmit" type="submit">${submitLabel}</button><a class="v-btn v-btn-copy" href="portal-history.html">View request history</a></div><div class="profile-notice" id="portalVerifyNotice" role="status"></div></form>`;
        panel.scrollIntoView({behavior:'smooth',block:'start'});
        document.getElementById('portalVerifyForm').addEventListener('submit',async event=>{
            event.preventDefault();const notice=document.getElementById('portalVerifyNotice'),button=document.getElementById('portalVerifySubmit');notice.className='profile-notice visible';
            const inputParams={};for(const [id,,type] of allFields){if(type==='file')continue;const element=document.getElementById(id);inputParams[id]=element?.value.trim()||'';if(element?.required&&!inputParams[id]){notice.classList.add('err');notice.textContent='Please complete all required fields.';element.focus();return;}}
            if(isBranchVisit&&!document.getElementById('modVisitConfirm').checked){notice.classList.add('err');notice.textContent='Confirm that you understand a branch visit is required.';document.getElementById('modVisitConfirm').focus();return;}
            const nin=inputParams.inputNin||inputParams.cacOwnerNin,bvn=inputParams.inputBvn,phone=inputParams.inputPhoneLookup||inputParams.modCorrectPhone||inputParams.cacPhone;
            if(nin&&!/^\d{11}$/.test(nin)){notice.classList.add('err');notice.textContent='NIN must be exactly 11 digits.';return;}if(bvn&&!/^\d{11}$/.test(bvn)){notice.classList.add('err');notice.textContent='BVN must be exactly 11 digits.';return;}if(phone&&!/^(\+?234|0)[789][01]\d{8}$/.test(phone.replace(/\s/g,''))){notice.classList.add('err');notice.textContent='Enter a valid Nigerian phone number.';return;}
            let photoFile=null,signatureFile=null;
            if(isCac){photoFile=document.getElementById('cacPhoto').files[0];signatureFile=document.getElementById('cacSignature').files[0];
                if(!photoFile||!signatureFile){notice.classList.add('err');notice.textContent='Attach your passport photograph and signature (JPG or PNG, max 5MB each).';return;}
                for(const file of[photoFile,signatureFile]){if(!/^image\/(jpeg|png|webp)$/.test(file.type)){notice.classList.add('err');notice.textContent='The passport photograph and signature must be JPG, PNG or WEBP images.';return;}if(file.size>5*1024*1024){notice.classList.add('err');notice.textContent='Each image must be 5MB or smaller. Please upload a smaller file.';return;}}}
            const {data:sessionData,error:sessionError}=await sb.auth.getSession(),customer=sessionData?.session?.user;if(sessionError||!customer){location.replace('login.html?next='+encodeURIComponent('portal-services.html?service='+code));return;}
            const metadata=customer.user_metadata||{},customerName=String(metadata.full_name||metadata.name||'').trim(),customerPhone=String(metadata.phone||metadata.phone_number||'').trim().replace(/[\s-]/g,'');if(!customerName||!customerPhone){notice.classList.add('err');notice.textContent='Add your full name and phone number in Account Settings before submitting.';return;}
            if(code==='bvn_by_phone'||code==='nin_validation'){
                const listedPrice=Number(service.price)||0;
                const isValidation=code==='nin_validation';
                if(!window.confirm(`${isValidation?'Submit this NIN validation request?':'Retrieve BVN using this phone number and surname?'}\n\nListed price: ${money(listedPrice)}\n\n${isValidation?'The request is processed asynchronously; failed processing is refunded.':'Abjiktech may refund a no-match; your Mai Goro wallet will not be charged for that result.'}`))return;
                button.disabled=true;button.textContent='Checking provider…';
                try{
                    const validationCodes={'No Record Found':'no_record','SIM/Bank Validation':'simbank_validation','Modification Validation':'modification','Photographic Error':'photo_error'};
                    const providerRequest=isValidation?{service_code:code,nin:inputParams.inputNin,error_type:validationCodes[inputParams.ninValidationType]}:{service_code:code,phone:inputParams.inputPhoneLookup,last_name:inputParams.bvnLastName,first_name:inputParams.bvnFirstName};
                    const {data,error}=await sb.functions.invoke('verify-abjiktech',{body:providerRequest});
                    if(error)throw new Error(await edgeFunctionErrorMessage(error,data,'The provider request failed. Check your connection and try again.'));
                    if(!data?.ok)throw new Error(data?.message||'Could not submit this request.');
                    if(typeof data.balance==='number'){const balance=money(data.balance);const rail=document.getElementById('railWalletBalance');if(rail)rail.textContent=balance;const wallet=document.getElementById('walletBalance');if(wallet)wallet.textContent=balance;}
                    panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap nin"><i class="fa-solid fa-check"></i></span><h2>${isValidation?'NIN validation submitted':data.status==='refunded'?'No BVN match':'BVN retrieval submitted'}</h2><p>${esc(data.message||'Your request was processed.')}</p><pre class="verify-result">${esc(data.result||'')}</pre><p>Reference: <strong>${esc(data.request_code||'—')}</strong></p><a class="profile-submit" href="portal-history.html">View verification history</a></div>`;
                }catch(error){notice.classList.add('err');notice.textContent=error.message||'Could not submit this service request. Please try again.';button.disabled=false;button.textContent=submitLabel;}
                return;
            }
            if(!window.confirm(`Submit ${isBranchVisit?'a branch visit request for':'the request for'} ${service.name}?\n\nListed price: ${Number(service.price)>0?money(service.price):'Price on request'}\n\n${isBranchVisit?'Branch visit and live face capture are required. No wallet charge is made.':'No wallet charge is made. Our team will review the request and contact you about payment and processing.'}`))return;
            button.disabled=true;button.textContent='Submitting…';
            try{const {data:liveService,error:serviceError}=await sb.from('verify_services').select('id,name,price,active').eq('code',code).eq('active',true).single();if(serviceError||!liveService)throw new Error('This service is no longer available.');
                const requestCode='VR-'+crypto.randomUUID().replace(/-/g,'').slice(0,8).toUpperCase();
                /* C.A.C: upload the passport photograph and signature to the
                   private cac-documents bucket first; the request row then
                   stores the storage paths in extra_details. */
                let docPaths=null;
                if(isCac){button.textContent='Uploading photos…';
                    const docFolder=`${customer.id}/${requestCode}`,docExt=file=>({'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[file.type]||'.jpg');
                    const uploadedPhoto=await sb.storage.from('cac-documents').upload(`${docFolder}/photo${docExt(photoFile)}`,photoFile,{contentType:photoFile.type});
                    if(uploadedPhoto.error)throw new Error('Could not upload your passport photograph: '+(uploadedPhoto.error.message||'please try a smaller JPG or PNG image.'));
                    const uploadedSignature=await sb.storage.from('cac-documents').upload(`${docFolder}/signature${docExt(signatureFile)}`,signatureFile,{contentType:signatureFile.type});
                    if(uploadedSignature.error)throw new Error('Could not upload your signature: '+(uploadedSignature.error.message||'please try a smaller JPG or PNG image.'));
                    docPaths={passport_photo_path:uploadedPhoto.data.path,signature_path:uploadedSignature.data.path};
                    button.textContent='Submitting…';}
                const lookup=isBranchVisit?'BRANCH VISIT':inputParams.inputNin||inputParams.inputBvn||inputParams.inputPhoneLookup||inputParams.inputTrackingId||inputParams.inputCacName1||inputParams.inputJambProfile||Object.values(inputParams)[0]||'';
                const payload={request_code:requestCode,user_id:customer.id,user_email:customer.email,service_id:liveService.id,lookup_value:lookup,customer_name:customerName,customer_phone:customerPhone,status:'pending'};
                const probe=await sb.from('verify_requests').select('extra_details').limit(1);if(!probe.error)payload.extra_details=JSON.stringify(isBranchVisit?{request_type:'branch_visit',preferred_visit_date:inputParams.modVisitDate,branch_visit_confirmed:true}:{...Object.fromEntries(Object.entries(inputParams).filter(([key])=>!['inputNin','inputBvn','inputPhoneLookup'].includes(key))),...(docPaths||{})});
                let inserted=await sb.from('verify_requests').insert(payload);if(inserted.error&&payload.extra_details&&/extra_details/i.test(inserted.error.message||'')){delete payload.extra_details;inserted=await sb.from('verify_requests').insert(payload);}if(inserted.error)throw inserted.error;
                panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap nin"><i class="fa-solid fa-check"></i></span><h2>${isBranchVisit?'Branch visit request received':'Request submitted'}</h2><p>${esc(liveService.name)} ${isBranchVisit?'was recorded as a branch visit request. Visit a Mai Goro branch for live face capture; our team will contact you to confirm the appointment and payment.':'was submitted for review. No wallet charge was made.'}</p><p>Request reference: <strong>${esc(requestCode)}</strong></p><a class="profile-submit" href="portal-history.html">View verification history</a></div>`;
            }catch(error){notice.classList.add('err');notice.textContent=error.message||'Could not submit this request. Please try again.';button.disabled=false;button.textContent=submitLabel;}
        });
    }
    async function loadHistory(user){
        const state=document.getElementById('verifyState'),list=document.getElementById('verifyList');const {data,error}=await sb.from('verify_requests').select('request_code,service_name,lookup_value,amount,status,result_text,extra_details,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50);
        if(error){state.textContent='Could not load verification history. Refresh to retry.';return;}if(!data?.length){state.textContent='No verification requests yet.';return;}state.remove();list.innerHTML=data.map(v=>{let pdfPath='',slipNum='',slipKind='',providerRef='',providerState='',providerComment='',providerName='',serviceCode='';try{const ex=JSON.parse(v.extra_details||'{}');pdfPath=String(ex.pdf_path||'');providerName=String(ex.provider||'');serviceCode=String(ex.service_code||'');const ud=ex.user_data||{};slipNum=String(ud.nin||ud.bvn||v.lookup_value||'');const nm=String(ex.slip_type||'');slipKind=nm.toLowerCase().replace(/^(nin|bvn)\s+/,'')||'slip';providerRef=String(ex.provider_reference||ex.transaction_id||'');providerState=String(ex.provider_status||'');providerComment=String(ex.provider_comment||'');}catch(e){}const fileName=(slipNum.replace(/[^\dA-Za-z]/g,'')+'_'+slipKind.replace(/[^\da-z]/g,'')+'.pdf')||'slip.pdf';const download=pdfPath?`<button class="v-btn v-btn-copy slip-download" type="button" data-slip-path="${esc(pdfPath)}"><i class="fa-solid fa-download" aria-hidden="true"></i> Slip</button>`:'';const canRenderSlip=(providerName==='s8v'&&v.status==='approved'&&(serviceCode==='nin_ipe_clearance'||serviceCode==='nin_personalization_express'));
            const renderSlip=canRenderSlip?`<button class="v-btn v-btn-copy s8v-slip" type="button" data-request-code="${esc(v.request_code||'')}"><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> ${pdfPath?'Regenerate slip':'Standard slip'}</button>`:'';const refreshStatus=(providerName==='abjiktech'||providerName==='s8v')&&v.status==='pending'?`<button class="v-btn v-btn-copy provider-status" type="button" data-provider="${esc(providerName)}" data-request-code="${esc(v.request_code||'')}">Check status</button>`:'';const providerInfo=(v.status!=='approved'&&(providerRef||providerComment))?`<div class="request-note" style="margin:8px 0 0;flex-basis:100%">Provider reference: <b>${esc(providerRef||'—')}</b>${providerState?` · Status: ${esc(providerState)}`:''}${providerComment?`<br>${esc(providerComment)}`:''}</div>`:'';return `<article class="order-item" data-slip-file="${esc(fileName)}"><div><b>${esc(v.service_name)}</b><small class="tx-date">${esc(v.request_code||'—')} · ${date(v.created_at)} · ${esc(v.lookup_value||'')}</small></div><strong>${money(v.amount)}</strong><span class="order-status ${esc(v.status)}">${esc(v.status)}</span>${providerInfo}${refreshStatus}${renderSlip}${download}${v.result_text&&(v.status==='approved'||providerName==='abjiktech'||providerName==='s8v')?`<pre class="verify-result">${esc(String(v.result_text).replace(/^Provider:\s*S8V\s*$/gim,'').replace(/^Photo: included in provider response\s*$/gim,'').replace(/S8V/gi,'').replace(/\s{2,}/g,' ').replace(/\n{3,}/g,'\n\n').trim())}</pre>`:''}</article>`;}).join('');
        list.onclick=async event=>{const statusBtn=event.target.closest('.provider-status');if(statusBtn&&!statusBtn.disabled){statusBtn.disabled=true;statusBtn.textContent='Checking…';const provider=statusBtn.dataset.provider==='s8v'?'verify-s8v':'verify-abjiktech';try{const {data,error}=await sb.functions.invoke(provider,{body:{action:'status',request_code:statusBtn.dataset.requestCode}});if(error)throw new Error(await edgeFunctionErrorMessage(error,data,'Could not check the provider status. Try again.'));if(!data?.ok)throw new Error(data?.message||'Could not check status.');if(typeof data.balance==='number'){const balance=money(data.balance);const rail=document.getElementById('railWalletBalance');if(rail)rail.textContent=balance;const wallet=document.getElementById('walletBalance');if(wallet)wallet.textContent=balance;}if(statusBtn.dataset.provider==='s8v'&&data.status==='pending'){alert(cleanMsg(data.message)||'Your request is being processed. Please check back shortly...');statusBtn.disabled=false;statusBtn.textContent='Check status';return;}if(statusBtn.dataset.provider==='s8v'&&data.status==='approved'&&(data.service_code==='nin_ipe_clearance'||data.service_code==='nin_personalization_express')){statusBtn.textContent='Generating slip…';try{await sb.functions.invoke('verify-slip',{body:{action:'render_s8v_personalization',request_code:statusBtn.dataset.requestCode}});}catch(e){} }location.reload();}catch(error){alert(error.message||'Could not check status.');statusBtn.disabled=false;statusBtn.textContent='Check status';}return;}const renderBtn=event.target.closest('.s8v-slip');if(renderBtn&&!renderBtn.disabled){renderBtn.disabled=true;renderBtn.innerHTML='<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Preparing…';try{const {data,error}=await sb.functions.invoke('verify-slip',{body:{action:'render_s8v_personalization',request_code:renderBtn.dataset.requestCode}});if(error)throw new Error(await edgeFunctionErrorMessage(error,data,'Could not generate the standard slip. Try again.'));if(!data?.ok)throw new Error(data?.message||'Could not generate the standard slip.');if(data.pdf_base64){const chars=atob(data.pdf_base64);const bytes=new Uint8Array(chars.length);for(let i=0;i<chars.length;i++)bytes[i]=chars.charCodeAt(i);const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const item=renderBtn.closest('[data-slip-file]');const a=document.createElement('a');a.href=url;a.download=item?item.dataset.slipFile:'nin_standard_slip.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}if(data.pdf_path){location.reload();return;}renderBtn.disabled=false;renderBtn.innerHTML='<i class="fa-solid fa-file-pdf" aria-hidden="true"></i> Standard slip';}catch(error){alert(error.message||'Could not generate the standard slip.');renderBtn.disabled=false;renderBtn.innerHTML='<i class="fa-solid fa-file-pdf" aria-hidden="true"></i> Standard slip';}return;}const btn=event.target.closest('[data-slip-path]');if(!btn||btn.disabled)return;event.preventDefault();btn.disabled=true;sb.storage.from('slips').createSignedUrl(btn.dataset.slipPath,300).then(({data:signed,error:signError})=>{btn.disabled=false;if(signError||!signed?.signedUrl){alert('Could not create the slip download link. Refresh and try again.');return;}const item=btn.closest('[data-slip-file]');const a=document.createElement('a');a.href=signed.signedUrl;a.download=item?item.dataset.slipFile:'slip.pdf';document.body.appendChild(a);a.click();a.remove();});};
    }
    async function loadPinOrders(user){
        const state=document.getElementById('ordersState'),list=document.getElementById('ordersList');
        const {data,error}=await sb.from('pin_orders').select('id,order_code,product_name,quantity,amount,status,delivered_codes,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50);
        if(error){state.textContent='Could not load exam PIN orders. Refresh to retry.';return;}
        if(!data?.length){state.textContent='No PIN orders yet. Use Browse exam PINs to see available products.';return;}
        state.remove();
        const customerName=String((user.user_metadata||{}).full_name||(user.user_metadata||{}).name||'').trim();
        list.innerHTML=data.map(o=>{
            const codes=String(o.delivered_codes||'').split(/\r?\n/).filter(c=>c.trim());
            return `<article class="order-item" data-ref="${esc(o.order_code||'')}" data-product="${esc(o.product_name||'Exam PIN')}" data-exam="${esc(String(o.product_name||'').replace(/\s+(Result PIN|Token|PIN)$/i,''))}" data-code="${esc(codes[0]?.trim()||'')}" data-qty="${Number(o.quantity)||1}" data-amount="${Number(o.amount)||0}" data-date="${esc(date(o.created_at))}" data-customer="${esc(customerName)}">
              <div><b>${esc(o.product_name||'Exam PIN')} × ${esc(o.quantity)}</b><small class="tx-date">${esc(o.order_code||'—')} · ${date(o.created_at)}</small></div>
              <strong>${money(o.amount)}</strong><span class="order-status ${esc(o.status)}">${esc(o.status)}</span>
              ${o.status==='approved'&&codes.length?`<pre class="verify-result">${esc(o.delivered_codes)}</pre><button class="v-btn v-btn-copy history-pdf" type="button"><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> PDF receipt</button>`:''}
            </article>`;
        }).join('');
        list.onclick=event=>{
            const btn=event.target.closest('.history-pdf');if(!btn)return;
            const a=btn.closest('[data-ref]');
            const pdf=buildPinReceiptPdf({exam:a.dataset.exam||a.dataset.product,order_code:a.dataset.ref,product_name:a.dataset.product,quantity:Number(a.dataset.qty),amount:Number(a.dataset.amount),balance:'',codes:a.dataset.code,date:a.dataset.date,customer:a.dataset.customer});
            const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
            const link=document.createElement('a');link.href=url;
            link.download=`${String(a.dataset.code||'pin').replace(/[^A-Za-z0-9]/g,'')}_receipt.pdf`;
            document.body.appendChild(link);link.click();link.remove();
            setTimeout(()=>URL.revokeObjectURL(url),60000);
        };
    }

    /* Startup can stall on a slow network or an auth-token refresh. Say so
       after 15 seconds instead of spinning on the loading text forever, and
       always log the reason when startup fails. */
    const startupLoading = document.getElementById('portalLoading');
    const startupWatchdog = setTimeout(() => {
        if (!document.getElementById('portalMain').classList.contains('ready')) {
            startupLoading.textContent = 'Still loading — check your internet connection, then refresh this page.';
        }
    }, 15000);
    start().then(() => clearTimeout(startupWatchdog)).catch(err => {
        clearTimeout(startupWatchdog);
        console.error('Portal startup failed:', err);
        startupLoading.textContent = 'Could not load your account. Refresh to try again.';
    });
})();
