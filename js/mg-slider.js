(async function () {
  const root = document.getElementById('mg-slides');
  if (!root || typeof sb === 'undefined') return;

  const WHATSAPP = 'https://wa.me/2349067997551';

  const style = document.createElement('style');
  style.textContent = `
    #mg-slides{--opp-ink:#17233a;--opp-muted:#667085;--opp-line:#e3e9f2;--opp-blue:#245baa;max-width:1180px;margin:0 auto;text-align:left}
    #mg-slides .opp-feature{position:relative;display:grid;grid-template-columns:1.1fr .9fr;min-height:300px;margin:0 0 28px;overflow:hidden;border-radius:22px;background:#12234a;color:#fff;box-shadow:0 18px 44px rgba(17,35,74,.18)}
    #mg-slides .opp-feature-image{position:relative;min-height:300px;background:#e9eef8;overflow:hidden}
    #mg-slides .opp-feature-image img{width:100%;height:100%;min-height:300px;display:block;object-fit:cover}
    #mg-slides .opp-feature-image.no-img{background:linear-gradient(135deg,#1a3565,#245baa)}
    #mg-slides .opp-feature-image.no-img:after{content:'Opportunity';position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.75);font-size:14px;letter-spacing:.16em;text-transform:uppercase;font-weight:800}
    #mg-slides .opp-feature-copy{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:32px;gap:13px}
    #mg-slides .opp-feature-copy h3{font-size:clamp(22px,3vw,32px);line-height:1.2;margin:0;color:#fff}
    #mg-slides .opp-feature-copy p{margin:0;color:rgba(255,255,255,.78);line-height:1.65}
    #mg-slides .opp-kicker{font-size:12px;letter-spacing:.09em;text-transform:uppercase;font-weight:800;color:#75e6d2}
    #mg-slides .opp-feature-meta{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:2px}
    #mg-slides .opp-feature .opp-status{color:#fff}
    #mg-slides .opp-feature .opp-status.open:before{background:#5ee6b0}
    #mg-slides .opp-feature .opp-status.soon:before{background:#f8c45a}
    #mg-slides .opp-feature .opp-status.closed:before{background:#ff8a80}
    #mg-slides .opp-feature .opp-status.review:before{background:#cbd5e1}
    #mg-slides .opp-feature-deadline{display:inline-flex;align-items:center;gap:6px;color:rgba(255,255,255,.78);font-size:12px}
    #mg-slides .opp-feature-actions{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin-top:3px}
    #mg-slides .opp-feature-source,#mg-slides .opp-feature-checked{color:rgba(255,255,255,.78);font-size:12px;text-decoration:underline}
    #mg-slides .opp-feature-checked{text-decoration:none;color:rgba(117,230,210,.92)}
    #mg-slides .opp-link{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 17px;border-radius:11px;background:#fff;color:#173462;text-decoration:none;font-weight:750;border:0;cursor:pointer;font-family:inherit;font-size:14px}
    #mg-slides .opp-feature .opp-link{background:#61e2cf;color:#10273a}
    #mg-slides .opp-help{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:39px;padding:0 13px;border:1px solid #cfe0f5;border-radius:10px;background:#fff;color:#245baa;text-decoration:none;font-size:12.5px;font-weight:750;white-space:nowrap}
    #mg-slides .opp-help.light{border-color:rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff}
    #mg-slides .opp-nav{position:absolute;right:20px;top:18px;display:flex;align-items:center;gap:8px}
    #mg-slides .opp-nav button{width:34px;height:34px;border:1px solid rgba(255,255,255,.32);border-radius:50%;background:rgba(5,15,35,.28);color:#fff;font-size:18px;cursor:pointer;line-height:1}
    #mg-slides .opp-nav span{font-size:12px;color:#fff;padding:0 4px}
    #mg-slides .opp-toolbar{display:block;margin:0 0 16px}
    #mg-slides .opp-toolbar-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:12px}
    #mg-slides .opp-toolbar-head strong{color:var(--opp-ink);font-size:16px;display:block}
    #mg-slides .opp-updated{display:block;color:var(--opp-muted);font-size:12px;margin-top:3px}
    #mg-slides .opp-search-wrap{position:relative;flex:0 1 330px;min-width:220px}
    #mg-slides .opp-search-wrap i{position:absolute;left:13px;top:50%;transform:translateY(-50%);color:#8a97ab;font-size:13px;pointer-events:none}
    #mg-slides .opp-search{width:100%;min-height:42px;padding:0 13px 0 36px;border:1px solid var(--opp-line);border-radius:11px;background:#fff;color:var(--opp-ink);font:inherit;font-size:14px}
    #mg-slides .opp-search:focus{outline:none;border-color:var(--opp-blue);box-shadow:0 0 0 3px rgba(36,91,170,.12)}
    #mg-slides .opp-toolbar-controls{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    #mg-slides .opp-filters{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;scrollbar-width:thin}
    #mg-slides .opp-filter{flex:0 0 auto;border:1px solid var(--opp-line);border-radius:999px;padding:8px 13px;background:#fff;color:#536176;font:inherit;font-size:13px;font-weight:650;cursor:pointer;white-space:nowrap}
    #mg-slides .opp-filter span{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;margin-left:4px;padding:0 5px;border-radius:999px;background:#eef3fa;color:#5c6b80;font-size:11px}
    #mg-slides .opp-filter.active{border-color:var(--opp-blue);background:var(--opp-blue);color:#fff}
    #mg-slides .opp-filter.active span{background:rgba(255,255,255,.2);color:#fff}
    #mg-slides .opp-selects{display:flex;gap:8px;flex-wrap:wrap}
    #mg-slides .opp-select{min-height:38px;padding:0 11px;border:1px solid var(--opp-line);border-radius:10px;background:#fff;color:#536176;font:inherit;font-size:13px;font-weight:650;cursor:pointer}
    #mg-slides .opp-trust{display:flex;align-items:flex-start;gap:9px;margin:0 0 13px;padding:11px 14px;border:1px solid #d9e7ff;border-radius:11px;background:#f4f8ff;color:#34537f;font-size:12.5px;line-height:1.5}
    #mg-slides .opp-trust i{margin-top:2px;color:#245baa}
    #mg-slides .opp-result-count{color:var(--opp-muted);font-size:12px;margin:0 0 10px}
    #mg-slides .opp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:17px}
    #mg-slides .opp-grid.single{max-width:520px;margin:0 auto}
    #mg-slides .opp-card{display:flex;flex-direction:column;min-width:0;overflow:hidden;border:1px solid var(--opp-line);border-radius:17px;background:#fff;box-shadow:0 7px 22px rgba(22,39,71,.06);transition:transform .2s ease,box-shadow .2s ease}
    #mg-slides .opp-card:hover{transform:translateY(-3px);box-shadow:0 14px 28px rgba(22,39,71,.11)}
    #mg-slides .opp-card-media{position:relative;aspect-ratio:16/9;overflow:hidden;background:#edf2fa}
    #mg-slides .opp-card-media img{width:100%;height:100%;display:block;object-fit:cover}
    #mg-slides .opp-card-media.no-img{background:linear-gradient(135deg,#dfe9fb,#c9d8f5)}
    #mg-slides .opp-card-media.no-img:after{content:'Opportunity';position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#47658f;font-size:12px;letter-spacing:.14em;text-transform:uppercase;font-weight:800}
    #mg-slides .opp-category{position:absolute;left:12px;top:12px;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.94);color:#234d88;font-size:11px;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,.08)}
    #mg-slides .opp-urgent{position:absolute;right:12px;top:12px;padding:6px 10px;border-radius:999px;background:#b42318;color:#fff;font-size:11px;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,.12)}
    #mg-slides .opp-card-body{display:flex;flex:1;flex-direction:column;padding:17px}
    #mg-slides .opp-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:11px;color:var(--opp-muted);font-size:12px}
    #mg-slides .opp-status{display:inline-flex;align-items:center;gap:6px;font-weight:750;white-space:nowrap}
    #mg-slides .opp-status:before{content:'';width:7px;height:7px;border-radius:50%;background:#94a3b8}
    #mg-slides .opp-status.open{color:#16824b}#mg-slides .opp-status.open:before{background:#20a45d}
    #mg-slides .opp-status.soon{color:#a76805}#mg-slides .opp-status.soon:before{background:#e6a32b}
    #mg-slides .opp-status.closed{color:#b42318}#mg-slides .opp-status.closed:before{background:#d92d20}
    #mg-slides .opp-status.review{color:#64748b}
    #mg-slides .opp-card h3{margin:0 0 9px;color:var(--opp-ink);font-size:18px;line-height:1.35}
    #mg-slides .opp-org{margin:0 0 7px;color:#34537f;font-size:12px;font-weight:750}
    #mg-slides .opp-summary{margin:0;color:#596579;font-size:14px;line-height:1.6}
    #mg-slides .opp-eligibility{margin:14px 0 0;padding:12px;border-radius:11px;background:#f5f7fb;color:#586477;font-size:13px;line-height:1.5}
    #mg-slides .opp-eligibility b{display:block;margin-bottom:3px;color:#27364d;font-size:12px}
    #mg-slides .opp-deadline-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:13px}
    #mg-slides .opp-deadline{display:inline-flex;align-items:center;gap:6px;color:#667085;font-size:12px}
    #mg-slides .opp-countdown{display:inline-flex;align-items:center;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap}
    #mg-slides .opp-countdown.open{background:#e9f8f0;color:#16824b}
    #mg-slides .opp-countdown.soon{background:#fff4df;color:#a76805}
    #mg-slides .opp-countdown.urgent{background:#fdecea;color:#b42318}
    #mg-slides .opp-countdown.closed{background:#f1f3f6;color:#64748b}
    #mg-slides .opp-facts{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px}
    #mg-slides .opp-verified,#mg-slides .opp-free,#mg-slides .opp-location,#mg-slides .opp-fee{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700}
    #mg-slides .opp-verified{color:#16824b}
    #mg-slides .opp-verified.muted{color:#64748b}
    #mg-slides .opp-free{color:#34537f}
    #mg-slides .opp-location{color:#536176}
    #mg-slides .opp-fee{color:#34537f}
    #mg-slides .opp-card-actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:auto;padding-top:17px}
    #mg-slides .opp-card-actions .opp-link{min-height:39px;background:var(--opp-blue);color:#fff;font-size:13px}
    #mg-slides .opp-card-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px;padding-top:11px;border-top:1px solid #edf1f7}
    #mg-slides .opp-source,#mg-slides .opp-share,#mg-slides .opp-checked{display:inline-flex;align-items:center;gap:5px;color:#68768a;font-size:11.5px;text-decoration:none}
    #mg-slides .opp-source:hover,#mg-slides .opp-share:hover{color:var(--opp-blue);text-decoration:underline}
    #mg-slides .opp-source.muted{color:#98a2b3;text-decoration:none}
    #mg-slides .opp-checked{color:#16824b}
    #mg-slides .opp-empty{padding:30px;border:1px dashed #cbd5e1;border-radius:16px;background:#fff;text-align:center;color:var(--opp-muted)}
    #mg-slides .opp-empty strong{display:block;color:var(--opp-ink);margin-bottom:5px}
    #mg-slides .opp-empty p{margin:0 0 14px}
    #mg-slides .opp-clear{min-height:38px;padding:0 14px;border:1px solid var(--opp-line);border-radius:10px;background:#fff;color:var(--opp-blue);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
    #mg-slides .opp-help-banner{display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-top:24px;padding:20px 22px;border-radius:16px;background:linear-gradient(120deg,#12234a,#1c3d70);color:#fff}
    #mg-slides .opp-help-banner strong{display:block;font-size:16px;margin-bottom:4px}
    #mg-slides .opp-help-banner p{margin:0;color:rgba(255,255,255,.76);font-size:13px;line-height:1.5}
    #mg-slides .opp-help-banner .opp-link{background:#61e2cf;color:#10273a;white-space:nowrap}
    #mg-slides .opp-loading{text-align:center;color:var(--opp-muted);padding:36px 12px}
    @media(max-width:900px){
      #mg-slides .opp-feature{grid-template-columns:1fr}
      #mg-slides .opp-feature-image{min-height:220px;max-height:280px}
      #mg-slides .opp-feature-image img{min-height:220px;max-height:280px}
    }
    @media(max-width:640px){
      #mg-slides .opp-feature{min-height:0;margin-bottom:22px;border-radius:17px}
      #mg-slides .opp-feature-image{min-height:190px;max-height:none;aspect-ratio:16/9}
      #mg-slides .opp-feature-image img{min-height:0;max-height:none;height:100%}
      #mg-slides .opp-feature-copy{padding:20px 18px 22px;gap:10px}
      #mg-slides .opp-feature-copy h3{font-size:clamp(20px,6vw,26px);line-height:1.25}
      #mg-slides .opp-feature-copy p{display:-webkit-box;overflow:hidden;font-size:13.5px;line-height:1.55;-webkit-box-orient:vertical;-webkit-line-clamp:3}
      #mg-slides .opp-kicker{font-size:10.5px;line-height:1.4;letter-spacing:.07em}
      #mg-slides .opp-feature-meta{gap:7px 10px;margin-top:0}
      #mg-slides .opp-feature-deadline{font-size:11.5px}
      #mg-slides .opp-feature-actions{display:flex;gap:9px;width:100%;margin-top:5px}
      #mg-slides .opp-feature-actions .opp-link{flex:1 1 100%;width:100%;min-height:44px}
      #mg-slides .opp-feature-actions .opp-help{min-height:38px}
      #mg-slides .opp-feature-source,#mg-slides .opp-feature-checked{font-size:11.5px}
      #mg-slides .opp-nav{right:10px!important;top:10px!important;gap:6px;padding:4px;border-radius:999px;background:rgba(5,15,35,.38);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
      #mg-slides .opp-nav button{width:30px;height:30px;font-size:16px;background:rgba(5,15,35,.35)}
      #mg-slides .opp-nav span{font-size:11px;padding:0 2px}
      #mg-slides .opp-toolbar{margin-bottom:14px}
      #mg-slides .opp-toolbar-head{display:grid;grid-template-columns:1fr;align-items:stretch;gap:10px;margin-bottom:12px}
      #mg-slides .opp-toolbar-head strong{font-size:15px}
      #mg-slides .opp-updated{font-size:11.5px}
      #mg-slides .opp-search-wrap{width:100%;max-width:none;min-width:0;margin-top:0}
      #mg-slides .opp-search{min-height:44px}
      #mg-slides .opp-toolbar-controls{display:grid;grid-template-columns:1fr;gap:9px}
      #mg-slides .opp-filters{gap:7px;margin:0 -14px;padding:2px 14px 8px;scroll-snap-type:x proximity}
      #mg-slides .opp-filter{padding:8px 12px;font-size:12.5px;scroll-snap-align:start}
      #mg-slides .opp-selects{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:0}
      #mg-slides .opp-select{width:100%;min-width:0;min-height:42px;padding:0 9px;font-size:12.5px}
      #mg-slides .opp-result-count{margin:2px 0 9px;font-size:11.5px}
      #mg-slides .opp-grid{grid-template-columns:1fr;gap:14px}
      #mg-slides .opp-grid.single{max-width:none}
      #mg-slides .opp-card{border-radius:15px}
      #mg-slides .opp-category,#mg-slides .opp-urgent{top:10px;padding:5px 9px;font-size:10.5px}
      #mg-slides .opp-category{left:10px}
      #mg-slides .opp-urgent{right:10px}
      #mg-slides .opp-card-body{padding:15px 16px 16px}
      #mg-slides .opp-meta{margin-bottom:9px;font-size:11.5px}
      #mg-slides .opp-card h3{margin-bottom:8px;font-size:17px;line-height:1.35}
      #mg-slides .opp-org{margin-bottom:6px;font-size:11.5px}
      #mg-slides .opp-summary{font-size:13.5px;line-height:1.55}
      #mg-slides .opp-eligibility{margin-top:12px;padding:11px 12px;font-size:12.5px;line-height:1.5}
      #mg-slides .opp-deadline-row{gap:8px;margin-top:12px}
      #mg-slides .opp-deadline{font-size:11.5px}
      #mg-slides .opp-countdown{padding:4px 7px;font-size:10.5px}
      #mg-slides .opp-facts{gap:7px 10px;margin-top:10px}
      #mg-slides .opp-verified,#mg-slides .opp-free,#mg-slides .opp-location,#mg-slides .opp-fee{font-size:11px}
      #mg-slides .opp-card-actions{display:flex;justify-content:stretch;gap:8px;padding-top:15px}
      #mg-slides .opp-card-actions .opp-link{flex:1 1 auto;min-height:42px;font-size:12.5px}
      #mg-slides .opp-card-actions .opp-help{flex:0 0 auto;min-height:42px;padding:0 11px;font-size:12px}
      #mg-slides .opp-card-foot{display:grid;grid-template-columns:1fr 1fr;justify-items:start;gap:8px 10px;margin-top:11px;padding-top:10px}
      #mg-slides .opp-source,#mg-slides .opp-share,#mg-slides .opp-checked{font-size:11px;line-height:1.35}
      #mg-slides .opp-help-banner{display:block;margin-top:20px;padding:18px 18px 20px;border-radius:14px}
      #mg-slides .opp-help-banner strong{font-size:15px}
      #mg-slides .opp-help-banner p{font-size:12.5px}
      #mg-slides .opp-help-banner .opp-link{width:100%;min-height:44px;margin-top:12px}
    }
    @media(max-width:380px){
      #mg-slides .opp-selects{grid-template-columns:1fr}
      #mg-slides .opp-card-actions{display:grid;grid-template-columns:1fr}
      #mg-slides .opp-card-actions .opp-help{width:100%}
    }
    @media(prefers-reduced-motion:reduce){#mg-slides .opp-card{transition:none}}
  `;
  document.head.appendChild(style);
  root.innerHTML = '<p class="opp-loading">Loading opportunities...</p>';

  try {
    const { data: items, error } = await sb.from('slides').select('*').order('created_at', { ascending: false });
    if (error) throw error;

    // Public RLS already hides unapproved/archived rows. This client-side
    // filter keeps older deployments safe until the phase20 SQL is applied.
    const opportunities = (items || [])
      .filter(item => (!item.review_status || item.review_status === 'approved') && !item.archived_at)
      .map(item => ({ ...item, _state: getState(item) }));
    const featured = opportunities.filter(item => isFeatured(item) && ['open', 'soon'].includes(item._state.key));
    const categories = [...new Set(opportunities.map(item => displayCategory(item)).filter(category => category && category !== 'All'))];
    const categoryCounts = categories.reduce((counts, category) => {
      counts[category] = opportunities.filter(item => displayCategory(item) === category).length;
      return counts;
    }, {});
    const latestDate = opportunities.reduce((latest, item) => {
      const time = dateValue(item.updated_at || item.created_at);
      return Number.isFinite(time) && time > latest ? time : latest;
    }, 0);

    let activeCategory = 'All';
    let activeStatus = 'all';
    let searchQuery = '';
    let sortBy = 'closing';
    let featureIndex = 0;

    root.addEventListener('click', event => {
      const prev = event.target.closest('[data-feature-prev]');
      const next = event.target.closest('[data-feature-next]');
      const category = event.target.closest('[data-category]');
      const clear = event.target.closest('[data-clear-filters]');

      if (prev) {
        featureIndex = (featureIndex - 1 + featured.length) % featured.length;
        renderFeature();
        return;
      }
      if (next) {
        featureIndex = (featureIndex + 1) % featured.length;
        renderFeature();
        return;
      }
      if (category) {
        activeCategory = category.dataset.category;
        root.querySelectorAll('[data-category]').forEach(button => {
          button.classList.toggle('active', button.dataset.category === activeCategory);
          button.setAttribute('aria-pressed', String(button.dataset.category === activeCategory));
        });
        updateResults();
        return;
      }
      if (clear) {
        activeCategory = 'All';
        activeStatus = 'all';
        searchQuery = '';
        sortBy = 'closing';
        render();
      }
    });

    root.addEventListener('change', event => {
      if (event.target.matches('[data-status-filter]')) {
        activeStatus = event.target.value;
        updateResults();
      }
      if (event.target.matches('[data-sort]')) {
        sortBy = event.target.value;
        updateResults();
      }
    });

    root.addEventListener('input', event => {
      if (event.target.matches('.opp-search')) {
        searchQuery = event.target.value.trim();
        updateResults();
      }
    });

    function getFiltered() {
      const query = searchQuery.toLowerCase();
      const shown = opportunities.filter(item => {
        const category = displayCategory(item);
        const haystack = [item.title, item.organization, item.summary, item.eligibility, category, item.location, item.fee, item.how_to_apply].join(' ').toLowerCase();
        return (activeCategory === 'All' || category === activeCategory) &&
          (activeStatus === 'all' || item._state.key === activeStatus) &&
          (!query || haystack.includes(query));
      });
      return shown.sort((a, b) => {
        if (sortBy === 'newest') return dateValue(b.created_at) - dateValue(a.created_at);
        if (sortBy === 'deadline') return (a._state.days ?? 99999) - (b._state.days ?? 99999);
        const rank = { soon: 0, open: 1, review: 2, closed: 3 };
        return (rank[a._state.key] - rank[b._state.key]) || ((a._state.days ?? 99999) - (b._state.days ?? 99999));
      });
    }

    function render() {
      const shown = getFiltered();
      root.innerHTML = `<div id="opp-feature-wrap">${renderFeatured()}</div>
        <div class="opp-toolbar">
          <div class="opp-toolbar-head">
            <div><strong>Browse opportunities</strong><span class="opp-updated">${opportunities.length} listing${opportunities.length === 1 ? '' : 's'}${latestDate ? ` &middot; Updated ${escapeHtml(formatDate(latestDate))}` : ''}</span></div>
            <div class="opp-search-wrap"><i class="fa-solid fa-magnifying-glass"></i><input class="opp-search" type="search" value="${escapeAttr(searchQuery)}" placeholder="Search scholarships, jobs, training..." aria-label="Search opportunities"></div>
          </div>
          <div class="opp-toolbar-controls">
            <div class="opp-filters" role="group" aria-label="Filter opportunities by category">${renderFilters()}</div>
            <div class="opp-selects">
              <select class="opp-select" data-status-filter aria-label="Filter opportunities by status">
                <option value="all"${activeStatus === 'all' ? ' selected' : ''}>All statuses</option>
                <option value="open"${activeStatus === 'open' ? ' selected' : ''}>Open</option>
                <option value="soon"${activeStatus === 'soon' ? ' selected' : ''}>Closing soon</option>
                <option value="closed"${activeStatus === 'closed' ? ' selected' : ''}>Closed</option>
                <option value="review"${activeStatus === 'review' ? ' selected' : ''}>Check status</option>
              </select>
              <select class="opp-select" data-sort aria-label="Sort opportunities">
                <option value="closing"${sortBy === 'closing' ? ' selected' : ''}>Closing soon first</option>
                <option value="newest"${sortBy === 'newest' ? ' selected' : ''}>Newest first</option>
                <option value="deadline"${sortBy === 'deadline' ? ' selected' : ''}>Deadline</option>
              </select>
            </div>
          </div>
        </div>
        <p class="opp-result-count" id="opp-result-count" aria-live="polite">${resultText(shown.length)}</p>
        <div id="opp-results">${renderCards(shown)}</div>
        ${renderHelpBanner()}`;
    }

    function updateResults() {
      const shown = getFiltered();
      const results = document.getElementById('opp-results');
      const count = document.getElementById('opp-result-count');
      if (results) results.innerHTML = renderCards(shown);
      if (count) count.textContent = resultText(shown.length);
    }

    function renderFeature() {
      const wrap = document.getElementById('opp-feature-wrap');
      if (!wrap) return;
      wrap.innerHTML = renderFeatured();
    }

    function renderFilters() {
      const filters = ['All', ...categories];
      return filters.map(category => {
        const count = category === 'All' ? opportunities.length : (categoryCounts[category] || 0);
        return `<button type="button" class="opp-filter${category === activeCategory ? ' active' : ''}" data-category="${escapeAttr(category)}" aria-pressed="${category === activeCategory}">${escapeHtml(category)}<span>${count}</span></button>`;
      }).join('');
    }

    function renderFeatured() {
      if (!featured.length) return '';
      const item = featured[featureIndex % featured.length];
      const status = item._state;
      const deadline = deadlineText(item);
      const countdown = countdownInfo(item);
      const href = safeUrl(item.link);
      const source = safeUrl(item.source_url);
      const imageUrl = safeUrl(item.image_url);
      const summary = item.summary || 'View the official announcement for eligibility, requirements and application instructions.';
      const image = imageUrl
        ? `<img src="${escapeAttr(imageUrl)}" alt="${escapeAttr(item.title || 'Featured opportunity')}" loading="lazy" onerror="this.style.display='none';this.parentElement.classList.add('no-img')">`
        : '';
      return `<section class="opp-feature" aria-label="Featured opportunity">
        <div class="opp-feature-image${imageUrl ? '' : ' no-img'}">${image}</div>
        <div class="opp-feature-copy">
          <span class="opp-kicker">Featured &middot; ${escapeHtml(displayCategory(item))}${item.organization ? ` &middot; ${escapeHtml(item.organization)}` : ''}</span>
          <h3>${escapeHtml(item.title || 'Current opportunity')}</h3>
          <p>${escapeHtml(summary)}</p>
          <div class="opp-feature-meta">
            <span class="opp-status ${status.className}">${escapeHtml(status.label)}</span>
            <span class="opp-feature-deadline"><i class="fa-regular fa-clock"></i> ${escapeHtml(deadline)}</span>
            ${item.location ? `<span class="opp-feature-deadline"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(item.location)}</span>` : ''}
            ${item.fee ? `<span class="opp-feature-deadline"><i class="fa-solid fa-tag"></i> ${escapeHtml(item.fee)}</span>` : ''}
            ${countdown ? `<span class="opp-countdown ${countdown.className}">${escapeHtml(countdown.text)}</span>` : ''}
          </div>
          <div class="opp-feature-actions">
            ${href ? `<a class="opp-link" href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">View application <span aria-hidden="true">&rarr;</span></a>` : '<a class="opp-link" href="contact.html">Ask us about this</a>'}
            <a class="opp-help light" href="${escapeAttr(whatsappHelp(item))}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Need help?</a>
            ${source ? `<a class="opp-feature-source" href="${escapeAttr(source)}" target="_blank" rel="noopener noreferrer">Official source</a>` : ''}
            ${item.last_verified_at ? `<span class="opp-feature-checked">Checked ${escapeHtml(formatDate(item.last_verified_at))}</span>` : ''}
          </div>
        </div>
        ${featured.length > 1 ? `<div class="opp-nav"><button type="button" data-feature-prev aria-label="Previous featured opportunity">&larr;</button><span>${featureIndex + 1} / ${featured.length}</span><button type="button" data-feature-next aria-label="Next featured opportunity">&rarr;</button></div>` : ''}
      </section>`;
    }

    function renderCards(shown) {
      if (!shown.length) {
        return `<div class="opp-empty"><strong>No opportunities match your search.</strong><p>Try another keyword or clear the filters.</p><button type="button" class="opp-clear" data-clear-filters>Clear filters</button></div>`;
      }
      const gridClass = shown.length === 1 ? 'opp-grid single' : 'opp-grid';
      return `<div class="${gridClass}">${shown.map(item => {
        const status = item._state;
        const href = safeUrl(item.link);
        const source = safeUrl(item.source_url);
        const imageUrl = safeUrl(item.image_url);
        const deadline = deadlineText(item);
        const countdown = countdownInfo(item);
        const summary = item.summary || 'View the official announcement for eligibility, requirements and application instructions.';
        const image = imageUrl
          ? `<img src="${escapeAttr(imageUrl)}" alt="${escapeAttr(item.title || 'Opportunity flyer')}" loading="lazy" onerror="this.style.display='none';this.parentElement.classList.add('no-img')">`
          : '';
        return `<article class="opp-card">
          <div class="opp-card-media${imageUrl ? '' : ' no-img'}">${image}<span class="opp-category">${escapeHtml(displayCategory(item))}</span>${status.key === 'soon' ? '<span class="opp-urgent">Closing soon</span>' : ''}</div>
          <div class="opp-card-body">
            <div class="opp-meta"><span class="opp-status ${status.className}">${escapeHtml(status.label)}</span><span>${item.created_at ? `Posted ${escapeHtml(formatDate(item.created_at))}` : ''}</span></div>
            <h3>${escapeHtml(item.title || 'Opportunity')}</h3>
            ${item.organization ? `<p class="opp-org">${escapeHtml(item.organization)}</p>` : ''}
            <p class="opp-summary">${escapeHtml(summary)}</p>
            ${item.eligibility ? `<div class="opp-eligibility"><b>Who can apply</b>${escapeHtml(item.eligibility)}</div>` : ''}
            ${item.how_to_apply ? `<div class="opp-eligibility"><b>How to apply</b>${escapeHtml(item.how_to_apply)}</div>` : ''}
            <div class="opp-deadline-row"><span class="opp-deadline"><i class="fa-regular fa-clock"></i> ${escapeHtml(deadline)}</span>${countdown ? `<span class="opp-countdown ${countdown.className}">${escapeHtml(countdown.text)}</span>` : ''}</div>
            <div class="opp-facts">
              ${source ? '<span class="opp-verified"><i class="fa-solid fa-circle-check"></i> Official source</span>' : '<span class="opp-verified muted"><i class="fa-solid fa-circle-info"></i> Verify source</span>'}
              ${item.location ? `<span class="opp-location"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(item.location)}</span>` : ''}
              ${item.fee ? `<span class="opp-fee"><i class="fa-solid fa-tag"></i> ${escapeHtml(item.fee)}</span>` : ''}
            </div>
            <div class="opp-card-actions">
              ${href ? `<a class="opp-link" href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${status.key === 'closed' ? 'View details' : 'Apply / details'} <span aria-hidden="true">&rarr;</span></a>` : '<a class="opp-link" href="contact.html">Ask us</a>'}
              <a class="opp-help" href="${escapeAttr(whatsappHelp(item))}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Need help?</a>
            </div>
            <div class="opp-card-foot">
              ${item.last_verified_at ? `<span class="opp-checked"><i class="fa-solid fa-clock-rotate-left"></i> Checked ${escapeHtml(formatDate(item.last_verified_at))}</span>` : ''}
              ${source ? `<a class="opp-source" href="${escapeAttr(source)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-up-right-from-square"></i> Official source</a>` : '<span class="opp-source muted">Source not posted</span>'}
              <a class="opp-share" href="${escapeAttr(whatsappShare(item))}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-share-nodes"></i> Share</a>
              <a class="opp-share" href="${escapeAttr(whatsappReport(item))}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-flag"></i> Report expired</a>
            </div>
          </div>
        </article>`;
      }).join('')}</div>`;
    }

    function renderHelpBanner() {
      const message = encodeURIComponent('Hello Mai Goro, I need help with an online application.');
      return `<div class="opp-help-banner"><div><strong>Need help with an application?</strong><p>We can help you check requirements, prepare your documents and complete online applications.</p></div><a class="opp-link" href="${WHATSAPP}?text=${message}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Chat on WhatsApp</a></div>`;
    }

    if (!opportunities.length) {
      const message = encodeURIComponent('Hello Mai Goro, please notify me when new opportunities are posted.');
      root.innerHTML = `<div class="opp-empty"><strong>New opportunities will be posted here.</strong><p>Check back soon, or ask us on WhatsApp to be notified.</p><a class="opp-link" href="${WHATSAPP}?text=${message}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Ask on WhatsApp</a></div>`;
      return;
    }

    render();
    if (featured.length > 1) {
      setInterval(() => {
        if (!document.hidden) {
          featureIndex = (featureIndex + 1) % featured.length;
          renderFeature();
        }
      }, 7000);
    }
  } catch (error) {
    root.innerHTML = '<div class="opp-empty"><strong>Opportunities are temporarily unavailable.</strong><p>Please refresh the page to try again.</p></div>';
  }

  function getState(item) {
    const manual = String(item.status || 'review').toLowerCase();
    const days = deadlineDays(item.deadline);
    if (manual === 'closed') return { key: 'closed', className: 'closed', label: 'Closed', days };
    if (days !== null && days < 0) return { key: 'closed', className: 'closed', label: 'Closed', days };
    if (manual === 'review') return { key: 'review', className: 'review', label: 'Check status', days };
    if (days !== null && days <= 7) return { key: 'soon', className: 'soon', label: 'Closing soon', days };
    return { key: 'open', className: 'open', label: 'Open', days };
  }

  function deadlineDays(value) {
    const raw = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
    const day = new Date(`${raw}T00:00:00`);
    if (Number.isNaN(day.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((day.getTime() - today.getTime()) / 86400000);
  }

  function countdownInfo(item) {
    const days = item._state.days;
    if (days === null) return null;
    if (days < 0) return { text: 'Closed', className: 'closed' };
    if (days === 0) return { text: 'Closes today', className: 'urgent' };
    if (days === 1) return { text: '1 day left', className: 'urgent' };
    if (days <= 7) return { text: `${days} days left`, className: 'soon' };
    return { text: `${days} days left`, className: 'open' };
  }

  function deadlineText(item) {
    return item.deadline ? `Deadline: ${formatDate(item.deadline)}` : 'Check official source for deadline';
  }

  function resultText(count) {
    return `${count} opportunit${count === 1 ? 'y' : 'ies'} found`;
  }

  function isFeatured(item) {
    return item.featured === true || item.featured === 'true' || item.featured === 1 || item.featured === '1';
  }

  function displayCategory(item) {
    const raw = String(item.category || '').trim();
    if (raw && raw !== 'Announcement') return raw;
    const title = String(item.title || '').toLowerCase();
    if (/scholarship|undergraduate|tuition/.test(title)) return 'Scholarship';
    if (/grant|funding/.test(title)) return 'Grant';
    if (/job|vacancy|recruit|trainee/.test(title)) return 'Job';
    if (/training|skills|workshop/.test(title)) return 'Training';
    if (/result|token|exam/.test(title)) return 'Announcement';
    return raw || 'Announcement';
  }

  function safeUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw, location.href);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function whatsappHelp(item) {
    const text = `Hello Mai Goro, I need help applying for: ${item.title || 'this opportunity'}`;
    return `${WHATSAPP}?text=${encodeURIComponent(text)}`;
  }

  function whatsappShare(item) {
    const link = safeUrl(item.link) || safeUrl(item.source_url) || location.href;
    const text = `${item.title || 'Opportunity'} - ${link}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function whatsappReport(item) {
    const link = safeUrl(item.link) || safeUrl(item.source_url) || location.href;
    const text = `Hello Mai Goro, this opportunity may be expired or wrong: ${item.title || 'Opportunity'} - ${link}`;
    return `${WHATSAPP}?text=${encodeURIComponent(text)}`;
  }

  function formatDate(value) {
    const raw = String(value || '');
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function dateValue(value) {
    const time = new Date(String(value || '')).getTime();
    return Number.isFinite(time) ? time : 0;
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }
})();
