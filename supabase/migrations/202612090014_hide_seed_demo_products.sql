-- Hide the original seeded demo catalogue from the customer storefront.
-- Keep these rows for historical order references; administrators can still
-- review them in the database and existing order records remain intact.
update public.products
set active = false,
    featured = false,
    updated_at = now()
where slug in (
  'gradient-graphic-t-shirt',
  'relaxed-white-pocket-t-shirt',
  'orange-vertical-stripe-t-shirt',
  'skinny-fit-jeans',
  'checkered-shirt',
  'off-shoulder-knit-sweater',
  'vertical-striped-shirt',
  'courage-graphic-t-shirt',
  'loose-fit-bermuda-shorts',
  'faded-skinny-jeans',
  'classic-fit-blazer',
  'training-performance-tee'
)
and active = true;
