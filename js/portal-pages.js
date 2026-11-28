(() => {
    const page = document.body.dataset.portalPage || 'dashboard';
    const menu = [
        ['dashboard', 'Dashboard', 'fa-gauge-high', 'portal.html'],
        ['wallet', 'Wallet & Funding', 'fa-wallet', 'portal-wallet.html'],
        ['transactions', 'Transactions', 'fa-receipt', 'portal-transactions.html'],
        ['settings', 'Account Settings', 'fa-user-gear', 'portal-settings.html'],
        ['services', 'Verification Services', 'fa-shield-halved', 'portal-services.html'],
        ['modification', 'Modification Menu', 'fa-user-pen', 'portal-modification.html'],
        ['cac', 'C.A.C Services', 'fa-briefcase', 'portal-cac.html'],
        ['history', 'Verification History', 'fa-list-check', 'portal-history.html'],
        ['pins', 'Exam PIN Orders', 'fa-graduation-cap', 'portal-exam-pins.html']
    ];
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const money = n => '₦' + Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 });
    const date = value => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    const content = document.getElementById('portalContent');
    const sidebar = document.getElementById('portalSidebarMount');

    sidebar.innerHTML = `
        <button type="button" class="rail-toggle" id="portalRailToggle" aria-expanded="false" aria-controls="portalShortcuts"><i class="fa-solid fa-bars"></i> Account Menu</button>
        <button type="button" class="rail-backdrop" id="railBackdrop" hidden aria-label="Close account menu"></button>
        <nav class="service-shortcuts" id="portalShortcuts" aria-label="Account shortcuts">
            <div class="rail-user"><div class="rail-avatar" id="railAvatar" style="display:grid;place-items:center;font-size:27px;font-weight:700;color:#fff;background:var(--brand)">M</div><h3 class="rail-name" id="railUserName">Customer</h3><div class="rail-wallet">Wallet: <strong class="rail-badge" id="railWalletBalance">…</strong></div></div>
            ${menu.map(([key,label,icon,url],i) => `${i===1?'<div class="rail-header-label">Account</div>':''}${i===4?'<div class="rail-header-label">Services</div>':''}<a class="rail-item ${page===key?'is-active':''}" href="${url}" ${page===key?'aria-current="page"':''}><i class="fa-solid ${icon}" aria-hidden="true"></i><span>${label}</span></a>`).join('')}
            <div class="rail-footer-links"><a class="rail-item" href="fund-wallet.html"><i class="fa-solid fa-building-columns"></i><span>Fund Wallet</span></a><a class="rail-item" href="portal-services.html"><i class="fa-solid fa-id-card"></i><span>New Verification</span></a><button type="button" class="rail-logout" id="railLogout"><i class="fa-solid fa-right-from-bracket"></i><span>Sign Out</span></button></div>
        </nav>`;

    const descriptions = {
        dashboard: `<section class="dashboard-header"><div class="user-greeting"><div class="user-avatar" id="portalInitial">M</div><div class="user-meta"><h1>Welcome, <span id="portalName">Customer</span></h1><p><span id="portalEmail">—</span><span id="portalPhone">—</span></p></div></div><div class="header-actions"><a href="portal-wallet.html" class="hdr-btn hdr-btn-primary"><i class="fa-solid fa-wallet"></i> Wallet &amp; Funding</a></div></section>
            <h2 class="portal-section-title">Wallet balance</h2><section class="dash-cards-row"><article class="dash-card"><div class="dash-card-title">Available balance</div><div class="dash-card-val" id="walletBalance">—</div><div class="dash-card-sub" id="walletSub">Loading your wallet…</div><div class="dash-card-actions"><a class="v-btn v-btn-copy" href="portal-wallet.html">Wallet details</a><a class="v-btn v-btn-copy" href="fund-wallet.html">Fund wallet</a></div></article></section><h2 class="portal-section-title">Quick services</h2><section class="dash-cards-row quick-services"><a class="dash-card quick-service-card" href="portal-services.html"><div class="dash-card-title"><i class="fa-solid fa-shield-halved"></i> Verification Services</div><div class="dash-card-sub">Browse verification services and current prices.</div><span class="v-btn v-btn-copy">Open services <i class="fa-solid fa-arrow-right"></i></span></a><a class="dash-card quick-service-card" href="portal-exam-pins.html"><div class="dash-card-title"><i class="fa-solid fa-graduation-cap"></i> Exam PINs</div><div class="dash-card-sub">Browse and request available exam PINs.</div><span class="v-btn v-btn-copy">Browse PINs <i class="fa-solid fa-arrow-right"></i></span></a><a class="dash-card quick-service-card" href="portal-history.html"><div class="dash-card-title"><i class="fa-solid fa-list-check"></i> Verification History</div><div class="dash-card-sub">Review your submitted verification requests.</div><span class="v-btn v-btn-copy">View history <i class="fa-solid fa-arrow-right"></i></span></a></section>
            `,
        wallet: `<section class="dash-cards-row"><article class="dash-card"><div class="dash-card-title">Available balance</div><div class="dash-card-val" id="walletBalance">—</div><div class="dash-card-sub" id="walletSub">Loading your wallet…</div><div class="dash-card-actions"><a href="fund-wallet.html" class="v-btn v-btn-copy">Fund wallet</a><a href="portal-transactions.html" class="v-btn v-btn-copy">Transaction history</a></div></article><article class="dash-card"><div class="dash-card-title">Dedicated Funding Account</div><div id="fundingAccount"><div class="dash-card-val dash-card-val-sm" id="fundingAccountState">Checking…</div><div class="dash-card-sub" id="fundingAccountSub">Loading your assigned account details.</div></div><div class="dash-card-actions"><a href="fund-wallet.html" class="v-btn v-btn-copy">Funding options</a></div></article></section>`,
        transactions: `<section class="tx-panel"><div class="table-scroll"><table class="ledger-table"><thead><tr><th>Reference</th><th>Description</th><th>Amount</th><th>Balance</th><th>Status</th><th>Date</th></tr></thead><tbody id="txTableBody"><tr><td colspan="6">Loading your transactions…</td></tr></tbody></table></div></section>`,
        settings: `<section class="profile-grid"><article class="profile-card"><h3>Profile details</h3><p class="pc-sub">Update the contact details used for your account.</p><div class="profile-field"><label for="profName">Full name</label><input id="profName" type="text"></div><div class="profile-field"><label for="profEmail">Email address</label><input id="profEmail" type="email" readonly></div><div class="profile-field"><label for="profPhone">Phone number</label><input id="profPhone" type="tel"></div><div class="profile-field"><label for="profAddress">Address</label><input id="profAddress" type="text"></div><button class="profile-submit" id="profileSave" type="button">Save changes</button><div id="profileNotice" class="profile-notice" role="status"></div></article><article class="profile-card"><h3>Change password</h3><p class="pc-sub">Use at least 8 characters and enter your current password.</p><form id="passwordForm" novalidate><div class="profile-field"><label for="pwCurrent">Current password</label><input id="pwCurrent" type="password" autocomplete="current-password"></div><div class="profile-field"><label for="pwNew">New password</label><input id="pwNew" type="password" autocomplete="new-password"></div><div class="profile-field"><label for="pwConfirm">Confirm new password</label><input id="pwConfirm" type="password" autocomplete="new-password"></div><button class="profile-submit" id="pwSubmit" type="submit">Update password</button><div id="pwNotice" class="profile-notice" role="status"></div></form></article></section>`,
        services: `<h2 class="portal-section-title">Available Services &amp; Pricing</h2><p class="pc-sub">Choose a slip type and a lookup method below to generate your NIN or BVN slip.</p><div class="slip-pills" id="slipPills" role="tablist" aria-label="Choose an identity section"><button class="slip-pill is-active" type="button" role="tab" aria-selected="true" data-pill="nin">NIN slips</button><button class="slip-pill" type="button" role="tab" aria-selected="false" data-pill="bvn">BVN slips</button></div><div class="slip-shop-panel" id="slipShopPanel"></div><div id="serviceGroups"><p class="orders-loading">Loading available services…</p></div><section class="request-panel" id="serviceRequestPanel" hidden></section>`,
        modification: `<h2 class="portal-section-title">Branch &amp; online corrections</h2><p class="pc-sub">NIN corrections need a Mai Goro branch visit for live face capture; BVN corrections are completed online. Choose a correction to continue.</p><div id="serviceGroups"><p class="orders-loading">Loading available services…</p></div><section class="request-panel" id="serviceRequestPanel" hidden></section>`,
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

    async function start() {
        const { data, error } = await sb.auth.getSession();
        if (error || !data?.session) { location.replace('login.html?next=' + encodeURIComponent(location.pathname.split('/').pop())); return; }
        const user = data.session.user;
        const meta = user.user_metadata || {};
        const name = meta.full_name || meta.username || (user.email || '').split('@')[0] || 'Customer';
        const put = (id,value) => { const el=document.getElementById(id); if(el) el.value=value ?? ''; };
        const set = (id,value) => { const el=document.getElementById(id); if(el) el.textContent=value ?? ''; };
        set('railUserName',name); set('railAvatar',name.trim().slice(0,1).toUpperCase());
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
        if(page==='services'||page==='modification'||page==='cac'||page==='pins') await loadServices();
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
        modification:{title:'Modification Menu',icon:'fa-user-pen'}
    };
    /* Per-service icons were dropped along with the card badge row (each card
       now shows its own preview image instead). */
    const SERVICE_IMAGES={
        nin_search:'nin.webp',nin_search_v3:'nin.webp',nin_search_v4:'nin.webp',nin_search_v5:'nin.webp',
        nin_by_phone:'nin.webp',nin_by_phone_v3:'nin.webp',nin_ipe_clearance:'nin.webp',
        nin_standard_slip:'standard.jpeg',nin_premium_slip:'premium.jpeg',nin_validation:'nin.webp',
        nin_demographics:'nin.webp',nin_modification:'nin.webp',
        bvn_search:'bvncard.jpeg',bvn_pro:'bvncard.jpeg',bvn_by_phone:'bvncard.jpeg',
        bvn_premium_slip:'bvncard.jpeg',bvn_modification:'bvncard.jpeg',
        cac_business_name:'company.webp',cac_company_ltd:'company.webp',cac_organization_registration:'company.webp',
        mod_nin_name:'nin.webp',mod_nin_dob:'nin.webp',mod_nin_phone:'nin.webp',
        mod_bvn_name:'bvncard.jpeg',mod_bvn_dob:'bvncard.jpeg',mod_bvn_phone:'bvncard.jpeg'
    };
    const SERVICE_CATEGORY_IMAGES={nin:'nin.webp',bvn:'bvncard.jpeg',cac:'company.webp',exam:'pin.webp',modification:'nin.webp'};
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
                group.hidden=group.dataset.cat!==cat;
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
            nin:['nin_ipe_clearance'],
            bvn:['bvn_by_phone'],
            exam:['neco_token','waec_result_checker','nabteb_token','nbais_token'],
            cac:['cac_business_name','cac_company_ltd','cac_organization_registration'],
            modification:['mod_nin_name','mod_bvn_name','mod_nin_dob','mod_bvn_dob','mod_nin_phone','mod_bvn_phone']
        };
        /* The main services catalogue also exposes the C.A.C cards; its
           dedicated side-panel page remains available. */
        const pageCategories={services:['nin','bvn'],modification:['modification'],cac:['cac'],pins:['exam']}[page]||Object.keys(allowed);
        const names={nin_by_phone:'NIN Phone Number',nin_search:'NIN Verification',nin_search_v3:'NIN Verification V3',nin_search_v4:'NIN Search V4',nin_search_v5:'NIN Verification V5',nin_by_phone_v3:'NIN By Phone V3',nin_ipe_clearance:'Personalization Services',bvn_search:'BVN Verification',bvn_by_phone:'BVN Retrieval by Phone',cac_business_name:'CAC Business Name Registration',cac_company_ltd:'CAC Limited Company Registration',cac_organization_registration:'CAC Organization Registration',mod_nin_name:'Correction of Name NIN',mod_bvn_name:'Correction of Name BVN',mod_nin_dob:'Correction of DOB NIN',mod_bvn_dob:'Correction of DOB BVN',mod_nin_phone:'Change of Phone Number NIN',mod_bvn_phone:'Change of Phone Number BVN'};
        const groups=[];let products=[];
        for(const [cat,codes] of Object.entries(allowed)){
            if(!pageCategories.includes(cat))continue;
            const rows=(data||[]).filter(service=>codes.includes(service.code)).sort((a,b)=>codes.indexOf(a.code)-codes.indexOf(b.code));
            if(cat==='exam'){
                const pins=await sb.from('pin_products').select('id,exam,name,price').eq('active',true).order('price');
                products=pins.error?[]:(pins.data||[]);
                const cards=products.map(pinCard).concat(rows.map(service=>serviceCard(service,names[service.code]||service.name,cat)));
                const note=pins.error?'<p class="svc-group-note">Exam PIN prices could not be loaded. Refresh to try again.</p>':'';
                if(cards.length||pins.error)groups.push(serviceGroup(cat,cards,note));
                continue;
            }
            const cards=rows.map(service=>serviceCard(service,names[service.code]||service.name,cat));
            if(cat==='bvn')cards.push(categoryShortcutCard('BVN Modification','Choose a BVN name, date-of-birth, or phone-number correction.','portal-modification.html?category=modification#serviceGroups','View BVN corrections','fa-user-pen','bvn'));
            if(!cards.length)continue;
            groups.push(serviceGroup(cat,cards,'',page==='services'?'More services':''));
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
        const image=SERVICE_IMAGES[service.code]||SERVICE_CATEGORY_IMAGES[cat]||'pin.webp';
        return `<a class="svc-card has-image" data-cat="${cat}" href="${esc(here)}?service=${encodeURIComponent(service.code)}#serviceRequestPanel">`
            +serviceImageMarkup(image,name)
            +`<h3 class="svc-card-title">${esc(name)}</h3>`
            +`<p class="svc-card-desc">${esc(service.description||service.name)}</p>`
            +`<span class="svc-card-foot"><span class="svc-card-price${price?'':' is-request'}">${price?money(price):'Price on request'}</span>`
            +`<span class="svc-card-cta">Start request<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></span></a>`;
    }
    function categoryShortcutCard(name,description,url,action,icon,cat){
        const image=SERVICE_CATEGORY_IMAGES[cat]||'pin.webp';
        return `<a class="svc-card has-image" data-cat="${cat}" href="${esc(url)}">`
            +serviceImageMarkup(image,name)
            +`<h3 class="svc-card-title">${esc(name)}</h3>`
            +`<p class="svc-card-desc">${esc(description)}</p>`
            +`<span class="svc-card-foot"><span class="svc-card-price is-request">Correction options</span>`
            +`<span class="svc-card-cta">${esc(action)}<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></span></a>`;
    }
    function pinCard(product){
        const exam=String(product.exam||'').trim();
        const image=PIN_PRODUCT_IMAGES[exam.toLowerCase()]||'pin.webp';
        return `<a class="svc-card has-image" data-cat="exam" href="${esc(here)}?pin_product=${encodeURIComponent(product.id)}#serviceRequestPanel">`
            +serviceImageMarkup(image,`${exam} PIN preview`)
            +`<h3 class="svc-card-title">${esc(product.name||exam||'Exam PIN')}</h3>`
            +`<p class="svc-card-desc">Exam PIN for ${esc(exam||'your exam')}.</p>`
            +`<span class="svc-card-foot"><span class="svc-card-price">${money(product.price)}</span>`
            +`<span class="svc-card-cta">Order PIN<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></span></a>`;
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
    async function openPinOrderRequest(products){
        const productId=new URLSearchParams(location.search).get('pin_product');
        if(!productId)return;
        const panel=document.getElementById('serviceRequestPanel');
        const product=(products||[]).find(item=>String(item.id)===productId);
        panel.hidden=false;
        if(!product){panel.innerHTML='<p class="orders-empty">That PIN product is unavailable. Choose an active product from the Exam PINs menu.</p>';return;}
        panel.innerHTML=`<div class="request-heading"><div><h2>Order ${esc(product.name)}</h2><p>${esc(product.exam)} · ${money(product.price)} per PIN</p></div><strong id="pinOrderTotal">${money(product.price)}</strong></div><form id="pinOrderForm" novalidate><div class="request-fields"><label class="request-field" for="pinOrderQuantity">Quantity (1–100)<input id="pinOrderQuantity" type="number" min="1" max="100" step="1" value="1" required></label></div><p class="request-note">This submits an order request only. It does not charge your wallet or collect payment. Our team will contact you to arrange payment; PINs are delivered after payment is confirmed.</p><div class="request-actions"><button class="profile-submit" id="pinOrderSubmit" type="submit">Submit order request</button><a class="v-btn v-btn-copy" href="portal-exam-pins.html">View my PIN orders</a></div><div class="profile-notice" id="pinOrderNotice" role="status"></div></form>`;
        panel.scrollIntoView({behavior:'smooth',block:'start'});
        const quantityInput=document.getElementById('pinOrderQuantity');
        quantityInput.addEventListener('input',()=>{const quantity=Math.min(100,Math.max(1,Number(quantityInput.value)||1));document.getElementById('pinOrderTotal').textContent=money(Number(product.price)*quantity);});
        document.getElementById('pinOrderForm').addEventListener('submit',async event=>{
            event.preventDefault();const notice=document.getElementById('pinOrderNotice'),button=document.getElementById('pinOrderSubmit');notice.className='profile-notice visible';
            const quantity=Number(quantityInput.value);
            if(!Number.isInteger(quantity)||quantity<1||quantity>100){notice.classList.add('err');notice.textContent='Enter a quantity between 1 and 100.';quantityInput.focus();return;}
            const {data:sessionData,error:sessionError}=await sb.auth.getSession(),customer=sessionData?.session?.user;if(sessionError||!customer){location.replace('login.html?next='+encodeURIComponent('portal-services.html?pin_product='+productId));return;}
            const metadata=customer.user_metadata||{},customerName=String(metadata.full_name||metadata.name||'').trim(),customerPhone=String(metadata.phone||metadata.phone_number||'').trim();if(!customerName||!customerPhone){notice.classList.add('err');notice.textContent='Add your full name and phone number in Account Settings before ordering.';return;}
            const total=Number(product.price)*quantity;if(!window.confirm(`Submit an order request for ${quantity} × ${product.name} (${money(total)})?\n\nNo payment is collected now. Our team will contact you with payment instructions.`))return;
            button.disabled=true;button.textContent='Submitting…';
            try{const orderCode='MG-'+crypto.randomUUID().replace(/-/g,'').slice(0,12).toUpperCase();const {data:order,error}=await sb.from('pin_orders').insert({order_code:orderCode,user_id:customer.id,user_email:customer.email,customer_name:customerName,customer_phone:customerPhone,product_id:product.id,quantity,status:'pending',customer_note:'Order request submitted in Verification Services; payment is pending confirmation.'}).select('order_code,product_name,amount').single();if(error)throw error;
                panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap nin"><i class="fa-solid fa-check"></i></span><h2>PIN order request received</h2><p>${esc(order?.product_name||product.name)} × ${quantity} · ${money(order?.amount??total)}</p><p>Order reference: <strong>${esc(order?.order_code||orderCode)}</strong></p><p>We’ll contact you to arrange payment. No payment was taken, and PINs will be released after payment is confirmed.</p><a class="profile-submit" href="portal-exam-pins.html">View my PIN orders</a></div>`;
            }catch(error){notice.classList.add('err');notice.textContent=error.message||'Could not submit this order request. Please try again.';button.disabled=false;button.textContent='Submit order request';}
        });
    }
    /* ─── NIN/BVN slip shop ────────────────────────────────────────────
       One panel replaces the old one-card-per-lookup-variant spread:
       pick a slip type, pick how the record is looked up, then submit.
       The request saves against the chosen slip product, so the price
       recorded in history is always that slip's own price. */
    const SLIP_SHOPS={
        nin:{slips:['nin_premium_slip','nin_standard_slip','nin_regular_slip','vnin_slip'],
             images:{nin_premium_slip:'premium.jpeg',nin_standard_slip:'standard.jpeg',nin_regular_slip:'regular.png',vnin_slip:'nin.webp'},
             lookups:[['nin','NIN number'],['phone','Phone number'],['demographics','Demography']]},
        bvn:{slips:['bvn_premium_slip','bvn_standard_slip'],
             images:{bvn_premium_slip:'bvncard.jpeg',bvn_standard_slip:'bvnslip.png'},
             lookups:[['bvn','BVN number']]}
    };
    function chargeFmt(price){return '₦'+Number(price||0).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});}
    function slipLookupFields(kind){
        if(kind==='phone')return [['slipPhone','Registered phone number','tel']];
        if(kind==='demographics')return [['slipName','Full name','text'],['slipDob','Date of birth','date'],['slipState','State of origin','text']];
        if(kind==='bvn')return [['slipBvn','BVN','text']];
        return [['slipNin','NIN','text']];
    }
    function slipFieldsHtml(kind){
        const fields=slipLookupFields(kind);
        const body=fields.map(([id,label,type])=>`<label class="request-field"><span>${esc(label)} *</span><input id="${id}" type="${type}" required ${['slipNin','slipBvn'].includes(id)?'maxlength="11" inputmode="numeric" placeholder="11 digits"':''}></label>`).join('');
        return `<div class="request-fields${fields.length===1?' slip-single':''}" id="slipFields">${body}</div>`;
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
            +`<div class="slip-charge-bar"><span class="slip-charge">Charge <b id="slipCharge">${chargeFmt(slips[0].price)}</b></span><button class="slip-generate" id="slipGenerate" type="submit">Generate slip</button></div>`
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
            if(lookup==='demographics'&&values.slipName.length<3){notice.classList.add('err');notice.textContent='Enter the full name as registered with NIMC.';return;}
            const {data:sessionData,error:sessionError}=await sb.auth.getSession(),customer=sessionData?.session?.user;
            if(sessionError||!customer){location.replace('login.html?next='+encodeURIComponent('portal-services.html'));return;}
            const metadata=customer.user_metadata||{},customerName=String(metadata.full_name||metadata.name||'').trim(),customerPhone=String(metadata.phone||metadata.phone_number||'').trim().replace(/[\s-]/g,'');
            if(!customerName||!customerPhone){notice.classList.add('err');notice.textContent='Add your full name and phone number in Account Settings before submitting.';return;}
            const lookupLabel=(shop.lookups.find(([kind])=>kind===lookup)||['',''])[1];
            if(!window.confirm(`Charge ${chargeFmt(slip.price)} from your wallet and generate your ${slip.name} now?\n\nLookup method: ${lookupLabel}\n\nYour wallet is charged only if the slip is generated successfully.`))return;
            button.disabled=true;button.textContent='Generating…';
            try{
                const payload={slip_code:slip.code,lookup_method:lookup,nin:values.slipNin||undefined,bvn:values.slipBvn||undefined,phone:values.slipPhone||undefined,name:values.slipName||undefined,dob:values.slipDob||undefined};
                const {data,error}=await sb.functions.invoke('verify-slip',{body:payload});
                if(error)throw new Error('Could not reach the verification service. Please try again.');
                if(!data?.ok){
                    notice.classList.add('err');
                    if(data?.error==='insufficient_balance'){notice.textContent=`Your wallet balance (${chargeFmt(data?.balance||0)}) is not enough. Fund your wallet, then try again.`;}
                    else notice.textContent=data?.message||'Could not generate this slip. Nothing was charged. Please try again.';
                    button.disabled=false;button.textContent='Generate slip';return;
                }
                const u=data.user_data||{};
                const rows=[['NIN',u.nin],['Name',[u.first_name,u.middle_name,u.last_name].filter(Boolean).join(' ')],['Gender',u.gender],['Date of birth',u.date_of_birth],['Phone',u.phone_number],['Address',u.address]].filter(row=>row[1]);
                panel.innerHTML=`<div class="request-success"><span class="cat-icon-wrap nin"><i class="fa-solid fa-check"></i></span><h2>Slip generated</h2><p>${esc(slip.name)} · ${chargeFmt(data.amount)} charged from your wallet.</p><dl class="slip-result">${rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl><a class="profile-submit" id="slipDownload"><i class="fa-solid fa-download" aria-hidden="true"></i> Download slip PDF</a><p class="slip-success-note">Also saved in <a href="portal-history.html">your history</a> — you can download it again any time.</p></div>`;
                const link=panel.querySelector('#slipDownload');
                const slipType=slip.code.replace(/^(nin|bvn)_/,'');
                const slipNumber=String(u.nin||u.bvn||values.slipNin||values.slipBvn||values.slipPhone||'slip').replace(/[^\dA-Za-z]/g,'');
                if(data.pdf_base64){
                    const chars=atob(data.pdf_base64);
                    const bytes=new Uint8Array(chars.length);
                    for(let i=0;i<chars.length;i++)bytes[i]=chars.charCodeAt(i);
                    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
                    link.href=url;link.download=`${slipNumber}_${slipType}.pdf`;
                }else{
                    link.removeAttribute('href');link.style.display='none';
                }
            }catch(error){
                notice.classList.add('err');
                notice.textContent=error.message||'Could not generate this slip. Please try again.';
                button.disabled=false;button.textContent='Generate slip';
            }
        });
    }
    async function openServiceRequest(services){
        const panel=document.getElementById('serviceRequestPanel');
        const code=new URLSearchParams(location.search).get('service');
        if(!code)return;
        /* The old per-variant lookups (V3/V4/V5) are retired: the slip shop
           panel below covers NIN and BVN with its own lookup toggle. Checked
           before the catalogue lookup so the message stays friendly even
           after the database rows are switched off. */
        if(['nin_search_v3','nin_search_v4','nin_search_v5','nin_by_phone_v3'].includes(code)){
            panel.hidden=false;
            panel.innerHTML='<p class="orders-empty">This lookup was replaced by the slip shop. Open <b>NIN Verification</b> or <b>NIN Phone Number</b> and pick your slip type and lookup method there.</p>';
            return;
        }
        const service=services.find(item=>item.code===code);
        if(!service){panel.hidden=false;panel.innerHTML='<p class="orders-empty">This service is unavailable right now. Choose an available service from the list.</p>';return;}
        if(page==='services'&&(code==='nin_search'||code==='nin_by_phone'||code==='bvn_search')){activateSlipTab(code.startsWith('bvn')?'bvn':'nin');return;}
        const fieldSpecs={
            nin_by_phone:[['inputPhoneLookup','Registered phone number','tel','required']],nin_search:[['inputNin','NIN','text','required']],nin_ipe_clearance:[['inputTrackingId','Tracking ID','text','required']],bvn_search:[['inputBvn','BVN','text','required']],bvn_by_phone:[['inputPhoneLookup','Registered phone number','tel','required']],bvn_modification:[['inputBvn','BVN','text','required']],mod_bvn_name:[['inputBvn','BVN','text','required'],['modCorrectName','Correct full name (how it should be)','text','required']],mod_bvn_dob:[['inputBvn','BVN','text','required'],['modCorrectDob','Correct date of birth','date','required']],mod_bvn_phone:[['inputBvn','BVN','text','required'],['modCorrectPhone','New phone number','tel','required']],cac_business_name:[['inputCacName1','Proposed business name 1','text','required'],['inputCacName2','Proposed business name 2','text','required'],['cacOwnerName','Proprietor / proposer full name','text','required'],['cacOwnerNin','Proprietor NIN','text','required'],['cacPhone','Contact phone number','tel','required'],['cacNature','Nature of business','text','required']],cac_company_ltd:[['inputCacName1','Proposed company name 1','text','required'],['inputCacName2','Proposed company name 2','text','required'],['cacOwnerName','Director full name','text','required'],['cacOwnerNin','Director NIN','text','required'],['cacPhone','Contact phone number','tel','required'],['cacNature','Object of business','text','required']],cac_organization_registration:[['inputCacName1','Proposed organization name 1','text','required'],['inputCacName2','Proposed organization name 2','text','required'],['cacOwnerName','Chairperson / trustee full name','text','required'],['cacOwnerNin','Trustee NIN','text','required'],['cacPhone','Contact phone number','tel','required'],['cacAddress','Registered address','text','required']]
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
        const requestNote=isBranchVisit?'This is a branch visit request only. It does not debit your wallet. Our team will confirm the visit details and payment before processing.':isCac?'Your passport photograph and signature are uploaded securely with this request. Submitting does not debit your wallet; our team reviews the filing and contacts you about payment and processing.':'Your request will be reviewed by our team. Submitting does not debit your wallet or return an instant verification result.';
        const submitLabel=isBranchVisit?'Request branch visit':'Submit for review';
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
        if(error){state.textContent='Could not load verification history. Refresh to retry.';return;}if(!data?.length){state.textContent='No verification requests yet.';return;}state.remove();list.innerHTML=data.map(v=>{let pdfPath='',slipNum='',slipKind='';try{const ex=JSON.parse(v.extra_details||'{}');pdfPath=String(ex.pdf_path||'');const ud=ex.user_data||{};slipNum=String(ud.nin||ud.bvn||v.lookup_value||'');const nm=String(ex.slip_type||'');slipKind=nm.toLowerCase().replace(/^(nin|bvn)\s+/,'')||'slip';}catch(e){}const fileName=(slipNum.replace(/[^\dA-Za-z]/g,'')+'_'+slipKind.replace(/[^\da-z]/g,'')+'.pdf')||'slip.pdf';const download=pdfPath?`<button class="v-btn v-btn-copy slip-download" type="button" data-slip-path="${esc(pdfPath)}"><i class="fa-solid fa-download" aria-hidden="true"></i> Slip</button>`:'';return `<article class="order-item" data-slip-file="${esc(fileName)}"><div><b>${esc(v.service_name)}</b><small class="tx-date">${esc(v.request_code||'—')} · ${date(v.created_at)} · ${esc(v.lookup_value||'')}</small></div><strong>${money(v.amount)}</strong><span class="order-status ${esc(v.status)}">${esc(v.status)}</span>${download}${v.status==='approved'&&v.result_text?`<pre class="verify-result">${esc(v.result_text)}</pre>`:''}</article>`;}).join('');
        list.onclick=event=>{const btn=event.target.closest('[data-slip-path]');if(!btn||btn.disabled)return;event.preventDefault();btn.disabled=true;sb.storage.from('slips').createSignedUrl(btn.dataset.slipPath,300).then(({data:signed,error:signError})=>{btn.disabled=false;if(signError||!signed?.signedUrl){alert('Could not create the slip download link. Refresh and try again.');return;}const item=btn.closest('[data-slip-file]');const a=document.createElement('a');a.href=signed.signedUrl;a.download=item?item.dataset.slipFile:'slip.pdf';document.body.appendChild(a);a.click();a.remove();});};
    }
    async function loadPinOrders(user){
        const state=document.getElementById('ordersState'),list=document.getElementById('ordersList');const {data,error}=await sb.from('pin_orders').select('order_code,product_name,quantity,amount,status,delivered_codes,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50);
        if(error){state.textContent='Could not load exam PIN orders. Refresh to retry.';return;}if(!data?.length){state.textContent='No PIN orders yet. Use Browse exam PINs to see available products.';return;}state.remove();list.innerHTML=data.map(o=>`<article class="order-item"><div><b>${esc(o.product_name||'Exam PIN')} × ${esc(o.quantity)}</b><small class="tx-date">${esc(o.order_code||'—')} · ${date(o.created_at)}</small></div><strong>${money(o.amount)}</strong><span class="order-status ${esc(o.status)}">${esc(o.status)}</span>${o.status==='approved'&&o.delivered_codes?`<pre class="verify-result">${esc(o.delivered_codes)}</pre>`:''}</article>`).join('');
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
