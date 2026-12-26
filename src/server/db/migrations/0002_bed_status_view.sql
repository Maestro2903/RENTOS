-- Bed status is DERIVED, never stored. The only stored facts are
-- beds.is_disabled and tenancy rows; the partial unique indexes on
-- tenancies guarantee at most one active and one booking tenancy per bed.
CREATE VIEW bed_status_v AS
SELECT
  b.id AS bed_id,
  b.org_id,
  b.property_id,
  b.room_id,
  CASE
    WHEN b.is_disabled THEN 'disabled'
    WHEN act.id IS NOT NULL AND act.notice_date IS NOT NULL AND bk.id IS NOT NULL
      THEN 'under_notice_with_booking'
    WHEN act.id IS NOT NULL AND act.notice_date IS NOT NULL THEN 'under_notice'
    WHEN act.id IS NOT NULL THEN 'occupied'
    WHEN bk.id IS NOT NULL THEN 'booked'
    ELSE 'vacant'
  END AS status,
  act.id AS active_tenancy_id,
  act.tenant_id AS active_tenant_id,
  bk.id AS booking_tenancy_id
FROM beds b
LEFT JOIN tenancies act ON act.bed_id = b.id AND act.status = 'active'
LEFT JOIN tenancies bk ON bk.bed_id = b.id AND bk.status = 'booking';