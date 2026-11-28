// ============================================================
// MAI GORO — Contact Form Connector
// ------------------------------------------------------------
// The form used to post to the Node.js/Express backend on
// http://localhost:5000. That backend only runs on the computer
// that started it, so on the hosted site (Netlify) every message
// was lost.
//
// The message now goes into Supabase (public.contact_messages)
// and the admin panel reads it from the same place. If that table
// has not been created yet, the form falls back to the native
// Netlify Forms submission so no message is ever lost.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.getElementById('contactForm');
    const formStatus = document.getElementById('formStatus');
    const submitBtn = document.getElementById('submitBtn');

    if (!contactForm) return;

    // The local backend is only reachable when you run it yourself.
    const LOCAL_API = (window.location.protocol === 'file:' ||
        (window.location.hostname === 'localhost' && window.location.port !== '5000'))
        ? 'http://localhost:5000/api'
        : null;

    contactForm.addEventListener('submit', async (e) => {
        // 1. Prevent the default browser reload
        e.preventDefault();

        // 2. Clear any previous status message
        hideStatus();

        // 3. Extract user inputs from the form
        const formData = {
            name: contactForm.querySelector('input[name="name"]')?.value.trim(),
            email: contactForm.querySelector('input[name="email"]')?.value.trim(),
            subject: contactForm.querySelector('input[name="subject"]')?.value.trim(),
            phone: contactForm.querySelector('input[name="phone"]')?.value.trim(),
            message: contactForm.querySelector('textarea[name="message"]')?.value.trim()
        };

        // 4. Quick client-side check
        if (!formData.name || !formData.email || !formData.message) {
            showStatus('Please fill in all required fields (Name, Email, Message).', 'error');
            return;
        }

        // 5. Bots fill the hidden field in — act as if it worked.
        if (contactForm.querySelector('input[name="bot-field"]')?.value) {
            contactForm.reset();
            showStatus('Thank you! Your message has been sent.', 'success');
            return;
        }

        // 6. Update button to show loading state
        const originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';

        try {
            // 7. Save the message in Supabase (works on the hosted site)
            if (typeof sb !== 'undefined') {
                const { error } = await sb.from('contact_messages').insert({
                    name: formData.name,
                    email: formData.email,
                    subject: formData.subject || null,
                    phone: formData.phone || null,
                    message: formData.message
                });

                if (!error) {
                    showStatus('Thank you! Your message has reached the Mai Goro team — we will reply shortly.', 'success');
                    contactForm.reset();
                    return;
                }

                // The table has not been created yet — let Netlify Forms
                // deliver the message instead of losing it.
                if (error.code === 'PGRST205' || /could not find the table|does not exist/i.test(error.message || '')) {
                    contactForm.submit();
                    return;
                }
                throw new Error(error.message);
            }

            // 8. No Supabase client — use the local backend if it is running
            if (LOCAL_API) {
                const response = await fetch(`${LOCAL_API}/contact`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formData)
                });
                const data = await response.json();
                if (response.ok && data.success) {
                    showStatus(data.message || 'Thank you! Your message has been sent successfully.', 'success');
                    contactForm.reset();
                    return;
                }
                showStatus(data.error || 'Failed to send message. Please try again.', 'error');
                return;
            }

            throw new Error('No message service available');
        } catch (error) {
            console.error('Contact form error:', error);
            showStatus(
                'Sorry — we could not send your message just now. Please email ' +
                'maigoroedigitalsolution@gmail.com or call 08144372466 / 08065493687 and we will help you right away.',
                'error'
            );
        } finally {
            // 9. Restore submit button
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnHtml;
        }
    });

    function showStatus(message, type) {
        if (!formStatus) return;
        formStatus.textContent = message;
        formStatus.style.display = 'block';

        if (type === 'success') {
            formStatus.style.background = '#ecfdf5';
            formStatus.style.color = '#065f46';
            formStatus.style.border = '1px solid #a7f3d0';
        } else {
            formStatus.style.background = '#fef2f2';
            formStatus.style.color = '#991b1b';
            formStatus.style.border = '1px solid #fecaca';
        }
    }

    function hideStatus() {
        if (!formStatus) return;
        formStatus.style.display = 'none';
        formStatus.textContent = '';
    }
});
