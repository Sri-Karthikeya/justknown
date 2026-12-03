# Payment admin API examples

Payment admin routes require a Firebase ID token whose user has the `admin: true` custom claim. They do not accept `x-admin-secret`. Set these shell variables locally; do not commit real tokens.

```sh
export APP_URL="https://your-staging-host"
export ADMIN_ID_TOKEN="<firebase-admin-id-token>"
```

## Summary and review queue

```sh
curl -H "Authorization: Bearer $ADMIN_ID_TOKEN" "$APP_URL/api/admin/payments/summary"
curl -H "Authorization: Bearer $ADMIN_ID_TOKEN" "$APP_URL/api/admin/payments?category=urgent_review&limit=25"
curl -H "Authorization: Bearer $ADMIN_ID_TOKEN" "$APP_URL/api/admin/payments/123"
```

## Approve or revoke

```sh
curl -X POST -H "Authorization: Bearer $ADMIN_ID_TOKEN" -H "Content-Type: application/json" \
  -d '{"note":"Confirmed in bank statement"}' "$APP_URL/api/admin/payments/123/approve"

curl -X POST -H "Authorization: Bearer $ADMIN_ID_TOKEN" -H "Content-Type: application/json" \
  -d '{"reason":"No matching bank credit","notifyUser":false}' "$APP_URL/api/admin/payments/123/revoke"
```

## Payment settings

```sh
curl -H "Authorization: Bearer $ADMIN_ID_TOKEN" "$APP_URL/api/admin/payment-settings"
curl -X PUT -H "Authorization: Bearer $ADMIN_ID_TOKEN" -H "Content-Type: application/json" \
  -d '{"upiId":"merchant@upi","payeeName":"JustKnown","isActive":true}' "$APP_URL/api/admin/payment-settings"
```

The payment review panel is intentionally not included in this change. These examples document the API contract for its later migration.
