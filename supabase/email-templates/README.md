# Supabase authentication email links

The client passes explicit redirect destinations for signup confirmation and password recovery in `register.html`, `login.html`, and the admin login page. For the hosted Supabase project, the email templates are managed in the Supabase Dashboard and are not part of the deployed Netlify files.

In **Authentication → Email Templates**, use Supabase's generated confirmation URL for the clickable action. Do not build the action link from an unset redirect variable.

**Confirm signup**

```html
<h2>Confirm your email</h2>
<p>Use the link below to activate your account.</p>
<p><a href="{{ .ConfirmationURL }}">Confirm email address</a></p>
```

**Reset password**

```html
<h2>Reset your password</h2>
<p>Use the link below to choose a new password.</p>
<p><a href="{{ .ConfirmationURL }}">Reset password</a></p>
<p>If you did not request this, you can ignore this email.</p>
```

In **Authentication → URL Configuration**, set the Site URL to the deployed site origin and add the deployed site's allowed redirect URLs for `/login.html?confirmed=1`, `/reset-password.html`, and the matching admin login/reset-password pages. Add both the Netlify domain and custom domain if customers can use both. `emailRedirectTo` is only honored for URLs in this allowlist.

The action URL variable is `{{ .ConfirmationURL }}`. `{{ .RedirectTo }}` is the destination after confirmation/recovery, not the action URL itself. Supabase documents these template variables and redirect allowlist behavior in its [email templates documentation](https://supabase.com/docs/guides/auth/auth-email-templates).
