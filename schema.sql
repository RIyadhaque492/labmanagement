create table if not exists users(id text primary key, pass text not null, role text not null check(role in('Admin','Reception','Lab')), section text, fails int not null default 0, locked_until timestamptz);
create table if not exists tests(id int primary key, c text not null, n text not null, p int not null check(p>=0));
create table if not exists bills(id serial primary key, no text generated always as ('UC-'||lpad(id::text,5,'0')) stored unique, at timestamptz not null default now(), st int not null default 0, by_user text not null, info jsonb not null, items jsonb not null, pr jsonb not null, disc int not null check(disc>=0), paid int not null check(paid>=0));
create table if not exists results(bill_id int references bills, k int, rows jsonb not null, primary key(bill_id,k));
create table if not exists payments(id serial primary key, no text not null, amt int not null, at timestamptz not null default now());
create table if not exists expenses(id serial primary key, n text not null, amt int not null check(amt>0), at timestamptz not null default now());
create table if not exists doctors(id serial primary key, name text not null, deg text, ph text);
create table if not exists logs(id serial primary key, t text not null, by_user text not null, at timestamptz not null default now());
create table if not exists settings(id int primary key check(id=1), top int not null, bot int not null);
create table if not exists machine_results(id serial primary key, bill_no text not null, parameter text not null, value text not null, machine text, at timestamptz not null default now());
insert into settings values(1,45,25) on conflict do nothing
