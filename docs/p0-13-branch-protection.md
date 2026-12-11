# P0-13 Branch protection (admin action)

CI workflow: `.github/workflows/ci.yml` (job name: `CI`).

Required `main` branch protection settings (GitHub repo admin):
- Require a pull request before merging (optional for solo, recommended)
- Require status checks to pass before merging: `CI`
- Require branches to be up to date before merging
- Do not allow force pushes / deletions on `main`

CLI example (admin-authenticated `gh`):
```bash
gh api repos/Ashboigh/havenheights/branches/main/protection -X PUT --input - <<'JSON'
{
  "required_status_checks": {"strict": true, "contexts": ["CI"]},
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null
}
JSON
```
