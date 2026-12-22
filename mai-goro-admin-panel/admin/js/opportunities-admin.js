// MAI GORO — AI opportunity review + source management
// Loaded after the main admin script on index.html.
// Uses the shared Supabase client (sb), currentUser and ADMIN_OK from config.js
// and the inline admin script.

(function () {
  let started = false;

  function aiEscape(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[character]));
  }

  function aiSafeUrl(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function aiDate(value) {
    if (!value) return '';
    const raw = String(value);
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
  }

  function aiReviewer() {
    return (typeof currentUser !== 'undefined' && currentUser)
      ? (currentUser.email || currentUser.username || 'admin')
      : 'admin';
  }

  function aiShowMsg(el, text, ok) {
    if (!el) return;
    el.textContent = text;
    el.className = 'msg ' + (ok ? 'ok' : 'bad');
    window.setTimeout(() => { el.className = 'msg'; }, 6000);
  }

  function aiSetBtnLoading(btn, loading, label) {
    if (!btn) return;
    btn.disabled = loading;
    btn.innerHTML = loading ? '<span class="spinner"></span>Working…' : aiEscape(label);
  }

  function schemaHint(message) {
    return /column .* does not exist|relation .* does not exist|schema cache|could not find the table/i.test(String(message || ''))
      ? 'Run sql/phase20-ai-opportunities.sql in Supabase SQL Editor first.'
      : String(message || 'Unknown error');
  }

  function socialResultText(social) {
    const results = Array.isArray(social?.results) ? social.results : [];
    if (!results.length) {
      const reason = social?.reason;
      if (reason === 'not-configured') return 'Social posting skipped: no Facebook Page or Telegram destination is configured yet.';
      if (reason === 'not-approved') return 'Social posting skipped: this opportunity is not approved.';
      if (reason === 'closed') return 'Social posting skipped: this opportunity is closed.';
      if (reason === 'expired') return 'Social posting skipped: the deadline has passed.';
      if (reason === 'archived') return 'Social posting skipped: this opportunity is archived.';
      if (reason === 'missing-link') return 'Social posting skipped: this opportunity has no application link.';
      if (reason === 'not-found') return 'Social posting skipped: the opportunity was not found.';
      if (reason === 'run-limit') return 'Some automatic social posts were skipped to finish the AI run in time. Use "Post to Facebook / Telegram" on the approved item to send it.';
      if (social?.status === 'failed' && social?.error) return 'Social posting failed: ' + social.error;
      return 'Social posting skipped.';
    }
    return results.map((result) => {
      const label = result.label || (result.platform === 'facebook_page'
        ? 'Facebook Page'
        : result.platform === 'telegram_channel'
          ? 'Telegram channel'
          : result.platform === 'telegram_group'
            ? 'Telegram group'
            : (result.platform || 'Social'));
      if (result.status === 'posted') return label + ': posted';
      if (result.status === 'already-posted') return label + ': already posted';
      return label + ': failed' + (result.error ? ' (' + result.error + ')' : '');
    }).join('; ');
  }

  function socialHasProblem(social) {
    return social?.status === 'failed' || social?.status === 'partial';
  }

  async function invokeSocialPost(id) {
    if (typeof sb === 'undefined') throw new Error('Supabase is not connected.');
    const { data: sessionData } = await sb.auth.getSession();
    const session = sessionData?.session;
    if (!session?.access_token) throw new Error('Sign in with a Supabase admin account to post.');
    const functionsUrl = `${sb.supabaseUrl || SUPABASE_URL}/functions/v1/opportunity-agent`;
    const response = await fetch(functionsUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ action: 'social_post', slide_id: id }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 404) throw new Error('The opportunity-agent function is not deployed yet. Deploy it from Supabase first.');
      throw new Error(payload.error || `HTTP ${response.status}`);
    }
    return payload.social || { status: 'skipped', results: [] };
  }

  async function postSocialForSlide(id) {
    if (!confirm('Post this approved opportunity to Facebook and Telegram now? Destinations that already received it will be skipped.')) return;
    try {
      const social = await invokeSocialPost(id);
      alert(socialResultText(social));
    } catch (error) {
      alert('Social posting failed: ' + error.message);
    }
  }

  async function approveOpportunity(id) {
    if (!confirm('Approve this opportunity? Make sure you checked the official source and the deadline. It will also be posted to Facebook and Telegram if configured.')) return;
    const now = new Date().toISOString();
    const { error } = await sb.from('slides').update({
      review_status: 'approved',
      reviewed_by: aiReviewer(),
      reviewed_at: now,
      last_verified_at: now,
    }).eq('id', id);
    if (error) { alert('Could not approve: ' + schemaHint(error.message)); return; }
    loadAiReview();
    if (typeof loadSlides === 'function') loadSlides();

    const msg = document.getElementById('aiReviewMsg');
    try {
      const social = await invokeSocialPost(id);
      aiShowMsg(msg, 'Approved. ' + socialResultText(social), !socialHasProblem(social));
    } catch (socialError) {
      aiShowMsg(msg, 'Approved, but social posting could not start: ' + socialError.message, false);
    }
  }

  async function rejectOpportunity(id) {
    if (!confirm('Reject this opportunity? It will stay hidden from the website. You can still edit it later.')) return;
    const now = new Date().toISOString();
    const { error } = await sb.from('slides').update({
      review_status: 'rejected',
      reviewed_by: aiReviewer(),
      reviewed_at: now,
    }).eq('id', id);
    if (error) { alert('Could not reject: ' + schemaHint(error.message)); return; }
    loadAiReview();
    if (typeof loadSlides === 'function') loadSlides();
  }

  async function restoreOpportunity(id) {
    if (!confirm('Restore this archived opportunity? It will be visible again only if it is approved and not expired.')) return;
    const now = new Date().toISOString();
    const { error } = await sb.from('slides').update({
      archived_at: null,
      reviewed_by: aiReviewer(),
      reviewed_at: now,
      last_verified_at: now,
    }).eq('id', id);
    if (error) { alert('Could not restore: ' + schemaHint(error.message)); return; }
    loadAiReview();
    loadAiRunSummary();
    if (typeof loadSlides === 'function') loadSlides();
  }

  async function loadAiReview() {
    const list = document.getElementById('aiReviewList');
    if (!list) return;
    const { data, error } = await sb.from('slides')
      .select('*')
      .eq('review_status', 'pending')
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      list.innerHTML = `<p class="empty">Could not load the AI review queue. ${aiEscape(schemaHint(error.message))}</p>`;
      return;
    }
    if (!data.length) {
      list.innerHTML = '<p class="empty">No AI items are waiting for review.</p>';
      return;
    }

    list.innerHTML = data.map((item) => {
      const source = aiSafeUrl(item.source_url);
      const confidence = Math.round((Number(item.ai_confidence) || 0) * 100);
      const details = [
        item.category || 'Announcement',
        item.deadline ? `Deadline ${aiDate(item.deadline)}` : 'No deadline',
        confidence ? `${confidence}% confidence` : '',
      ].filter(Boolean).join(' · ');

      return `<div class="slide-item">
        ${item.image_url
          ? `<img src="${aiEscape(aiSafeUrl(item.image_url))}" alt="">`
          : '<div style="width:64px;height:64px;border-radius:8px;background:#e2e8f0;display:grid;place-items:center;font-size:11px;color:#64748b;font-weight:700">AI</div>'}
        <div class="info">
          <b>${aiEscape(item.title || 'Untitled opportunity')}</b>
          <small>${aiEscape(details)}</small>
          <small>${aiEscape(item.organization || '')}${item.organization && item.location ? ' · ' : ''}${aiEscape(item.location || '')}</small>
          ${source ? `<small><a href="${aiEscape(source)}" target="_blank" rel="noopener noreferrer">Check official source</a></small>` : '<small>No source link</small>'}
        </div>
        <button class="btn btn-green" onclick="approveOpportunity('${aiEscape(item.id)}')">Approve</button>
        <button class="btn" onclick="editSlide('${aiEscape(item.id)}')">Edit</button>
        <button class="btn btn-danger" onclick="rejectOpportunity('${aiEscape(item.id)}')">Reject</button>
      </div>`;
    }).join('');
  }

  async function loadAiRunSummary() {
    const el = document.getElementById('aiRunSummary');
    if (!el) return;
    const { data, error } = await sb.from('opportunity_runs')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(1);

    if (error) {
      el.textContent = 'Last AI run: ' + schemaHint(error.message);
      return;
    }
    const run = data?.[0];
    if (!run) {
      el.textContent = 'Last AI run: no runs yet.';
      return;
    }
    const when = run.started_at ? new Date(run.started_at).toLocaleString() : 'unknown time';
    const status = run.status || 'unknown';
    el.textContent = `Last AI run: ${when} · ${status} · ${run.sources_checked || 0} sources · ${run.items_found || 0} found · ${run.inserted || 0} added · ${run.updated || 0} updated · ${run.skipped || 0} skipped · ${run.errors || 0} errors${run.error ? ' · ' + run.error : ''}`;
  }

  async function loadAiSources() {
    const list = document.getElementById('aiSourcesList');
    if (!list) return;
    const { data, error } = await sb.from('opportunity_sources')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      list.innerHTML = `<p class="empty">Could not load AI sources. ${aiEscape(schemaHint(error.message))}</p>`;
      return;
    }
    if (!data.length) {
      list.innerHTML = '<p class="empty">No AI sources yet. Add an official source below.</p>';
      return;
    }

    list.innerHTML = data.map((source) => {
      const status = [];
      status.push(source.trusted ? 'Trusted' : 'Review only');
      status.push(source.active ? 'Active' : 'Paused');
      status.push(String(source.feed_type || 'html').toUpperCase());
      if (source.check_interval_hours) status.push(`Every ${source.check_interval_hours}h`);

      const checked = source.last_checked_at ? `Last checked ${new Date(source.last_checked_at).toLocaleString()}` : 'Not checked yet';
      const errorText = source.last_error ? ` · Error: ${source.last_error}` : '';

      return `<div class="slide-item">
        <div style="width:64px;height:64px;border-radius:8px;background:#eef3fa;display:grid;place-items:center;font-size:11px;color:#34537f;font-weight:800">${source.trusted ? 'TRUST' : 'REVIEW'}</div>
        <div class="info">
          <b>${aiEscape(source.name)}</b>
          <small>${aiEscape(status.join(' · '))}</small>
          <small>${aiEscape(checked)}${aiEscape(errorText)}</small>
          <small><a href="${aiEscape(aiSafeUrl(source.url))}" target="_blank" rel="noopener noreferrer">${aiEscape(source.url)}</a></small>
        </div>
        <button class="btn" onclick="toggleAiSource('${aiEscape(source.id)}', ${source.active ? 'false' : 'true'})">${source.active ? 'Pause' : 'Resume'}</button>
        <button class="btn" onclick="toggleAiTrusted('${aiEscape(source.id)}', ${source.trusted ? 'false' : 'true'})">${source.trusted ? 'Review only' : 'Make trusted'}</button>
        <button class="btn btn-danger" onclick="deleteAiSource('${aiEscape(source.id)}')">Remove</button>
      </div>`;
    }).join('');
  }

  async function toggleAiSource(id, active) {
    const { error } = await sb.from('opportunity_sources').update({ active }).eq('id', id);
    if (error) { alert('Could not update source: ' + schemaHint(error.message)); return; }
    loadAiSources();
  }

  async function toggleAiTrusted(id, trusted) {
    if (trusted && !confirm('Trusted sources can auto-publish items when AI confidence is 85% or higher and a deadline is found, without a manual review. Only use this for official sources you fully trust. Continue?')) return;
    const { error } = await sb.from('opportunity_sources').update({ trusted }).eq('id', id);
    if (error) { alert('Could not update source: ' + schemaHint(error.message)); return; }
    loadAiSources();
  }

  async function deleteAiSource(id) {
    if (!confirm('Remove this source? Existing opportunities are not deleted.')) return;
    const { error } = await sb.from('opportunity_sources').delete().eq('id', id);
    if (error) { alert('Could not remove source: ' + schemaHint(error.message)); return; }
    loadAiSources();
  }

  function startOpportunityAdmin() {
    if (started) return;
    started = true;
    loadAiReview();
    loadAiSources();
    loadAiRunSummary();
  }

  document.getElementById('addAiSourceBtn')?.addEventListener('click', async () => {
    const name = document.getElementById('aiSourceName').value.trim();
    const url = document.getElementById('aiSourceUrl').value.trim();
    const type = document.getElementById('aiSourceType').value;
    const category = document.getElementById('aiSourceCategory').value;
    const trusted = document.getElementById('aiSourceTrusted').checked;
    const msg = document.getElementById('aiSourceMsg');
    const btn = document.getElementById('addAiSourceBtn');

    if (!name || !url) {
      aiShowMsg(msg, 'Enter a source name and URL.', false);
      return;
    }
    if (!aiSafeUrl(url)) {
      aiShowMsg(msg, 'Source URL must be a valid http or https address.', false);
      return;
    }

    aiSetBtnLoading(btn, true, 'Add Source');
    try {
      const { error } = await sb.from('opportunity_sources').insert({
        name,
        url,
        feed_type: type,
        category_default: category,
        trusted,
        active: true,
        check_interval_hours: 12,
      });
      if (error) {
        if (error.code === '23505') throw new Error('That source URL is already in the list.');
        throw error;
      }
      aiShowMsg(msg, '✅ Source added.', true);
      document.getElementById('aiSourceName').value = '';
      document.getElementById('aiSourceUrl').value = '';
      document.getElementById('aiSourceTrusted').checked = false;
      loadAiSources();
    } catch (error) {
      aiShowMsg(msg, 'Could not add source: ' + schemaHint(error.message), false);
    }
    aiSetBtnLoading(btn, false, 'Add Source');
  });

  document.getElementById('runAiNowBtn')?.addEventListener('click', async () => {
    const msg = document.getElementById('aiSourceMsg');
    const btn = document.getElementById('runAiNowBtn');
    if (typeof sb === 'undefined') {
      aiShowMsg(msg, 'Supabase is not connected.', false);
      return;
    }
    const { data: sessionData } = await sb.auth.getSession();
    const session = sessionData?.session;
    if (!session?.access_token) {
      aiShowMsg(msg, 'Sign in with a Supabase admin account to run the AI manually.', false);
      return;
    }

    aiSetBtnLoading(btn, true, 'Run AI check now');
    try {
      const functionsUrl = `${sb.supabaseUrl || SUPABASE_URL}/functions/v1/opportunity-agent`;
      const response = await fetch(functionsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ manual: true }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 404) throw new Error('The opportunity-agent function is not deployed yet. Deploy it from Supabase first.');
        throw new Error(payload.error || `HTTP ${response.status}`);
      }
      aiShowMsg(msg, `✅ AI run finished: ${payload.items_found || 0} found, ${payload.inserted || 0} added, ${payload.updated || 0} updated, ${payload.skipped || 0} skipped, ${payload.errors || 0} errors.`, true);
      loadAiReview();
      loadAiSources();
      loadAiRunSummary();
      if (typeof loadSlides === 'function') loadSlides();
    } catch (error) {
      aiShowMsg(msg, 'Could not run AI: ' + error.message, false);
    }
    aiSetBtnLoading(btn, false, 'Run AI check now');
  });

  // The inline guard() runs asynchronously. Wait until it confirms an admin.
  const timer = window.setInterval(() => {
    if (typeof ADMIN_OK !== 'undefined' && ADMIN_OK) {
      window.clearInterval(timer);
      startOpportunityAdmin();
    }
  }, 400);
  window.setTimeout(() => window.clearInterval(timer), 60000);

  window.approveOpportunity = approveOpportunity;
  window.rejectOpportunity = rejectOpportunity;
  window.restoreOpportunity = restoreOpportunity;
  window.postSocialForSlide = postSocialForSlide;
  window.loadAiReview = loadAiReview;
  window.loadAiSources = loadAiSources;
  window.toggleAiSource = toggleAiSource;
  window.toggleAiTrusted = toggleAiTrusted;
  window.deleteAiSource = deleteAiSource;
})();
