-- Conventions are displayed in venue-local time, not the visitor's timezone.
alter table public.events add column timezone text not null default 'America/New_York';

update public.events set timezone = case slug
  when 'neo-tokyo-nightfall' then 'America/Toronto'
  when 'ink-and-thunder-expo' then 'America/Los_Angeles'
  when 'sakura-circuit' then 'America/Vancouver'
  when 'mecha-mayhem-con' then 'America/Chicago'
  when 'panel-panic-festival' then 'America/New_York'
  else 'America/New_York'
end;
