create table users (
  id integer primary key,
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);

insert into users (id, name, email)
select n, 'user ' || n, 'user' || n || '@example.com'
from generate_series(1, 10000) as n;

analyze users;
