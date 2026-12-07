# Delegate invitation email template

The `invite-delegate` Edge Function calls Supabase Auth's `inviteUserByEmail` and attaches these fields to the invited user's metadata:

- `display_name`
- `country_name`
- `country_flag`
- `committee_name`
- `committee_abbreviation`
- `conference_id`

In the Supabase Dashboard, open **Authentication → Email Templates → Invite User** and use a template like this. Supabase sends the invitation link as `{{ .ConfirmationURL }}`.

```html
<h2>You're invited to MUN Central</h2>
<p>Hello {{ .Data.display_name }},</p>
<p>You've been invited to join the conference as a delegate.</p>
<p><strong>Country:</strong> {{ .Data.country_flag }} {{ .Data.country_name }}</p>
<p><strong>Committee:</strong> {{ .Data.committee_name }} ({{ .Data.committee_abbreviation }})</p>
<p><a href="{{ .ConfirmationURL }}">Accept your invitation and create your account</a></p>
<p>If you weren't expecting this invitation, you can ignore this email.</p>
```

The country flag is supplied by the conference administrator as an emoji in the delegate record. The email template is a Supabase dashboard setting, so deploying the repository does not automatically replace the currently configured email template.