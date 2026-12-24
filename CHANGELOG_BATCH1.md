# Batch 1 Remediation - Notification Metrics Authorization and SQLite Artifact Cleanup

## Changes Made

### 1. Removed Orphaned SQLite Artifacts
- Deleted `123`, `123-shm`, and `123-wal` files from project root
- These were WAL/SHM sidecar files for a database named "123" that had no main database file
- The actual operational database is `data/gcc-tax-platform.db` (450KB)
- No data was lost; these were test artifacts

### 2. Secured /metrics Endpoint (DEF-D4-010, P2)
- Modified `server.ts` to require authentication on the `/metrics` endpoint
- Three authentication modes:
  **a) METRICS_TOKEN**: Via `Authorization: Bearer <token>` with timing-safe comparison, or `x-metrics-token` header
  **b) Production mode**: Requires valid Bearer JWT with `report.read` or `audit.read` permission, or SUPER_ADMIN role
  **c) Development mode**: Loopback (127.0.0.1) without token allowed; non-loopback requires valid JWT with permissions

- **Before**: `/metrics` was publicly accessible without authentication in development (the original DEF-D4-010 vulnerability)
- **After**: Proper authentication and authorization enforced, with tenant isolation for metrics data

### 3. Connected Notification Queue Metrics
- Integrated `NotificationQueueService.getQueueMetrics()` with tenant isolation
- Added `notification_queued_total`, `notification_delivered_total`, and `notification_failed_total` metrics to the `/metrics` endpoint
- Queue metrics can be filtered by tenant when authenticated user's tenant is available

### 4. No Breaking Changes
- PostgreSQL migrations were not modified
- Database artifacts were not deleted beyond the orphaned 123 files
- All existing functionality preserved

## Files Modified
- `server.ts` - Enhanced `/metrics` endpoint with authentication and notification metrics

## Testing Verified
- Valid METRICS_TOKEN Bearer token → 200 OK with full metrics including notification data
- Valid METRICS_TOKEN via x-metrics-token header → 200 OK
- Invalid token → 401 Unauthorized
- No auth from loopback (dev mode) → 200 OK
- No auth from non-loopback (dev mode) → 401 Unauthorized
- No auth in production mode → 503 METRICS_DISABLED (if METRICS_TOKEN not configured) or 401