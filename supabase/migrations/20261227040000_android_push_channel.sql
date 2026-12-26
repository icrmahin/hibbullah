-- Route Android remote pushes to a dedicated high-importance channel.
-- A channel's importance cannot be upgraded after Android has created it, so use a
-- versioned channel ID and create it in the app before registration.

create or replace function public.push_notification_to_devices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if NEW.user_id is null then
    return null;
  end if;

  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := jsonb_build_object(
      'to', t.expo_push_token,
      'title', left(coalesce(NEW.title, 'Notice'), 200),
      'body', left(coalesce(NEW.body, ''), 1024),
      'sound', 'default',
      'priority', 'high',
      'channelId', 'hibbullah-updates-v2',
      'data', jsonb_build_object(
        'notificationId', NEW.id,
        'referenceId', NEW.reference_id,
        'type', NEW.type
      )
    ),
    params := '{}'::jsonb,
    headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  )
  from public.push_tokens t
  where t.user_id = NEW.user_id;

  return null;
end;
$$;

revoke all on function public.push_notification_to_devices() from public, anon, authenticated;
