begin;
select plan(11);

select has_table('public', 'profiles', 'profiles exists');
select has_table('public', 'seasons', 'seasons exists');
select has_table('public', 'categories', 'categories exists');
select has_table('public', 'fursonas', 'fursonas exists');
select has_table('public', 'social_links', 'social_links exists');
select has_table('public', 'gallery_items', 'gallery_items exists');
select has_table('public', 'nominees', 'nominees exists');
select has_table('public', 'votes', 'votes exists');
select has_table('public', 'admin_audit_log', 'admin_audit_log exists');

select has_function('public', 'cast_vote',
  array['uuid','uuid','uuid'], 'cast_vote exists');
select has_view('public', 'public_vote_results', 'public_vote_results exists');

select * from finish();
rollback;