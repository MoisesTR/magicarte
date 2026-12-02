-- Orders track design approval in follow_up_reason (design_todo, design_in_progress,
-- design_sent, design_approved); keep every existing follow-up value valid.
alter table public.orders drop constraint if exists orders_follow_up_reason_check;
alter table public.orders add constraint orders_follow_up_reason_check check (
  follow_up_reason is null or follow_up_reason = any (array[
    'deposit_request', 'confirm_delivery_details', 'notify_ready', 'waiting_customer_response', 'delivery_received_check',
    'design_todo', 'design_in_progress', 'design_sent', 'design_approved'
  ]::text[])
);
